(function (global) {
  'use strict';

  const EngineSim = (global.EngineSim = global.EngineSim || {});

  const GEAR_RATIOS = [0, 3.62, 2.18, 1.52, 1.16, 0.94, 0.78]; // N, 1..6

  function sampleTable2D(table, rowAxis, colAxis, rowVal, colVal) {
    const rMax = rowAxis.length - 1;
    const cMax = colAxis.length - 1;

    let r0 = 0;
    let r1 = 0;
    let rt = 0;
    if (rowVal <= rowAxis[0]) {
      r0 = r1 = 0;
    } else if (rowVal >= rowAxis[rMax]) {
      r0 = r1 = rMax;
    } else {
      for (let i = 0; i < rMax; i++) {
        if (rowVal >= rowAxis[i] && rowVal <= rowAxis[i + 1]) {
          r0 = i;
          r1 = i + 1;
          rt = (rowVal - rowAxis[i]) / Math.max(0.0001, rowAxis[i + 1] - rowAxis[i]);
          break;
        }
      }
    }

    let c0 = 0;
    let c1 = 0;
    let ct = 0;
    if (colVal <= colAxis[0]) {
      c0 = c1 = 0;
    } else if (colVal >= colAxis[cMax]) {
      c0 = c1 = cMax;
    } else {
      for (let j = 0; j < cMax; j++) {
        if (colVal >= colAxis[j] && colVal <= colAxis[j + 1]) {
          c0 = j;
          c1 = j + 1;
          ct = (colVal - colAxis[j]) / Math.max(0.0001, colAxis[j + 1] - colAxis[j]);
          break;
        }
      }
    }

    const v00 = table[r0][c0];
    const v01 = table[r0][c1];
    const v10 = table[r1][c0];
    const v11 = table[r1][c1];
    const top = v00 + (v01 - v00) * ct;
    const bot = v10 + (v11 - v10) * ct;
    return top + (bot - top) * rt;
  }

  class EnginePhysics {
    constructor(preset, _skipCalib = false) {
      this.damageEnabled = true;
      this.timeScale = 1.0;
      this.dynoHistory = [];
      this._calibratingBase = false;
      this._idleIntegral = 0;
      this.vehicleMassOverrideKg = 0;
      this.vehicleOverride = null;
      this.loadPreset(preset, _skipCalib);
    }

    loadPreset(preset, _skipCalib = false) {
      this._idleIntegral = 0;
      this.preset = JSON.parse(JSON.stringify(preset));
      this._baseBankPhaseOffsetMs1 =
        this.preset.bankPhaseOffsetMs && typeof this.preset.bankPhaseOffsetMs[1] === 'number'
          ? this.preset.bankPhaseOffsetMs[1]
          : this.preset.id === 'v8-crossplane'
          ? 2.6
          : 0.3;
      this.parts = EngineSim.getDefaultPartsForPreset(this.preset);
      this.ecu = EngineSim.createDefaultEcu(this.preset);

      this.tuning = {
        redlineRpm: preset.redlineRpm,
        maxBoostBar: preset.maxBoostBar,
        flywheelScale: 1.0,
        camAggression: preset.camOverlap,
        exhaustOpenness: preset.soundProfile.exhaustOpenness,
        crackleIntensity: preset.soundProfile.crackleIntensity,
        ignitionTimingDeg: 18,
        revLimiterType: this.ecu.revLimiterType || 'hard',
        dynoBrakeLoad: 0.0
      };

      this.hw = {};
      this.recomputeHardwareStats();

      // Runtime state
      this.ignitionOn = false;
      this.fuelEnabled = true;
      this.starterActive = false;
      this.starterTimer = 0;

      this.rpm = 0;
      this.omega = 0;
      this.crankAngleDeg = 0;

      this.throttleInput = 0;
      this.effectiveThrottle = 0;
      this.prevThrottleInput = 0;
      this.accelPumpPulse = 0;
      this.nosActive = false;

      this.gear = 0;
      this.vehicleSpeedMs = 0;
      this.vehicleSpeedKmh = 0;
      this.clutchPedal = 0; // 0 = engaged, 1 = pressed
      this.clutchEngagement = 1.0;
      this.brakePedal = 0;
      this.driveMode = false; // 3D-Testfahrt aktiv
      this.extraDragN = 0; // Handbremse und Reifenreibung aus der Querdynamik
      this.vehicle = null; // Masse, Radradius, Luftwiderstand, Reibwert (aus step)
      this.maxTractionN = 0;
      this.rawWheelForceN = 0; // Radkraft vor der Begrenzung durch die Reifenhaftung
      this.tractionControl = false; // Elektronische Traktionskontrolle (TC, in 3D-Testfahrt zuschaltbar)
      this.tcActive = false; // Greift TC aktuell ein?
      this.tcLateralScale = 1.0; // Querkraft-Reserve aus der Fahrdynamik (0.45..1.0)
      this.driveGripScale = 1.0; // Untergrund-Haftung aus der 3D-Testfahrt (Asphalt=1, Curb=0.92, Gras=0.58)
      this.vehicleDrivetrain = 'rwd'; // 'fwd' | 'rwd' | 'awd'
      this._rawWheelForceSum = 0;
      this._tcActiveInStep = false;
      this.autoShift = false;
      this.cvtRatio = 2.85;
      this.shiftCutActive = false;
      this.shiftCooldown = 0;
      this.upshiftDownshiftGuard = 0;
      this._initialPresetSnapshot = null;
      this.shiftState = {
        active: false,
        timer: 0,
        totalTime: 0,
        fromGear: 0,
        toGear: 0,
        isUpshift: true,
        blipThrottle: 0
      };

      this.manifoldPressureBar = 1.0;
      this.boostBar = 0.0;
      this.targetBoostBar = 0.0;
      this.preDamageTargetBoostBar = 0.0;
      this.turboSpool = 0.0;
      this.turboRpm = 0;
      this.bovPulse = 0.0;
      this.bovBoostBar = 0.0;
      this.peakBoostForBov = 0;
      this.bovLatched = false;
      this.wastegateOpen = 0.0;

      this.torqueNm = 0;
      this.powerKw = 0;
      this.powerPs = 0;
      this.afr = 14.7;
      this.currentTimingDeg = 15;
      this.injectorDutyPct = 0;
      this.iatTempC = 28;
      this.oilTempC = 86;
      this.oilPressureBar = 0;
      this.coolantTempC = 88;
      this.exhaustTempC = 320;
      this.tireSlipAudio = 0;
      this.driveSurface = 'asphalt';
      this.headerGlow = 0; // 0..1 visual manifold glow
      this.exhaustFlame = 0; // 0..1 tailpipe flame pulse
      this.smokeLevel = 0; // 0..1 exhaust soot/smoke intensity
      this.smokeTint = 'none'; // 'coal' | 'blue' | 'steam' | 'none'
      this.currentAuxVal = 0;
      this.currentPedalOut = 0;
      this.knockLevel = 0; // 0..1 instantaneous knock intensity
      this.knockCount = 0;
      this.fuelStarved = false;
      this.valveFloat = false;
      this.vtecActive = false;
      this.limiterCutActive = false;
      this._softLimiterActive = false;
      this.launchCutActive = false;
      this.sparkBlowoutActive = false;
      this.engineSeized = false;
      this.backfirePulse = 0;

      this.health = {
        block: 100,
        valvetrain: 100,
        turbo: 100,
        fuelSystem: 100,
        ignition: 100,
        cooling: 100,
        catalyst: 100,
        clutch: 100
      };
      if (!this.obd && EngineSim.EngineOBD2) {
        this.obd = new EngineSim.EngineOBD2();
      } else if (this.obd) {
        this.obd.resetAll();
      }

      this.cylinderStates = [];
      for (let i = 0; i < this.preset.cylinders; i++) {
        this.cylinderStates.push({
          phaseDeg: 0,
          stroke: 'intake',
          pistonPos: 0,
          intakeLift: 0,
          exhaustLift: 0,
          pressureBar: 1.0,
          combustionFlash: 0,
          flameIntensity: 0
        });
      }

      this.dynoSweep = {
        active: false,
        phase: 'idle',
        targetRpm: 1800,
        spoolHoldTimer: 0,
        elapsed: 0,
        peakBoostBar: 0,
        samples: []
      };
      this.dynoPeakBoostBar = 0;
      this.liveDynoMap = new Map();
      this.dynoHistory = [];
      this._lastArchivedHash = '';
      this._pendingDynoArchive = false;
      // Save deep snapshot for Reset on unsaved custom engines (fixes #18)
      this._initialPresetSnapshot = JSON.parse(JSON.stringify(preset));
      // Auto-detect Auto / CVT shifting AFTER recomputeHardwareStats() (fixes #15)
      this.autoShift = this.hw && this.hw.transmission ? (this.hw.transmission.kind === 'auto' || this.hw.transmission.kind === 'cvt') : false;
      // Clear per-engine E85 fuel restore & custom exhaust openness on engine switch (fixes #24 & #35)
      this._prevFuelBeforeE85 = null;
      this._userExhaustOpenness = null;
      // Exact stock torque normalization on an isolated EnginePhysics instance so zero runtime state leaks (fixes #9 & #51!)
      this._stockTorqueScale = 1.0;
      if (!_skipCalib) {
        const peakRpm = Math.max(500, this.preset.torquePeakRpm || 4000);
        const stockVeAtPeak = Math.min(1.48, this.computeVolumetricEfficiency(peakRpm));
        if (stockVeAtPeak > 0.25 && this.preset.peakTorqueNm > 0) {
          const measureOnIsolated = (scaleTry) => {
            const tmp = new EngineSim.EnginePhysics(this.preset, true);
            tmp.damageEnabled = false;
            tmp._calibratingBase = true;
            tmp._stockTorqueScale = scaleTry;
            tmp.setIgnition(true);
            tmp.rpm = tmp.preset.idleRpm;
            tmp.omega = (tmp.preset.idleRpm * Math.PI) / 30;
            tmp.throttleInput = 1.0;
            tmp.startDynoSweep();
            let s = 0;
            while (tmp.dynoSweep.active && s < 900) {
              tmp.step(0.03);
              s++;
            }
            let pk = 0;
            for (const pt of tmp.getDynoCurve()) {
              if (pt.torqueNm > pk) pk = pt.torqueNm;
            }
            return pk;
          };
          const baseSeed = Math.max(0.65, Math.min(1.55, 1.0 / stockVeAtPeak));
          const pk1 = measureOnIsolated(baseSeed);
          if (pk1 > 1) {
            this._stockTorqueScale = Math.max(0.55, Math.min(1.75, baseSeed * (this.preset.peakTorqueNm / pk1)));
          } else {
            this._stockTorqueScale = baseSeed;
          }
        }
      }
    }

    /**
     * Passende Bedüsung zum verbauten Vergaser beim eingestellten Venturi.
     */
    getIdealJets() {
      const slot = this.preset.isTwoStroke ? 'twoStrokeCarb' : 'carbSystem';
      const opt = EngineSim.findPartOption(slot, this.parts[slot]) || {};
      const venturi = (this.ecu && this.ecu.carb && this.ecu.carb.venturiMm) || opt.venturiMm || 38;
      return {
        main: opt.mainJet && opt.venturiMm ? opt.mainJet * (venturi / opt.venturiMm) : 138 * (venturi / 38),
        pilot: opt.pilotJet || 45
      };
    }

    /**
     * Equips a part in the given slot and adjusts ECU/tuning coherently.
     */
    equipPart(slotId, optionId) {
      const partChanged = this.parts[slotId] !== optionId;
      const prevForced = Boolean(this.hw && (this.hw.hasTurbo || this.hw.hasSuper));
      const wasNonDiesel = this.getEngineFamily() !== 'diesel';
      const prevStoich = (this.hw && this.hw.stoichAfr) || 14.7;
      this.parts[slotId] = optionId;
      this.recomputeHardwareStats();

      // Rescale ECU AFR map proportionally when switching fuel stoichiometry (e.g. Petrol <-> E85 <-> Methanol)
      if (
        slotId === 'fuelType' &&
        wasNonDiesel &&
        this.getEngineFamily() !== 'diesel' &&
        this.ecu &&
        Array.isArray(this.ecu.afrMap)
      ) {
        const newStoich = (this.hw && this.hw.stoichAfr) || 14.7;
        if (prevStoich > 0 && Math.abs(newStoich - prevStoich) > 0.1) {
          const ratio = newStoich / prevStoich;
          for (let r = 0; r < this.ecu.afrMap.length; r++) {
            for (let c = 0; c < this.ecu.afrMap[r].length; c++) {
              const scaled = this.ecu.afrMap[r][c] * ratio;
              this.ecu.afrMap[r][c] = Number(Math.max(3.8, Math.min(22.0, scaled)).toFixed(2));
            }
          }
        }
      }

      // Only reset component health when actually swapping to a DIFFERENT part (fixes #23 — head gasket swap must NOT unseize block!)
      if (partChanged) {
        if (slotId === 'pistonsRods' || slotId === 'blockMaterial' || slotId === 'rotarySeals') this.health.block = 100;
        else if (slotId === 'valvesprings' || slotId === 'camshaft' || slotId === 'headValvetrain' || slotId === 'vvlSystem' || slotId === 'twoStrokePorting' || slotId === 'rotaryPorting') this.health.valvetrain = 100;
        else if (slotId === 'turboCharger' || slotId === 'superCharger' || slotId === 'intercooler' || slotId === 'wastegate') this.health.turbo = 100;
        else if (slotId === 'injectors' || slotId === 'fuelPump' || slotId === 'fuelRegulator' || slotId === 'carbSystem' || slotId === 'twoStrokeCarb' || slotId === 'dieselPump') this.health.fuelSystem = 100;
        else if (slotId === 'ignitionSystem') this.health.ignition = 100;
        else if (slotId === 'coolingSystem' || slotId === 'oilSystem') this.health.cooling = 100;
        else if (slotId === 'downpipe') this.health.catalyst = 100;
        else if (slotId === 'clutch' || slotId === 'transmission') this.health.clutch = 100;
        if (this.health.block > 0) this.engineSeized = false;
        if (slotId === 'downpipe' || slotId === 'midpipe' || slotId === 'muffler' || slotId === 'twoStrokePipe' || slotId === 'twoStrokeSilencer') {
          this._userExhaustOpenness = null;
        }
      }

      if (slotId === 'carbSystem' || slotId === 'twoStrokeCarb') {
        const cOpt = EngineSim.findPartOption(slotId, optionId);
        if (cOpt && cOpt.isCarb && this.ecu) {
          if (!this.ecu.carb) {
            this.ecu.carb = {
              mainJet: cOpt.mainJet || (this.preset.isTwoStroke ? 128 : 138),
              pilotJet: cOpt.pilotJet || 45,
              needleClip: 3,
              mixtureTurns: 1.5,
              accelPumpPct: this.preset.isTwoStroke ? 0 : 48,
              venturiMm: cOpt.venturiMm || 36,
              floatLevelMm: 0.0,
              chokePct: 0,
              mechAdvanceDeg: 14
            };
          } else {
            this.ecu.carb.venturiMm = cOpt.venturiMm || 36;
            if (cOpt.mainJet) this.ecu.carb.mainJet = cOpt.mainJet;
            if (cOpt.pilotJet) this.ecu.carb.pilotJet = cOpt.pilotJet;
          }
          this.recomputeHardwareStats();
        }
      }

      if (slotId === 'transmission') {
        const trans = this.hw.transmission;
        const maxG = this.getMaxGear();
        if (this.gear > maxG) this.gear = maxG;
        this.autoShift = trans.kind === 'auto' || trans.kind === 'cvt';
        this.shiftState.active = false;
        this.shiftCooldown = 0;
        this.upshiftDownshiftGuard = 0;
      } else if (slotId === 'turboCharger' || slotId === 'superCharger') {
        const newMax = this.hw.hardwareMaxBoostBar || 0;
        this.tuning.maxBoostBar = newMax;

        // Automatically scale ECU boost map when installing/changing turbo or supercharger
        for (let r = 0; r < 8; r++) {
          const thrFrac = r / 7;
          for (let c = 0; c < 8; c++) {
            const rpmFrac = c / 7;
            const targetB = newMax * Math.pow(thrFrac, 1.15) * (0.45 + 0.55 * Math.sin(Math.min(1, rpmFrac * 1.3) * (Math.PI / 2)));
            this.ecu.boostMap[r][c] = Number(targetB.toFixed(2));
          }
        }
        // Automatically fit a street intercooler if bolting boost onto an NA engine
        if (!prevForced && (this.hw.hasTurbo || this.hw.hasSuper) && this.parts.intercooler === 'none') {
          this.parts.intercooler = 'fmic_street';
          this.recomputeHardwareStats();
        }
      } else if (slotId === 'flywheel') {
        this.tuning.flywheelScale = this.hw.flywheelScale;
      } else if (slotId === 'camshaft') {
        this.tuning.camAggression = this.hw.camOverlap;
      }

      if (this.ecu && this.ecu.antilag && (!this.hw.hasTurbo || this.hw.isCarbureted)) {
        this.ecu.antilag.mode = 'off';
      }
    }

    recomputeHardwareStats() {
      const p = this.preset;
      const get = (slot) => EngineSim.findPartOption(slot, this.parts[slot]);

      const tc = get('turboCharger');
      const sc = get('superCharger');
      const ic = get('intercooler');
      const wg = get('wastegate');
      const air = get('airFilter');
      const tb = get('throttleBody');
      const man = get('intakeManifold');
      const inj = get('injectors');
      const pump = get('fuelPump');
      const fuel = get('fuelType');
      const carb = get('carbSystem');
      const reg = get('fuelRegulator');
      const dPump = get('dieselPump');
      const blk = get('blockMaterial');
      const hd = get('headValvetrain');
      const vvl = get('vvlSystem');
      const cam = get('camshaft');
      const vs = get('valvesprings');
      const tsReed = get('twoStrokeReeds');
      const tsPort = get('twoStrokePorting');
      const tsPipe = get('twoStrokePipe');
      const tsSil = get('twoStrokeSilencer');
      const tsCarb = get('twoStrokeCarb');
      const rPort = get('rotaryPorting');
      const rSeals = get('rotarySeals');
      const pr = get('pistonsRods');
      const fw = get('flywheel');
      const comp = get('compression');
      const ign = get('ignitionSystem');
      const nos = get('nitrous');
      const cool = get('coolingSystem');
      const oil = get('oilSystem');
      const hdr = get('header');
      const dp = get('downpipe');
      const mid = get('midpipe');
      const muf = get('muffler');
      const trans = get('transmission');
      const fd = get('finalDrive');
      const cl = get('clutch');

      const family = EngineSim.getEngineFamily(p, this.parts);
      const is2T = family === 'twostroke';
      const isRotary = family === 'rotary';
      const isDiesel = family === 'diesel';
      const is4T = !is2T && !isRotary;

      const hasTurbo = Boolean(tc && tc.isTurbo);
      const hasSuper = Boolean(sc && sc.isSuper);
      const activeCarb = is2T ? tsCarb : carb;
      const isCarbureted = is2T ? true : (!isDiesel && Boolean(carb && carb.isCarb));
      const venturiMm = isCarbureted && this.ecu && this.ecu.carb ? (this.ecu.carb.venturiMm || (activeCarb ? activeCarb.venturiMm : 36)) : 0;
      const baseVenturi = is2T ? 24 : 36;
      const venturiVeMod = isCarbureted ? (venturiMm - baseVenturi) * (is2T ? 0.0025 : 0.004) : 0;
      const combinedMaxBoost =
        hasTurbo && hasSuper
          ? Number((Math.max(tc.maxBoostBar, sc.maxBoostBar) + Math.min(tc.maxBoostBar, sc.maxBoostBar) * 0.35).toFixed(2))
          : hasTurbo
          ? tc.maxBoostBar
          : hasSuper
          ? sc.maxBoostBar
          : 0;
      const combinedFlowBonus = (tc ? tc.flowBonus : 1.0) * (sc ? sc.flowBonus : 1.0);
      const slotOk = (slot) => !EngineSim.isSlotCompatible || EngineSim.isSlotCompatible(slot, p, this.parts);
      const hasTb = slotOk('throttleBody');
      const hasMan = slotOk('intakeManifold');
      const hasHdr = slotOk('header');
      const hasDp = slotOk('downpipe');
      const hasMid = slotOk('midpipe');
      const hasMuf = slotOk('muffler');
      const exhaustOpenBase = is2T
        ? 0.35 + (tsPipe ? tsPipe.openness * 0.65 : 0) + (tsSil ? tsSil.openness : 0)
        : !hasDp && !hasMid && !hasMuf
        ? (p.soundProfile && typeof p.soundProfile.exhaustOpenness === 'number' ? p.soundProfile.exhaustOpenness : 0.8) +
          (hasHdr && hdr && hdr.id === 'hdr_stubs' ? 0.12 : 0)
        : !hasDp && !hasMid && hasMuf
        ? 0.53 + (muf ? muf.openness : 0)
        : 0.35 + (hasDp && dp ? dp.openness : 0) + (hasMid && mid ? mid.openness : 0) + (hasMuf && muf ? muf.openness : 0);
      const baseExhaustOpenness = Math.min(1.0, Math.max(0.2, exhaustOpenBase));

      this.hw = {
        turboId: tc ? tc.id : 'tc_none',
        superId: sc ? sc.id : 'sc_none',
        turboBadge: tc ? tc.badge : 'Ohne Turbo',
        superBadge: sc ? sc.badge : 'Ohne SC',
        hasTurbo,
        hasSuper,
        isCarbureted,
        carbName: activeCarb ? (is2T ? `${p.cylinders}× ${activeCarb.badge}` : activeCarb.badge) : 'EFI',
        carbPressureProof: Boolean(activeCarb && activeCarb.pressureProof),
        venturiMm,
        aspirationMode: !hasTurbo && !hasSuper ? 'na' : hasTurbo && hasSuper ? 'twin_charged' : hasTurbo ? 'turbo' : 'supercharger',
        turboVisual: hasTurbo && hasSuper ? 'twin_charged' : hasTurbo ? (tc.visualKind || 'single') : hasSuper ? 'super' : 'na',
        turboVisualKind: hasTurbo ? (tc.visualKind || 'single') : 'na',
        isTwinTurbo: Boolean(hasTurbo && tc.visualKind === 'twin'),
        spoolThreshold: tc && tc.spoolThreshold !== undefined ? tc.spoolThreshold : 0.13,
        hardwareMaxBoostBar: combinedMaxBoost,
        superMaxBoostBar: hasSuper && sc ? sc.maxBoostBar || 0 : 0,
        spoolRate: hasTurbo ? tc.spoolRate : hasSuper ? sc.spoolRate : 1.0,
        turboWhistle: tc ? tc.turboWhistle : 0,
        superWhine: sc ? sc.superWhine : 0,
        superKind: hasSuper && sc ? sc.superKind || 'roots' : 'none',
        blockColor: blk ? blk.blockColor : '#475569',
        blockBadge: blk ? blk.badge : 'Alu',
        valvetrainKind: is4T ? (hd ? hd.kind : 'dohc') : is2T ? 'twostroke_port' : 'rotary_port',
        headBadge: is4T ? (hd ? hd.badge : 'DOHC 4V') : is2T ? (tsPort ? tsPort.badge : 'Porting') : (rPort ? rPort.badge : 'Porting'),
        vvlKind: is4T && !isDiesel ? (vvl ? vvl.vvlKind : 'none') : 'none',
        vvlBadge: is4T && !isDiesel ? (vvl ? vvl.badge : 'Fix') : is2T ? (tsReed ? tsReed.badge : 'Membran') : isRotary ? (rSeals ? rSeals.badge : 'Apex') : (dPump ? dPump.badge : 'Rail'),
        vvlKickRpm: is4T && !isDiesel && vvl ? vvl.kickRpm : 0,
        vvlLowTorque: is4T && !isDiesel && vvl ? vvl.lowTorque : 0,
        vvlHighPower: is4T && !isDiesel && vvl ? vvl.highPower : 0,
        twoStrokePipeId: tsPipe ? tsPipe.id : 'pipe_stock',
        twoStrokePipeBadge: tsPipe ? tsPipe.badge : 'Serie',
        rotaryPortId: rPort ? rPort.id : 'rport_stock',
        dieselPumpBadge: dPump ? dPump.badge : '1800 bar',
        dieselSmokeBonus: isDiesel && dPump && dPump.smokeBonus ? dPump.smokeBonus : 0.0,
        iatPenaltyC: hasTurbo || hasSuper ? ic.iatPenaltyC : 4,
        intercoolerDropBar: hasTurbo || hasSuper ? ic.pressureDropBar : 0,
        screamerPipe: wg.screamer,
        bovGain: wg.bovGain,
        compressorFlutter: wg.flutter,
        wastegateId: wg ? wg.id : 'internal_recirc',
        midpipeId: hasMid && mid ? mid.id : 'mid_stock',
        mufflerId: hasMuf && muf ? muf.id : 'muf_stock',
        headerId: hasHdr && hdr ? hdr.id : 'hdr_cast',
        turboMaxBoostBar: hasTurbo && tc ? (tc.maxBoostBar || 0) : 0,
        itbInstalled: air.id === 'itb' || (isCarbureted && carb && (carb.perCylinder || carb.id === 'carb_quad_itb' || carb.id === 'mfi_kugelfischer')),
        itbRasp: air.itbRasp + (isCarbureted && carb && (carb.perCylinder || carb.id === 'carb_quad_itb' || carb.id === 'mfi_kugelfischer') ? 0.35 : 0),
        intakeGain: air.intakeGain * (isCarbureted ? 1.15 : 1.0),
        throttleFlowScale: hasTb && tb && tb.flowScale ? tb.flowScale : 1.0,
        throttleResponseScale:
          (hasTb && tb ? tb.responseScale : 1.0) *
          (isCarbureted && activeCarb ? activeCarb.responseScale || 1.0 : 1.0) *
          (is2T && tsReed ? tsReed.responseScale || 1.0 : 1.0),
        veMultiplier:
          1.0 +
          air.veBonus +
          (hasMan && man ? man.veBonus : 0) +
          (is4T ? cam.veBonus + (hd ? hd.veMod : 0) : 0) +
          (is2T
            ? (tsPort ? tsPort.veBonus : 0) + (tsReed ? tsReed.veBonus : 0) + (tsPipe ? tsPipe.veBonus : 0)
            : hasHdr && hdr
            ? hdr.veBonus
            : 0) +
          (isRotary ? (rPort ? rPort.veBonus : 0) : 0) +
          (isDiesel && dPump ? dPump.railBonus : 0) +
          (hasDp && dp ? dp.veBonus : 0) +
          (isCarbureted && activeCarb ? activeCarb.veBonus || 0 : 0) +
          venturiVeMod +
          (combinedFlowBonus - 1) * 0.5,
        topEndShift:
          (hasMan && man ? man.topEndShift : 0) +
          (is4T ? cam.topEndShift + (hd ? hd.topEndMod : 0) : 0) +
          (is2T ? (tsPort ? tsPort.topEndShift : 0) + (tsPipe ? tsPipe.topEndShift : 0) : 0) +
          (isRotary && rPort ? rPort.topEndShift : 0),
        camOverlap: is2T
          ? Math.max(0.08, Math.min(0.65, p.camOverlap))
          : isRotary && rPort
          ? Math.max(0.12, Math.min(0.88, rPort.camOverlap))
          : Math.max(0.08, Math.min(0.88, (p.camOverlap * 0.4 + cam.camOverlap * 0.7))),
        // Never drop stock OHV presets below their own factory redline (fixes #21 & #112)
        safeRpmLimit: Math.max(
          p.redlineRpm,
          p.redlineRpm +
            (is4T ? vs.safeRpmBonus + (hd ? hd.rpmMod : 0) : 0) +
            (is2T ? (tsPort ? tsPort.safeRpmBonus : 0) + (tsReed ? tsReed.safeRpmBonus : 0) : 0) +
            (isRotary && rSeals ? rSeals.safeRpmBonus : 0) +
            (!is2T && oil ? oil.safeRpmBonus : 0)
        ),
        mechNoiseBonus: is4T ? vs.mechNoise + (hd ? hd.mechNoise : 0) : 0.04,
        maxSafeBoost: pr.maxSafeBoost + (blk ? blk.maxSafeBoostAdd : 0) + (isRotary && rSeals ? rSeals.maxSafeBoostAdd : 0),
        maxSafeCylBar: pr.maxSafeCylinderBar + (blk ? blk.maxCylAdd : 0),
        flywheelScale: fw.inertiaScale * (blk ? blk.inertiaMod : 1.0),
        compressionRatio: Math.max(4.5, p.compressionRatio + comp.crDelta),
        knockResistance:
          fuel.knockRes +
          (hasTurbo || hasSuper || (ic && ic.id === 'wmi_meth') ? ic.knockMargin : 0) +
          comp.knockRes,
        nosKnockRes: nos ? nos.nosKnockRes : 0,
        fuelType: fuel.id,
        stoichAfr: fuel.stoichAfr,
        fuelEnergyScale: fuel.energyScale,
        e85FlowFactor: fuel.e85Factor,
        injectorCc: inj.ccPerMin,
        fuelPumpLph: pump.lph + (isDiesel && dPump ? dPump.lphBonus : 0),
        fuelRegPressure: reg.pressureBar,
        fuelRegRising: reg.risingRate,
        misfireBoostLimit: isDiesel ? 99 : ign.misfireBoostLimit,
        sparkEnergy: isDiesel ? 1.0 : ign.sparkEnergy,
        nosPs: nos ? nos.nosPs : 0,
        nosChargeCool: nos ? nos.nosChargeCool : 0,
        nosWet: Boolean(nos && nos.isWet),
        coolMarginC: (cool ? cool.coolMarginC : 0) + (blk ? blk.coolBonus : 0),
        coolRate: cool ? cool.coolRate : 1.0,
        oilCoolMarginC: !is2T && oil ? oil.oilCoolMarginC : 0,
        oilFrictionBonus: (!is2T && oil ? oil.frictionBonus : 0) + (blk ? blk.frictionMod : 0),
        baseExhaustOpenness,
        exhaustOpenness: (() => {
          if (typeof this._userExhaustOpenness === 'number' && Number.isFinite(this._userExhaustOpenness)) {
            const minO = Math.max(0.2, baseExhaustOpenness - 0.25);
            return Math.min(1.0, Math.max(minO, this._userExhaustOpenness));
          }
          return baseExhaustOpenness;
        })(),
        exhaustBass: Math.min(
          1.1,
          Math.max(
            0.35,
            p.soundProfile.bassGain +
              (is2T
                ? tsSil
                  ? tsSil.bassDelta
                  : 0
                : (hasMid && mid ? mid.bassDelta : 0) + (hasMuf && muf ? muf.bassDelta : 0))
          )
        ),
        exhaustRasp: Math.min(
          1.1,
          Math.max(0.2, p.soundProfile.rasp + (is2T ? 0.14 : hasHdr && hdr ? hdr.raspDelta : 0) + air.itbRasp * 0.5)
        ),
        crackleScale: is2T
          ? (tsPipe ? tsPipe.crackleScale : 1.0) * (tsSil ? tsSil.crackleScale : 1.0)
          : (hasDp && dp ? dp.crackleScale : 1.0) * (hasMuf && muf ? muf.crackleScale : 1.0),
        uelDelayMs: hasHdr && hdr ? hdr.uelMs : null,
        transmission: trans,
        finalDriveRatio: fd.ratio,
        clutchBiteSpeed: cl.biteSpeed,
        clutchStallBonus: cl.stallBonus
      };

      if (this.autoShift === undefined) {
        this.autoShift = trans.kind === 'auto' || trans.kind === 'cvt';
      }

      // Update bank phase offset for UEL / Equal-Length headers; preserve preset default for neutral headers (uelMs == null)
      if (this.preset.bankPhaseOffsetMs) {
        const fallbackMs =
          typeof this._baseBankPhaseOffsetMs1 === 'number'
            ? this._baseBankPhaseOffsetMs1
            : this.preset.id === 'v8-crossplane'
            ? 2.6
            : 0.3;
        if (this.hw.uelDelayMs !== null && this.hw.uelDelayMs !== undefined) {
          this.preset.bankPhaseOffsetMs[1] =
            this.hw.uelDelayMs > 0 ? Math.max(fallbackMs, this.hw.uelDelayMs) : this.hw.uelDelayMs;
        } else {
          this.preset.bankPhaseOffsetMs[1] = fallbackMs;
        }
      }

      // Keep top-level tuning synced
      this.tuning.exhaustOpenness = this.hw.exhaustOpenness;
      this.tuning.flywheelScale = this.hw.flywheelScale;
      this.tuning.camAggression = this.hw.camOverlap;
      const boostCeiling = Math.max(3.2, (this.hw.hardwareMaxBoostBar || 0) + (this.ecu ? this.ecu.overboostAllow || 0 : 0));
      this.tuning.maxBoostBar = Math.min(boostCeiling, Math.max(0, this.tuning.maxBoostBar));
    }

    getEngineFamily() {
      return EngineSim.getEngineFamily(this.preset, this.parts);
    }

    getCycleDegrees() {
      return this.preset.type === 'rotary' || this.preset.isTwoStroke ? 360 : 720;
    }

    getDisplacementLiters() {
      if (EngineSim.getPresetDisplacementLiters) {
        return EngineSim.getPresetDisplacementLiters(this.preset).toFixed(2);
      }
      const p = this.preset;
      if (p.type === 'rotary') {
        const val = p.customRotaryLiters
          ? Number(p.customRotaryLiters)
          : 0.654 * p.cylinders * Math.pow((p.boreMm || 105) / 105, 2) * ((p.strokeMm || 60) / 60);
        return val.toFixed(2);
      }
      const radiusCm = p.boreMm / 20;
      const strokeCm = p.strokeMm / 10;
      const cylVolCc = Math.PI * radiusCm * radiusCm * strokeCm;
      return ((cylVolCc * p.cylinders) / 1000).toFixed(2);
    }

    setIgnition(on) {
      this.ignitionOn = on;
      if (!on) {
        this.starterActive = false;
        this.dynoSweep.active = false;
      }
    }

    setFuelEnabled(on) {
      this.fuelEnabled = Boolean(on);
      if (!this.fuelEnabled) {
        this.dynoSweep.active = false;
      }
    }

    setDamageEnabled(on) {
      this.damageEnabled = Boolean(on);
      if (!this.damageEnabled) {
        this.engineSeized = false;
      } else if (this.health && this.health.block <= 0) {
        // Keep engineSeized consistent if toggled back ON with a ruined block (fixes #23)
        this.engineSeized = true;
      }
    }

    setTimeScale(scale) {
      this.timeScale = Math.max(0.02, Math.min(1.0, Number(scale) || 1.0));
    }

    repairSubsystem(key) {
      if (key && this.health && Object.prototype.hasOwnProperty.call(this.health, key)) {
        this.health[key] = 100;
        if (key === 'block') this.engineSeized = false;
      }
    }

    repairAll() {
      if (!this.health) return;
      Object.keys(this.health).forEach((k) => {
        this.health[k] = 100;
      });
      this.engineSeized = false;
      this.knockCount = 0;
    }

    triggerStarter(active) {
      if (!this.ignitionOn && active) {
        this.ignitionOn = true;
      }
      this.starterActive = active;
      if (active) {
        this.starterTimer = 1.25;
      }
    }

    getMaxGear() {
      const trans = this.hw && this.hw.transmission;
      if (!trans) return 6;
      if (trans.kind === 'cvt') return 1; // D / Drive
      return trans.ratios.length - 1;
    }

    _getDriveMultiplier(bmepDispL, vehicleMass, wheelRadius) {
      const p = this.preset;
      const trans = this.hw && this.hw.transmission;
      if (!trans || trans.kind === 'cvt' || trans.id === 'truck_12') return 1.0;

      const red = Math.max(1200, p.redlineRpm || 7200);
      let rpmScale = 1.0;
      if (red > 7400) {
        rpmScale = Math.min(2.65, Math.pow(red / 7200, 0.72));
      } else if (red < 5500 && (p.peakTorqueNm || 0) >= 160) {
        rpmScale = Math.max(0.58, Math.pow(red / 6200, 0.52));
      }

      const small2tScale =
        p.isTwoStroke && bmepDispL <= 0.12 ? 1.55 : p.isTwoStroke && bmepDispL <= 0.32 ? 1.28 : 1.0;
      let mult = Math.max(rpmScale, small2tScale);

      const mass = Math.max(60, vehicleMass || 1420);
      const radius = Math.max(0.18, wheelRadius || 0.32);
      if (mass >= 950 && (p.peakTorqueNm || 0) >= 20) {
        const tireScale = radius > 0.34 ? Math.min(1.65, radius / 0.33) : 1.0;
        const effTorque = Math.max(20, (p.peakTorqueNm || 100) * mult);
        const massPerNm = mass / effTorque;
        const heavyScale = massPerNm > 6.8 ? Math.min(2.15, 1.0 + (massPerNm - 6.8) * 0.082) : 1.0;
        mult *= Math.max(tireScale, heavyScale);
      } else if (radius > 0.40) {
        mult *= Math.min(1.5, radius / 0.34);
      }

      return Math.max(0.55, Math.min(4.8, mult));
    }

    requestShift(newGear) {
      const maxG = this.getMaxGear();
      const target = Math.max(0, Math.min(maxG, newGear));
      if (target === this.gear && !this.shiftState.active) return;
      if (this.shiftState.active && target === this.shiftState.toGear) return;

      // Instant shift to Neutral
      if (target === 0) {
        this.gear = 0;
        this.shiftState.active = false;
        this.shiftCutActive = false;
        this.shiftCooldown = 0;
        this.upshiftDownshiftGuard = 0;
        this.clutchEngagement = 1.0;
        return;
      }

      const trans = this.hw.transmission;
      const fromGear = this.shiftState.active ? this.shiftState.toGear : this.gear;
      const isUpshift = target > fromGear;

      // Shifting out of Neutral into 1st at a standstill or rolling
      if (fromGear === 0) {
        this.gear = target;
        this.shiftState.active = false;
        this.clutchEngagement = 0.08;
        return;
      }

      // Active gear-to-gear shift transition
      const shiftSec = Math.max(0.04, trans.shiftTimeMs / 1000);
      this.shiftState = {
        active: true,
        timer: 0,
        totalTime: shiftSec,
        fromGear,
        toGear: target,
        isUpshift,
        shiftStartRpm: this.rpm,
        blipThrottle: !isUpshift && trans.revMatchDownshift ? 0.78 : 0
      };
      this.clutchEngagement = 0;

      // DCT / Sequential / Manual Flat-Foot upshift ignition-cut pop ("DSG-Fart" / FFS bang)
      const isFlatFootUpshift = isUpshift && trans.kind === 'manual' && this.ecu.flatFootShift && this.throttleInput > 0.35;
      if (
        isUpshift &&
        (trans.ignCutOnUpshift || isFlatFootUpshift) &&
        this.throttleInput > 0.35 &&
        this.ignitionOn &&
        this.fuelEnabled &&
        !this.engineSeized &&
        this.rpm > 140 &&
        this.getEngineFamily() !== 'diesel'
      ) {
        this.backfirePulse = Math.min(1.0, this.backfirePulse + 0.72 * this.hw.crackleScale);
        if (this.hw.crackleScale >= 0.9 || trans.kind === 'sequential' || isFlatFootUpshift) {
          this.exhaustFlame = Math.min(1.0, this.exhaustFlame + 0.75);
        }
      }
      // Upshift with boost releases BOV / Turbo Flutter scaled directly by boost pressure (turbo only)
      const shiftBovAllowed =
        isUpshift &&
        this.hw.hasTurbo &&
        this.boostBar > 0.12 &&
        this.ignitionOn &&
        ((trans.kind === 'manual' && !this.ecu.flatFootShift) ||
          trans.kind === 'auto' ||
          trans.kind === 'dct' ||
          trans.kind === 'sequential');
      if (shiftBovAllowed) {
        const boostNorm = Math.min(1.0, Math.pow(this.boostBar / 1.8, 0.85));
        const shiftScale = trans.kind === 'dct' || trans.kind === 'sequential' ? 0.78 : 1.0;
        const effGain = this.hw.compressorFlutter >= 0.30 ? Math.max(0.85, this.hw.bovGain) : Math.max(0.45, this.hw.bovGain);
        this.bovPulse = Math.min(1.0, Math.max(this.bovPulse, boostNorm * effGain * shiftScale));
        this.bovBoostBar = this.boostBar;
        this.bovLatched = true;
        this.peakBoostForBov = 0;
      }
    }

    shiftUp() {
      const cur = this.shiftState.active ? this.shiftState.toGear : this.gear;
      this.requestShift(cur + 1);
    }

    shiftDown() {
      const cur = this.shiftState.active ? this.shiftState.toGear : this.gear;
      this.requestShift(Math.max(0, cur - 1));
    }

    startDynoSweep() {
      if (this.engineSeized || !this.fuelEnabled) return;
      if (this.liveDynoMap && this.liveDynoMap.size >= 4) {
        this.archiveCurrentDynoRun();
      }
      const baseIdle = this.ecu && this.ecu.idleRpm !== undefined ? this.ecu.idleRpm : this.preset.idleRpm;
      const chokeFastIdle = this.hw.isCarbureted && this.ecu && this.ecu.carb ? (this.ecu.carb.chokePct / 100) * 520 : 0;
      const activeIdle = baseIdle + chokeFastIdle;
      if (!this.ignitionOn || this.rpm < 400) {
        this.ignitionOn = true;
        this.rpm = Math.max(this.rpm, activeIdle);
        this.omega = (this.rpm * Math.PI) / 30;
      }
      this.gear = 0;
      this.shiftState.active = false;
      if (this.ecu && this.ecu.launchControl) this.ecu.launchControl.activeHold = false;
      this.vehicleSpeedMs = 0;
      this.vehicleSpeedKmh = 0;
      this.liveDynoMap.clear();
      this.dynoSweep.active = true;
      this.dynoSweep.phase = 'spooling';
      // Start below torquePeakRpm for diesels/big turbos so boost builds cleanly,
      // and always stay safely below the active rev limiter (fixes #10 & #103)
      const peakRpm = this.preset.torquePeakRpm || 3000;
      const limiterRpm = (this.ecu && this.ecu.revLimiterRpm) || this.preset.redlineRpm;
      const maxStartRpm = Math.max(activeIdle + 200, limiterRpm - 400);
      const rawTarget = Math.max(
        activeIdle + 250,
        Math.min(Math.round(activeIdle * 1.45), Math.round(peakRpm * 0.72))
      );
      this.dynoSweep.targetRpm = Math.min(rawTarget, maxStartRpm);
      this.dynoSweep.spoolHoldTimer = (this.hw.hasTurbo || this.preset.fuelType === 'diesel') ? 1.25 : 0.25;
      this.dynoSweep.elapsed = 0;
      this.dynoSweep.peakBoostBar = 0;
      this.dynoPeakBoostBar = 0;
      this.dynoSweep.samples = [];
    }

    stopDynoSweep() {
      this.dynoSweep.active = false;
      this.dynoSweep.phase = 'idle';
      if (this.liveDynoMap && this.liveDynoMap.size >= 4) {
        this.archiveCurrentDynoRun();
      }
    }

    clearDynoData(clearHistory = true) {
      this.liveDynoMap.clear();
      this.dynoSweep.samples = [];
      this.dynoSweep.peakBoostBar = 0;
      this.dynoPeakBoostBar = 0;
      if (clearHistory) {
        this.dynoHistory = [];
        this._lastArchivedHash = '';
      }
    }

    archiveCurrentDynoRun(customTag) {
      const curve = this.getDynoCurve();
      if (curve.length < 3) return false;
      let peakPs = 0;
      let peakPsRpm = 0;
      let peakNm = 0;
      let peakNmRpm = 0;
      for (const pt of curve) {
        if (pt.powerPs > peakPs) {
          peakPs = pt.powerPs;
          peakPsRpm = pt.rpm;
        }
        if (pt.torqueNm > peakNm) {
          peakNm = pt.torqueNm;
          peakNmRpm = pt.rpm;
        }
      }
      const hash = `${curve.length}:${Math.round(peakPs)}:${peakPsRpm}:${Math.round(peakNm)}`;
      if (hash === this._lastArchivedHash) return false;
      this._lastArchivedHash = hash;

      const runIdx = (this.dynoHistory.length > 0 ? this.dynoHistory[this.dynoHistory.length - 1].runNumber : 0) + 1;
      const archivedBoost =
        Math.max(this.dynoSweep.peakBoostBar || 0, this.dynoPeakBoostBar || 0, this.boostBar || 0) ||
        this.tuning.maxBoostBar ||
        0;
      const hwTag = this.hw.isCarbureted
        ? `${this.hw.carbName}`
        : this.hw.hasTurbo || this.hw.hasSuper
        ? `${archivedBoost.toFixed(1)}b`
        : 'NA';
      const label = customTag || `#${runIdx} ${hwTag}${this.hw.nosPs > 0 ? `+NOS` : ''}`;

      this.dynoHistory.push({
        runNumber: runIdx,
        label,
        peakPs,
        peakPsRpm,
        peakNm,
        peakNmRpm,
        samples: curve.map((pt) => ({ ...pt }))
      });
      if (this.dynoHistory.length > 3) {
        this.dynoHistory.shift();
      }
      return true;
    }

    computeVolumetricEfficiency(rpm) {
      const redline = this.ecu.revLimiterRpm;
      const peakShift = 1 + this.hw.topEndShift * 0.45;
      const peakRpm = Math.min(redline * 0.9, this.preset.torquePeakRpm * peakShift);
      const norm = rpm / Math.max(1000, peakRpm);
      const cam = this.hw.camOverlap;

      let ve;
      if (norm < 1.0) {
        ve = 0.62 + 0.38 * Math.sin(norm * (Math.PI / 2));
        ve -= cam * 0.16 * (1 - norm);
      } else {
        const over = (rpm - peakRpm) / Math.max(800, redline - peakRpm);
        const dropoff = this.preset.fuelType === 'diesel' ? 0.42 : Math.max(0.06, 0.22 - cam * 0.14 - this.hw.topEndShift * 0.25);
        ve = 1.0 - dropoff * Math.pow(Math.max(0, over), 1.45);
      }

      // Valve float penalty if exceeding springs' safe RPM
      this.valveFloat = rpm > this.hw.safeRpmLimit + 250;
      if (this.valveFloat) {
        const overSafe = (rpm - this.hw.safeRpmLimit) / 1000;
        ve *= Math.max(0.35, 1.0 - overSafe * 0.35);
      }

      if (rpm > redline) {
        const overRed = (rpm - redline) / 600;
        ve *= Math.max(0.15, 1.0 - overRed * 0.55);
      }

      // Auxiliary ECU map contribution (VVT cam advance / 2T Power-Valve)
      const family = this.getEngineFamily();
      let auxVeScale = 1.0;
      if (this.ecu && this.ecu.auxMap) {
        const mapKpa = (this.manifoldPressureBar || 1.0) * 100;
        const auxVal = sampleTable2D(this.ecu.auxMap, this.ecu.loadRowsKpa, this.ecu.rpmCols, mapKpa, rpm);
        if (family === 'twostroke' && this.ecu.twostroke && this.ecu.twostroke.powerValveEnabled) {
          // Closed Power-Valve boosts low-RPM torque; opening triggers classic 2-stroke resonance surge
          const normRpm = rpm / Math.max(1000, redline);
          if (normRpm < 0.55) auxVeScale = 1.06 - (auxVal / 100) * 0.08;
          else auxVeScale = 0.88 + (auxVal / 100) * 0.24;
        } else if (family === 'gasoline') {
          // VVT cam advance improves midrange breathing
          auxVeScale = 0.96 + Math.max(0, Math.min(40, auxVal)) * 0.0024;
        }
      }

      // Variable Valve Timing / VTEC / VVL torque & high-cam crossover
      let vvlMult = 1.0;
      const vvlK = this.hw.vvlKind || 'none';
      const normRpmVvl = rpm / Math.max(1200, redline);
      if (vvlK === 'vtec') {
        const kick = Math.min(redline - 400, this.hw.vvlKickRpm || 5300);
        const blend = Math.max(0, Math.min(1, (rpm - kick) / 280));
        this.vtecActive = rpm >= kick && !this.preset.isTwoStroke && this.preset.type !== 'rotary';
        vvlMult = 1.0 + this.hw.vvlLowTorque * (1 - blend) + this.hw.vvlHighPower * blend;
      } else if (vvlK === 'continuous') {
        const kick = Math.min(redline - 600, this.hw.vvlKickRpm || 4200);
        this.vtecActive = rpm >= kick && !this.preset.isTwoStroke && this.preset.type !== 'rotary';
        vvlMult = 1.0 + this.hw.vvlLowTorque * (1 - normRpmVvl * 0.45) + this.hw.vvlHighPower * Math.pow(normRpmVvl, 1.2);
      } else if (vvlK === 'vvt' || vvlK === 'dual_vvt') {
        this.vtecActive = false;
        vvlMult = 1.0 + this.hw.vvlLowTorque * (1 - normRpmVvl * 0.55) + this.hw.vvlHighPower * normRpmVvl;
      } else {
        this.vtecActive = false;
      }

      // Damage penalties on clogged catalyst (only if engine supports downpipe/cat) or valvetrain float
      const downpipeSupported = EngineSim.isSlotCompatible ? EngineSim.isSlotCompatible('downpipe', this.preset, this.parts) : true;
      const catPenalty = downpipeSupported && this.damageEnabled && this.health.catalyst < 60 ? 0.62 + 0.38 * (this.health.catalyst / 60) : 1.0;
      const vtPenalty = this.damageEnabled && this.health.valvetrain < 70 ? 0.72 + 0.28 * (this.health.valvetrain / 70) : 1.0;
      const rpmFracTb = Math.min(1.0, Math.max(0, rpm / Math.max(1000, redline)));
      const tbFlowMult = 1 + ((this.hw.throttleFlowScale || 1.0) - 1.0) * (0.3 + 0.7 * rpmFracTb);
      return Math.max(0.25, Math.min(1.48, ve * this.hw.veMultiplier * auxVeScale * vvlMult * tbFlowMult * catPenalty * vtPenalty));
    }

    step(dt) {
      const clampedDt = Math.min(dt, 0.05) * (this.timeScale || 1.0);
      const subSteps = 6;
      const subDt = clampedDt / subSteps;
      this._sparkBlowoutInStep = false;
      this._rawWheelForceSum = 0;
      this._tcActiveInStep = false;

      for (let s = 0; s < subSteps; s++) {
        this._subStep(subDt);
      }
      this.rawWheelForceN = this._rawWheelForceSum / subSteps;
      this.tcActive = this._tcActiveInStep;

      this._updateCylinderStates();
      this._recordDynoSample();
      if (this._pendingDynoArchive) {
        this._pendingDynoArchive = false;
        this.archiveCurrentDynoRun();
      }
      if (this.obd) this.obd.evaluate(this, clampedDt);
    }

    _subStep(dt) {
      const p = this.preset;
      const ecu = this.ecu;
      const hw = this.hw;
      const trans = hw.transmission;
      const redline = ecu.revLimiterRpm;
      const cycleDeg = this.getCycleDegrees();

      if (this.starterTimer > 0) {
        this.starterTimer -= dt;
        if (this.starterTimer <= 0 && this.rpm >= Math.max(360, p.idleRpm * 0.68)) {
          this.starterActive = false;
        }
      }
      // Safety timeout: stop cranking after 8 s if fuel is off / engine doesn't start (fixes #27)
      if (this.starterActive) {
        this._starterRunSec = (this._starterRunSec || 0) + dt;
        if (this._starterRunSec > 8.0) {
          this.starterActive = false;
          this._starterRunSec = 0;
        }
      } else {
        this._starterRunSec = 0;
      }

      // Advance active gear shift timer
      this.shiftCutActive = false;
      if (this.shiftState.active) {
        this.shiftState.timer += dt;
        if (this.shiftState.isUpshift) {
          const isManualFfs = trans.kind === 'manual' && ecu.flatFootShift && this.throttleInput > 0.2;
          const isManualLift = trans.kind === 'manual' && !ecu.flatFootShift;
          // Cut ignition during upshift on DCT/Sequential, Manual Flat-Foot Shift, or if RPM would bounce into the limiter
          if (
            (trans.ignCutOnUpshift && this.throttleInput > 0.35) ||
            isManualFfs ||
            (isManualLift && (this.throttleInput > 0.2 || this.rpm >= redline - 350))
          ) {
            this.shiftCutActive = true;
          }
          // Soft-hold RPM AND omega during shift pause so it never spikes into the rev limiter (fixes #27 & #82)
          const flareHeadroom = trans.kind === 'auto' ? 0 : 40;
          const shiftCap = Math.min(redline - 180, (this.shiftState.shiftStartRpm || redline) + flareHeadroom);
          if (this.rpm > shiftCap) {
            this.rpm = shiftCap;
            this.omega = (shiftCap * Math.PI) / 30;
          }
          // Pre-synchronize engine speed smoothly toward the target gear during upshift (prevents clutch-slam wheelspin)
          const nextRatio = trans.ratios[this.shiftState.toGear];
          if (nextRatio > 0 && this.vehicleSpeedMs > 1.5 && this.vehicle && this.vehicle.wheelRadius > 0) {
            const dispLShift = EngineSim.getPresetDisplacementLiters
              ? EngineSim.getPresetDisplacementLiters(p)
              : (Math.PI * Math.pow(p.boreMm / 2, 2) * p.strokeMm * p.cylinders) / 1e6;
            const driveMult = this._getDriveMultiplier(dispLShift, this.vehicle.massKg, this.vehicle.wheelRadius);
            const targetNextOmega = (this.vehicleSpeedMs / this.vehicle.wheelRadius) * nextRatio * hw.finalDriveRatio * driveMult;
            const minSyncOmega = (p.idleRpm * Math.PI) / 30;
            if (this.omega > Math.max(minSyncOmega, targetNextOmega)) {
              const syncRate = trans.kind === 'dct' || trans.kind === 'sequential' ? 14.0 : trans.kind === 'auto' ? 11.0 : 8.5;
              this.omega += (Math.max(minSyncOmega, targetNextOmega) - this.omega) * Math.min(1, dt * syncRate);
              this.rpm = (this.omega * 30) / Math.PI;
            }
          }
        }
        if (this.shiftState.timer >= this.shiftState.totalTime) {
          const wasUpshift = this.shiftState.isUpshift;
          this.gear = this.shiftState.toGear;
          this.shiftState.active = false;
          this.shiftCutActive = false;
          this.shiftCooldown = trans.kind === 'auto' ? 0.5 : (trans.kind === 'dct' || trans.kind === 'sequential' ? 0.35 : 0.25);
          if (wasUpshift) {
            this.upshiftDownshiftGuard = trans.kind === 'auto' ? 0.75 : 0.4;
          }
          this.clutchEngagement =
            trans.kind === 'dct' || trans.kind === 'sequential'
              ? 0.55
              : trans.kind === 'auto'
              ? 0.45
              : 0.15;
        }
      } else {
        if (this.shiftCooldown > 0) this.shiftCooldown = Math.max(0, this.shiftCooldown - dt);
        if (this.upshiftDownshiftGuard > 0) this.upshiftDownshiftGuard = Math.max(0, this.upshiftDownshiftGuard - dt);
        if (this.clutchPedal > 0.7) {
          this.clutchEngagement = Math.max(0, 1 - this.clutchPedal);
        } else {
          const engageSpeed =
            (trans.kind === 'dct' || trans.kind === 'sequential' ? 14.0 : trans.kind === 'auto' ? 9.5 : 5.5) *
            hw.clutchBiteSpeed;
          this.clutchEngagement = Math.min(1.0, this.clutchEngagement + dt * engageSpeed);
        }
      }

      // Automatic shifting logic when autoShift enabled (and not holding Launch Control)
      if (
        this.autoShift &&
        this.gear > 0 &&
        !this.shiftState.active &&
        !this.dynoSweep.active &&
        !(ecu.launchControl.enabled && ecu.launchControl.activeHold) &&
        trans.kind !== 'cvt'
      ) {
        const maxG = this.getMaxGear();
        const upshiftRpm = Math.min(
          redline - 120,
          p.idleRpm + (redline - p.idleRpm) * (0.36 + 0.58 * Math.pow(this.throttleInput, 0.7))
        );
        let downshiftRpm = Math.max(p.idleRpm + 350, redline * (this.throttleInput > 0.8 ? 0.58 : 0.24));
        if (this.gear > 1) {
          const ratioCur = trans.ratios[this.gear] || 1.0;
          const ratioPrev = trans.ratios[this.gear - 1] || ratioCur;
          const ratioStep = ratioCur / Math.max(0.01, ratioPrev);
          // Cap downshiftRpm safely below post-upshift landed RPM to prevent 1->2->1 hunting (fixes #82)
          const maxSafeDownshift = Math.max(p.idleRpm + 180, upshiftRpm * ratioStep * 0.82);
          downshiftRpm = Math.min(downshiftRpm, maxSafeDownshift);
        }
        if (this.shiftCooldown <= 0 && this.vehicleSpeedMs > 0.5 && this.rpm >= upshiftRpm && this.gear < maxG) {
          this.requestShift(this.gear + 1);
        } else if (
          this.shiftCooldown <= 0 &&
          (this.upshiftDownshiftGuard <= 0 || this.brakePedal > 0.25) &&
          this.rpm < downshiftRpm &&
          this.gear > 1
        ) {
          this.requestShift(this.gear - 1);
        }
      }

      let requestedThrottle = this.throttleInput;
      // Apply E-Gas Pedal Map unless neutral zero or automatic blip/dyno sweep
      if (
        requestedThrottle > 0.005 &&
        !this.dynoSweep.active &&
        !this.shiftState.active &&
        ecu.pedalMap
      ) {
        const pedalInPct = requestedThrottle * 100;
        const firstRowPct = ecu.pedalRowsPct[0] || 10;
        let mappedPct = sampleTable2D(
          ecu.pedalMap,
          ecu.pedalRowsPct,
          ecu.rpmCols,
          Math.max(pedalInPct, firstRowPct),
          this.rpm
        );
        if (pedalInPct < firstRowPct && firstRowPct > 0) {
          mappedPct *= pedalInPct / firstRowPct;
        }
        this.currentPedalOut = mappedPct;
        requestedThrottle = Math.max(0, Math.min(1, mappedPct / 100));
      } else {
        this.currentPedalOut = Math.round(requestedThrottle * 100);
      }

      // During manual non-FFS upshift or automatic upshift torque management, cut throttle so engine doesn't flare
      if (this.shiftState.active) {
        if (this.shiftState.isUpshift) {
          if ((trans.kind === 'manual' && !ecu.flatFootShift) || trans.kind === 'auto') {
            requestedThrottle = 0;
          }
        } else if (this.shiftState.blipThrottle > 0) {
          requestedThrottle = Math.max(requestedThrottle, this.shiftState.blipThrottle);
        }
      }
      const family = this.getEngineFamily();
      const isDiesel = family === 'diesel';
      if (this.dynoSweep.active) {
        if (this.engineSeized || !this.fuelEnabled || !this.ignitionOn) {
          this.dynoSweep.active = false;
          this.dynoSweep.phase = 'idle';
          requestedThrottle = 0;
        } else {
          this.dynoSweep.elapsed = (this.dynoSweep.elapsed || 0) + dt;
          if (this.dynoSweep.phase === 'spooling') {
            if (this.dynoSweep.elapsed > 6.0) {
              // Safety timeout: never hang forever in spooling if engine cannot build RPM
              this.dynoSweep.active = false;
              this.dynoSweep.phase = 'done';
              requestedThrottle = 0;
            } else if (this.rpm < this.dynoSweep.targetRpm - 180) {
              requestedThrottle = 0.55;
            } else if (this.rpm > this.dynoSweep.targetRpm + 350) {
              requestedThrottle = 0.05;
            } else {
              // Hold near targetRpm under dyno brake so turbos/diesels build boost before sweeping
              requestedThrottle = (hw.hasTurbo || family === 'diesel') ? 0.85 : 0.45;
              this.dynoSweep.spoolHoldTimer = Math.max(0, (this.dynoSweep.spoolHoldTimer || 0) - dt);
              if (this.dynoSweep.spoolHoldTimer <= 0) {
                this.dynoSweep.phase = 'sweeping';
              }
            }
          } else if (this.dynoSweep.phase === 'sweeping') {
            requestedThrottle = 1.0;
            if (this.boostBar > (this.dynoSweep.peakBoostBar || 0)) {
              this.dynoSweep.peakBoostBar = this.boostBar;
            }
            if (this.rpm >= redline - 60 || this.dynoSweep.elapsed > 45.0) {
              this.dynoSweep.active = false;
              this.dynoSweep.phase = 'done';
              this._pendingDynoArchive = true;
              requestedThrottle = 0;
            }
          }
        }
      }

      // Idle Air Control + Cam Lope / Wankel Bridgeport / Carburetor Choke Fast-Idle
      let idleThrottle = 0;
      const activeIdleRpm = ecu.idleRpm !== undefined ? ecu.idleRpm : p.idleRpm;
      const chokeFastIdle = hw.isCarbureted && ecu.carb ? (ecu.carb.chokePct / 100) * 520 : 0;
      if (this.ignitionOn && this.rpm > 180) {
        let lopeAmp = hw.camOverlap * 65;
        if (family === 'rotary' && ecu.rotary) {
          if (ecu.rotary.portStyle === 'bridge') lopeAmp = 195;
          else if (ecu.rotary.portStyle === 'street') lopeAmp = 105;
        }
        const lope =
          lopeAmp *
          Math.sin((this.crankAngleDeg * Math.PI) / 180) *
          Math.max(0, 1 - (this.rpm - activeIdleRpm) / 950);
        const targetIdle = activeIdleRpm + chokeFastIdle + lope;
        const err = targetIdle - this.rpm;
        // PI idle controller with anti-windup integral frozen while driver is on throttle (fixes #52!)
        if (this._idleIntegral === undefined) this._idleIntegral = 0;
        if (requestedThrottle < 0.04 && Math.abs(err) < 600) {
          this._idleIntegral = Math.max(-0.04, Math.min(0.22, this._idleIntegral + err * 0.00028 * dt));
        }
        idleThrottle = Math.max(0, Math.min(0.45, 0.055 + err * 0.00065 + this._idleIntegral));
      } else {
        this._idleIntegral = 0;
      }

      const targetEff = this.ignitionOn ? Math.max(requestedThrottle, idleThrottle) : 0;
      const thrClosing = targetEff < this.effectiveThrottle;
      const thrResp = thrClosing ? 75.0 : 24 * hw.throttleResponseScale;
      this.effectiveThrottle += (targetEff - this.effectiveThrottle) * Math.min(1, dt * thrResp);

      // Carburetor Accelerator Pump transient pulse on fast throttle snap (4-stroke carbs only; 2T slide carbs don't use accel pumps)
      const thrDelta = Math.max(0, requestedThrottle - this.prevThrottleInput);
      const thrRate = thrDelta / Math.max(0.001, dt);
      if (hw.isCarbureted && !p.isTwoStroke && thrRate > 1.8) {
        this.accelPumpPulse = Math.min(1.0, this.accelPumpPulse + thrDelta * 1.45);
      } else {
        this.accelPumpPulse = Math.max(0, this.accelPumpPulse - dt * 4.5);
      }

      // Blow-off valve / Turbo Flutter ("Stututu") on throttle lift
      // Uses peak-boost latch so smooth keyboard ramp-down (W/Space release) ALWAYS triggers reliably!
      if (this.peakBoostForBov === undefined) this.peakBoostForBov = 0;
      if (this.bovLatched === undefined) this.bovLatched = false;

      if (requestedThrottle > 0.38) {
        this.bovLatched = false;
        if (this.boostBar > 0.08) {
          this.peakBoostForBov = Math.max(this.peakBoostForBov, this.boostBar);
        }
      }

      const fastLift = this.prevThrottleInput - requestedThrottle > 0.18 && this.boostBar > 0.08;
      const smoothLift = !this.bovLatched && requestedThrottle < 0.30 && this.peakBoostForBov > 0.08;

      if ((fastLift || smoothLift) && hw.hasTurbo) {
        const relBoost = Math.max(this.boostBar, this.peakBoostForBov);
        // Scale strictly with actual boost pressure (0.08 bar = subtle whisper/chirp, 1.8+ bar = full blast)
        const boostNorm = Math.min(1.0, Math.pow(Math.max(0, relBoost) / 1.8, 0.85));
        const effGain = hw.compressorFlutter >= 0.30 ? Math.max(0.85, hw.bovGain) : Math.max(0.45, hw.bovGain);
        this.bovPulse = Math.min(1.0, Math.max(this.bovPulse, boostNorm * effGain));
        this.bovBoostBar = relBoost;
        this.turboSpool *= 0.86;
        this.bovLatched = true;
        this.peakBoostForBov = 0;
      }
      this.prevThrottleInput = requestedThrottle;
      this.bovPulse = Math.max(0, this.bovPulse - dt * 2.2);
      if (this.bovPulse <= 0.001) {
        this.bovBoostBar = Math.max(0, (this.bovBoostBar || 0) - dt * 1.5);
      }

      // ECU Boost Target from 8x8 map + Boost-by-Gear
      const mapTargetBoost = sampleTable2D(
        ecu.boostMap,
        ecu.throttleRowsPct,
        ecu.rpmCols,
        this.effectiveThrottle * 100,
        this.rpm
      );
      const gearIdx = Math.min(ecu.boostByGear.length - 1, Math.max(0, this.gear - 1));
      const gearMult = this.gear > 0 ? ecu.boostByGear[gearIdx] : 1.0;
      const ecuOverboost = hw.hasTurbo || hw.hasSuper ? (ecu.overboostAllow || 0) : 0;
      const hardBoostCap = hw.hasTurbo || hw.hasSuper ? Math.min(hw.hardwareMaxBoostBar + ecuOverboost, this.tuning.maxBoostBar) : 0;
      this.targetBoostBar = Math.max(0, Math.min(hardBoostCap, mapTargetBoost * gearMult) - hw.intercoolerDropBar);

      // Launch control boost target override when holding launch RPM
      const launchActive =
        !this.dynoSweep.active &&
        this.ignitionOn &&
        this.vehicleSpeedKmh < 10 &&
        !isDiesel &&
        !hw.isCarbureted &&
        ecu.launchControl.enabled &&
        ecu.launchControl.activeHold &&
        this.gear <= 1 &&
        requestedThrottle > 0.65;
      if (launchActive && hw.hasTurbo) {
        this.targetBoostBar = Math.min(hardBoostCap, ecu.launchControl.boostTargetBar);
      }
      // Snapshot pre-damage requested boost so OBD P0299 remains active even when health.turbo < 15 (fixes #114)
      this.preDamageTargetBoostBar = this.targetBoostBar;
      if (this.damageEnabled && (hw.hasTurbo || hw.hasSuper)) {
        if (this.health.turbo < 15) {
          this.targetBoostBar = 0;
        } else if (this.health.turbo < 75) {
          this.targetBoostBar *= 0.4 + 0.6 * (this.health.turbo / 75);
        }
      }

      // Turbo / Supercharger dynamics
      const alsActive =
        hw.hasTurbo &&
        !hw.isCarbureted &&
        ecu.antilag.mode !== 'off' &&
        this.ignitionOn &&
        this.rpm > p.idleRpm + 900;
      if (hw.hasTurbo || hw.hasSuper) {
        let turboContribution = 0;
        let superContribution = 0;
        const turboDestroyed = this.damageEnabled && this.health.turbo < 15;
        const noBoostTarget = this.targetBoostBar <= 0.001;

        if (hw.hasTurbo) {
          const alsFlow = !isDiesel && alsActive ? (ecu.antilag.mode === 'rally' ? 0.85 : 0.45) : 0;
          const launchFlow = launchActive ? 0.72 : 0;
          const coalFlow = isDiesel && ecu.diesel && ecu.diesel.rollingCoal ? ecu.diesel.smokeIntensity * this.effectiveThrottle * 0.24 : 0;
          const exhaustEnergy = Math.max(
            alsFlow,
            launchFlow,
            ((this.rpm / Math.max(2500, redline)) * (0.28 + 1.05 * this.effectiveThrottle)) + coalFlow
          ) * (this.ignitionOn ? 1 : 0);

          const alsSpoolHold = !turboDestroyed && hardBoostCap > 0.001 && !isDiesel && alsActive;
          const threshold = hw.spoolThreshold || 0.13;
          const targetSpool =
            turboDestroyed || (noBoostTarget && !alsSpoolHold)
              ? 0
              : Math.max(0, Math.min(1.05, (exhaustEnergy - threshold) / 0.55));
          const rate = (targetSpool > this.turboSpool ? 2.4 : 3.8) * hw.spoolRate;
          this.turboSpool += (targetSpool - this.turboSpool) * Math.min(1, dt * rate);
          if (targetSpool === 0 && this.turboSpool < 0.001) this.turboSpool = 0;
          turboContribution = turboDestroyed ? 0 : this.turboSpool * Math.max(0, this.targetBoostBar);
        }

        if (hw.hasSuper) {
          const rpmNormSc = Math.min(1, this.rpm / Math.max(2000, redline));
          const scFrac =
            turboDestroyed || noBoostTarget || !this.ignitionOn
              ? 0
              : hw.superKind === 'centrifugal'
              ? Math.pow(rpmNormSc, 1.35)
              : Math.min(1, 0.72 + 0.28 * rpmNormSc) * Math.min(1, this.rpm / Math.max(400, p.idleRpm * 1.15));
          const scTarget = hw.hasTurbo
            ? Math.min(Math.max(0, this.targetBoostBar), hw.superMaxBoostBar || this.targetBoostBar)
            : Math.max(0, this.targetBoostBar);
          superContribution = scFrac * scTarget * (0.45 + 0.55 * this.effectiveThrottle);
          if (!hw.hasTurbo) this.turboSpool = 0;
        }

        const rawBoost = hw.hasTurbo && hw.hasSuper ? Math.max(turboContribution, superContribution) : turboContribution + superContribution;
        this.boostBar = turboDestroyed || noBoostTarget ? 0 : Math.min(this.targetBoostBar + 0.08, rawBoost);
        this.wastegateOpen =
          hw.hasTurbo && this.boostBar >= this.targetBoostBar - 0.03 && this.targetBoostBar > 0.2
            ? Math.min(1, (this.boostBar - this.targetBoostBar + 0.08) * 6)
            : 0;
        this.turboRpm = hw.hasTurbo ? Math.round(this.turboSpool * 165000) : 0;
      } else {
        this.turboSpool = 0;
        this.boostBar = 0;
        this.wastegateOpen = 0;
        this.turboRpm = 0;
      }

      // Manifold absolute pressure
      const vacuumAtClosed = 0.28 + 0.34 * (1 - Math.min(1, this.rpm / 3000));
      const naManifold = vacuumAtClosed + (1.0 - vacuumAtClosed) * Math.pow(this.effectiveThrottle, 0.65);
      this.manifoldPressureBar = naManifold + this.boostBar;

      // Pre-compute soft rev limiter state BEFORE NOS check so NOS can never bypass the soft limiter (fixes #83 & #112)
      const dieselPopcorn = isDiesel && (ecu.revLimiterType === 'hard' || (ecu.diesel && ecu.diesel.popcornLimiter));
      const useSoftNaturalLimit = ecu.revLimiterType === 'soft' && !dieselPopcorn;
      let softLimiterScale = 1.0;
      if (useSoftNaturalLimit && !this.dynoSweep.active && this.rpm > redline - 50) {
        const span = p.isTwoStroke || hw.isCarbureted ? 260 : 180;
        const over = this.rpm - (redline - 50);
        softLimiterScale = Math.max(0.02, 1.0 - Math.min(1.0, over / span));
      }
      this._softLimiterActive = softLimiterScale < 0.98;

      // Nitrous Oxide (N2O) active check & IAT calculation
      const softLimNosCut = !this.dynoSweep.active && (softLimiterScale < 0.85 || this.rpm >= redline - 60);
      this.nosActive =
        this.ignitionOn &&
        this.fuelEnabled &&
        hw.nosPs > 0 &&
        this.effectiveThrottle > 0.72 &&
        !this.limiterCutActive &&
        !softLimNosCut &&
        this.rpm > 1400;
      const nosCooling = this.nosActive ? hw.nosChargeCool : 0;
      const targetIat = Math.max(6, 22 + this.boostBar * hw.iatPenaltyC - nosCooling);
      this.iatTempC += (targetIat - this.iatTempC) * Math.min(1, dt * 1.5);

      // Sample ECU 8x8 maps OR Mechanical Carburetor Physics (Jets, Needle, Venturi, Float, Choke, Accel Pump)
      const mapKpa = this.manifoldPressureBar * 100;
      let targetAfr = sampleTable2D(ecu.afrMap, ecu.loadRowsKpa, ecu.rpmCols, mapKpa, this.rpm);
      let ecuTiming = sampleTable2D(ecu.ignMap, ecu.loadRowsKpa, ecu.rpmCols, mapKpa, this.rpm);
      const auxVal = ecu.auxMap
        ? sampleTable2D(ecu.auxMap, ecu.loadRowsKpa, ecu.rpmCols, mapKpa, this.rpm)
        : 0;
      this.currentAuxVal = auxVal;

      let carbBogFactor = 1.0;
      if (hw.isCarbureted && ecu.carb && !isDiesel) {
        const c = ecu.carb;
        const thr = this.effectiveThrottle;
        // Zone weights: Idle/Pilot (0-25%), Needle/Mid (20-75%), Main Jet/WOT (65-100%)
        const wPilot = Math.max(0, 1 - thr / 0.28);
        const wMain = Math.max(0, Math.min(1, (thr - 0.55) / 0.35));
        const wNeedle = Math.max(0, 1 - wPilot - wMain);

        // Scale carb AFR proportionally with active fuel stoichiometry so E85 & Methanol work properly (fixes #102)
        const stoichScale = (hw.stoichAfr || 14.7) / 14.7;
        // Ideal pilotJet ~45 @ 1.5 turns; ideal mainJet scales around the preset's stock carb jet (fixes #20!)
        const { main: idealMainJet, pilot: basePilot } = this.getIdealJets();
        const pilotAfr = (14.2 - (c.pilotJet - basePilot) * 0.14 - (c.mixtureTurns - 1.5) * 1.15) * stoichScale;
        const needleAfr = (13.4 - (c.needleClip - 3) * 0.75 - (c.mainJet - idealMainJet) * 0.03) * stoichScale;
        const mainAfr = (12.6 - (c.mainJet - idealMainJet) * 0.085 - c.floatLevelMm * 0.55) * stoichScale;

        targetAfr = wPilot * pilotAfr + wNeedle * needleAfr + wMain * mainAfr;

        // Choke enrichment (-up to 3.8 AFR on gasoline, scaled with fuel stoich)
        targetAfr -= (c.chokePct / 100) * 3.8 * stoichScale;

        // Non-blow-through carb leaks/leans under boost
        if (this.boostBar > 0.2 && !hw.carbPressureProof) {
          targetAfr += this.boostBar * 3.2 * stoichScale;
        }

        // Accelerator pump squirt on throttle snap (4-stroke carbs only)
        if (!p.isTwoStroke && this.accelPumpPulse > 0.12) {
          const pumpFrac = c.accelPumpPct / 100;
          if (pumpFrac < 0.28) {
            // Lean bog/hesitation without sufficient accelerator pump
            targetAfr += (0.28 - pumpFrac) * 12.0 * stoichScale * this.accelPumpPulse;
            carbBogFactor = 0.62;
          } else {
            targetAfr -= (pumpFrac - 0.25) * 2.2 * stoichScale * this.accelPumpPulse;
          }
        }
        const minCarbAfr = Math.max(3.8, (hw.stoichAfr || 14.7) * 0.58);
        const maxCarbAfr = Math.max(12.0, (hw.stoichAfr || 14.7) * 1.5);
        targetAfr = Math.max(minCarbAfr, Math.min(maxCarbAfr, targetAfr));

        if (!p.isTwoStroke) {
          // Mechanical centrifuge distributor ignition curve (4-stroke carbureted only)
          const rpmFracM = Math.min(1, this.rpm / Math.max(2000, redline));
          ecuTiming = Math.round(c.mechAdvanceDeg + rpmFracM * 18 - Math.max(0, this.boostBar * 5.5));
        } else if (this.boostBar > 0) {
          // 2-strokes keep their 8x8 CDI ignition map (ecu.ignMap), applying boost retard if forced-induction
          ecuTiming -= Math.max(0, this.boostBar * 4.5);
        }
      }

      // Diesel Rolling Coal low-end / heavy overfueling drop in Target AFR
      if (isDiesel && ecu.diesel && ecu.diesel.rollingCoal && this.effectiveThrottle > 0.12) {
        const spoolLag = Math.max(0.15, 1.0 - this.turboSpool * 0.78);
        const lowEndBoost = Math.max(0, 1.0 - this.rpm / Math.max(1200, redline * 0.75));
        const overFuelDrop =
          (2.2 + 4.8 * ecu.diesel.smokeIntensity) * this.effectiveThrottle * (0.65 + 0.55 * spoolLag + ecu.diesel.lowEndFueling * lowEndBoost);
        targetAfr = Math.max(10.2, targetAfr - overFuelDrop);
      }

      // Launch Control & Rev Limiter cuts
      this.launchCutActive = false;
      if (this.fuelEnabled && !isDiesel && !hw.isCarbureted && launchActive && this.rpm >= ecu.launchControl.rpm) {
        this.launchCutActive = true;
        ecuTiming = ecu.launchControl.retardDeg;
        if (Math.random() < dt * 28) {
          this.backfirePulse = Math.min(1.0, this.backfirePulse + 0.78 * hw.crackleScale);
          this.exhaustFlame = Math.min(1.0, this.exhaustFlame + 0.85);
        }
      }

      if (useSoftNaturalLimit) {
        // Vergaser-/Zweitakt-/Weich-Begrenzer: kein harter Zündaussetzer & kein Knallen,
        // sondern natürliches weiches Ausdrehen / Abflachen der Leistung an der Nenndrehzahl!
        this.limiterCutActive = false;
      } else if (this.ignitionOn && this.fuelEnabled && this.rpm >= redline) {
        if (!this.limiterCutActive) {
          this.limiterCutActive = true;
          if (isDiesel) {
            if (dieselPopcorn) {
              // Dedicated dry staccato TDI Popcorn pulse runs in audio-dsp.js (no gasoline backfire boom!)
              this.backfirePulse = 0;
            }
          } else if (ecu.revLimiterType !== 'fuel') {
            this.backfirePulse = Math.min(1.0, this.backfirePulse + 0.85 * hw.crackleScale);
            this.exhaustFlame = Math.min(1.0, this.exhaustFlame + 0.75);
          }
        }
      } else if (this.rpm < redline - (ecu.revLimiterType === 'hard' ? 140 : 45) || !this.fuelEnabled) {
        this.limiterCutActive = false;
      }
      if (this.limiterCutActive) {
        this.nosActive = false;
      }

      // Overrun & Anti-Lag Ignition Retard + Pops & Flames
      if (this.fuelEnabled && !isDiesel && alsActive && requestedThrottle < 0.15) {
        ecuTiming = ecu.antilag.retardDeg;
        const alsChance = dt * (ecu.antilag.mode === 'rally' ? 22 : 11);
        if (Math.random() < alsChance) {
          this.backfirePulse = Math.min(1.0, this.backfirePulse + 0.65 * hw.crackleScale);
          this.exhaustFlame = Math.min(1.0, this.exhaustFlame + 0.9);
        }
      } else if (
        this.fuelEnabled &&
        !isDiesel &&
        this.ignitionOn &&
        ecu.overrun.enabled &&
        requestedThrottle < 0.06 &&
        this.rpm > ecu.overrun.minRpm
      ) {
        ecuTiming = ecu.overrun.timingDeg;
        const rotaryPortBonus = family === 'rotary' && ecu.rotary && ecu.rotary.portStyle !== 'stock' ? 1.35 : 1.0;
        const intensity = ecu.overrun.crackleIntensity * hw.crackleScale * rotaryPortBonus;
        const popChance = dt * 9.5 * intensity * ((this.rpm - p.idleRpm) / Math.max(1500, redline));
        if (Math.random() < popChance) {
          this.backfirePulse = Math.min(1.0, this.backfirePulse + 0.35 + Math.random() * 0.6 * hw.crackleScale);
          if (hw.crackleScale >= 1.15 || family === 'rotary') {
            this.exhaustFlame = Math.min(1.0, this.exhaustFlame + 0.65);
          }
        }
      }

      // Diesel / 2T / Rotary / Petrol Exhaust Smoke & Soot Calculation
      let targetSmoke = 0;
      if (!this.ignitionOn || !this.fuelEnabled || this.rpm < 120) {
        this.smokeTint = 'none';
        targetSmoke = 0;
      } else if (isDiesel) {
        this.smokeTint = 'coal';
        const richnessSoot = Math.max(0, (17.2 - targetAfr) / 5.8);
        const railFactor = Math.max(0.75, Math.min(1.35, 1650 / Math.max(450, auxVal || 1650)));
        const spoolHaze = this.effectiveThrottle > 0.25 ? Math.max(0, 0.85 - this.turboSpool) * 0.35 : 0;
        const coalSwitch =
          ecu.diesel && ecu.diesel.rollingCoal
            ? ecu.diesel.smokeIntensity * (0.22 + 0.85 * this.effectiveThrottle) * (0.9 + spoolHaze)
            : 0;
        const pumpSmoke = (hw.dieselSmokeBonus || 0) * Math.max(0, (this.effectiveThrottle - 0.15) / 0.85);
        const popcornBurst = this.limiterCutActive && dieselPopcorn ? 0.95 : 0;
        targetSmoke = Math.min(1.0, (richnessSoot * 0.82 * railFactor) + coalSwitch + pumpSmoke + popcornBurst);
      } else if (family === 'twostroke') {
        this.smokeTint = 'blue';
        const stoichRefSmoke = Math.max(3.5, hw.stoichAfr || 14.7);
        const targetLam = targetAfr / stoichRefSmoke;
        const oilMix = ecu.twostroke ? ecu.twostroke.oilSmokeIntensity : 0.36;
        const richAdd = Math.max(0, (0.91 - targetLam) * 2.06);
        targetSmoke = Math.min(1.0, oilMix * (0.28 + 0.72 * this.effectiveThrottle) + richAdd);
      } else if (family === 'rotary') {
        this.smokeTint = 'blue';
        targetSmoke = Math.min(0.65, (Math.max(10, auxVal) / 100) * 0.32 * (0.25 + 0.75 * this.effectiveThrottle));
      } else {
        this.smokeTint = 'steam';
        const stoichRefSmoke = Math.max(3.5, hw.stoichAfr || 14.7);
        const targetLam = targetAfr / stoichRefSmoke;
        const overrich = Math.max(0, (0.82 - targetLam) * 2.65);
        targetSmoke = Math.min(0.45, 0.08 + overrich * 0.45);
      }
      this.smokeLevel += (targetSmoke - this.smokeLevel) * Math.min(1, dt * 8.5);

      this.currentTimingDeg = ecuTiming;
      this.backfirePulse = Math.max(0, this.backfirePulse - dt * 5.2);
      this.exhaustFlame = Math.max(0, this.exhaustFlame - dt * 4.5);

      // Fuel System & Injector Duty Cycle calculation (uses cyclesPerRev for 2T/Wankel — fixes #5 & #6!)
      const ve = this.computeVolumetricEfficiency(this.rpm);
      const dispL = Number(this.getDisplacementLiters());
      const fuelCyclesPerRev = p.type === 'rotary' || p.isTwoStroke ? 1.0 : 0.5;
      const airMassGps = (dispL * 1.184 * (this.rpm / 60) * fuelCyclesPerRev * this.manifoldPressureBar * ve * (295 / (273 + this.iatTempC)));
      const fuelGps = airMassGps / Math.max(3.5, targetAfr);
      // No double e85FlowFactor — targetAfr already reflects stoichAfr (fixes #6)
      const totalReqCcMin = (fuelGps * 60) / (isDiesel ? 0.835 : 0.745);
      const dieselRailScale = isDiesel ? Math.max(1.15, (auxVal || 1800) / 1100) : 1.0;
      const pressureScale = Math.sqrt((hw.fuelRegPressure + (hw.fuelRegRising ? this.boostBar : 0)) / 3.0) * dieselRailScale;
      const effInjectorCc = hw.injectorCc * pressureScale;
      const hasFuelPumpSlot = EngineSim.isSlotCompatible
        ? EngineSim.isSlotCompatible('fuelPump', p, this.parts)
        : true;
      const pumpMaxCcMin = hasFuelPumpSlot
        ? ((hw.fuelPumpLph * 1000) / 60) * dieselRailScale
        : Infinity;
      const fuelHealthCap = this.damageEnabled ? Math.max(0.32, this.health.fuelSystem / 100) : 1.0;
      const maxTotalFuelCcMin = (hw.isCarbureted ? pumpMaxCcMin : Math.min(effInjectorCc * p.cylinders, pumpMaxCcMin)) * fuelHealthCap;

      this.injectorDutyPct = !hw.isCarbureted && this.ignitionOn && this.fuelEnabled && this.rpm > 200 ? Math.min(130, (totalReqCcMin / Math.max(1, effInjectorCc * p.cylinders)) * 100) : 0;
      this.fuelStarved = this.ignitionOn && this.fuelEnabled && totalReqCcMin > maxTotalFuelCcMin * 1.02;

      // Actual AFR (goes lean if injectors/pump run out of headroom OR fuel supply is cut off!)
      let actualAfr = targetAfr;
      if (!this.fuelEnabled) {
        actualAfr = 25.0;
      } else if (this.fuelStarved) {
        actualAfr = targetAfr * (totalReqCcMin / Math.max(1, maxTotalFuelCcMin));
      } else if (this.limiterCutActive && ecu.revLimiterType === 'fuel') {
        actualAfr = 22.0;
      }
      this.afr += (actualAfr - this.afr) * Math.min(1, dt * 10);

      // Knock calculation (skipped for Diesels — fixes #3; RPM & CR aware — fixes #2 & #8!)
      if (isDiesel) {
        this.knockLevel = 0;
      } else {
        const stoichRef = hw.stoichAfr || 14.7;
        const lambda = actualAfr / stoichRef;
        const refCrKnock = p.isCustom
          ? (hw.hasTurbo || hw.hasSuper ? 9.5 : 10.5)
          : (p.compressionRatio || 10.0);
        const rpmHeadroom = Math.min(1.0, this.rpm / Math.max(1500, p.redlineRpm || redline)) * 9.5;
        const crPenalty = (hw.compressionRatio - refCrKnock) * 1.15;
        const maxSafeAdvance =
          28 +
          rpmHeadroom +
          hw.knockResistance +
          (this.nosActive ? hw.nosKnockRes || 0 : 0) -
          crPenalty -
          this.boostBar * 7.8 -
          Math.max(0, this.iatTempC - 38) * 0.16 -
          Math.max(0, lambda - 0.96) * 24.0;
        const knockExcess = ecuTiming - maxSafeAdvance;
        if (this.ignitionOn && this.fuelEnabled && !this.engineSeized && this.rpm > 140 && !this.launchCutActive && !this.shiftCutActive && this.effectiveThrottle > 0.45 && knockExcess > 0 && !this.limiterCutActive) {
          this.knockLevel = Math.min(1.0, knockExcess / 8.0);
          if (Math.random() < dt * 14 * this.knockLevel) {
            this.knockCount++;
          }
        } else {
          this.knockLevel = Math.max(0, this.knockLevel - dt * 4);
        }
      }

      // Spark blowout misfire if boost exceeds ignition coil limit (separated from valvetrain misfire!)
      const canMisfire = this.ignitionOn && this.fuelEnabled && !this.engineSeized && this.rpm > 140;
      const ignDegradeProb = this.damageEnabled && !isDiesel && this.health.ignition < 75 ? (75 - this.health.ignition) * 0.006 : 0;
      const vtDegradeProb = this.damageEnabled && this.health.valvetrain < 60 ? (60 - this.health.valvetrain) * 0.007 : 0;
      const ignBlowout =
        canMisfire &&
        !isDiesel &&
        (this.boostBar > hw.misfireBoostLimit
          ? Math.random() < 0.25
          : ignDegradeProb > 0 && Math.random() < ignDegradeProb);
      const vtMisfire = canMisfire && vtDegradeProb > 0 && Math.random() < vtDegradeProb;
      const sparkBlowout = ignBlowout || vtMisfire;
      this.sparkBlowoutActive = sparkBlowout;
      if (sparkBlowout) this._sparkBlowoutInStep = true;

      // Combustion Torque (with RPM-scaled MBT spark timing & Stage ECU calibration)
      const rpmNorm = Math.min(1.0, this.rpm / Math.max(1500, redline));
      const optTiming = isDiesel ? (10 + rpmNorm * 8) : (20 + rpmNorm * 10);
      const timingEff = Math.max(0.35, 1.0 - Math.pow((ecuTiming - optTiming) / 28, 2) * 0.42);
      const railBonus = isDiesel && auxVal > 0 ? Math.max(0.92, Math.min(1.09, 0.94 + (auxVal / 2100) * 0.11)) : 1.0;
      const dieselCoalTorque = isDiesel && ecu.diesel && ecu.diesel.rollingCoal ? 1.0 + ecu.diesel.smokeIntensity * 0.05 : 1.0;
      // Continuous Lambda-based AFR efficiency curve peaking at Lambda = 0.86 (fixes #6 & #7!)
      const stoichRef = hw.stoichAfr || (isDiesel ? 14.5 : 14.7);
      const lambdaActual = actualAfr / Math.max(3.5, stoichRef);
      const lambdaPower = Math.max(0.55, 1.03 - Math.pow((lambdaActual - 0.86) / 0.34, 2) * 0.42);
      const afrPowerBonus = isDiesel
        ? (this.fuelStarved ? 0.72 : 1.0) * Math.min(1.18, railBonus) * Math.min(1.10, dieselCoalTorque)
        : lambdaPower;

      // Compression ratio thermal efficiency relative to fixed reference CR (fixes #8 for Motorenbauer too!)
      const refCr = p.isCustom
        ? (isDiesel ? 16.5 : hw.hasTurbo || hw.hasSuper ? 9.5 : 10.5)
        : Math.max(4.5, p.compressionRatio || 10.0);
      const curCr = Math.max(4.5, hw.compressionRatio || refCr);
      const etaStock = 1.0 - Math.pow(refCr, -0.3);
      const etaCur = 1.0 - Math.pow(curCr, -0.3);
      const crPowerMult = this._calibratingBase
        ? 1.0
        : Math.max(0.75, Math.min(1.22, etaCur / Math.max(0.1, etaStock)));

      // Physical density-based boost scaling normalized to the engine's REAL stock boost pressure.
      // At stock boost (boostBar === p.maxBoostBar), ratio is strictly 1.00 (no phantom power bonus!).
      const stockAbsBar = 1.0 + Math.max(0, p.maxBoostBar || 0);
      const curAbsBar = 1.0 + Math.max(0, this.boostBar || 0);
      const rawDensityRatio = curAbsBar / stockAbsBar;
      // Diminishing returns above stock boost account for compressor heating & exhaust backpressure
      const boostScale =
        rawDensityRatio > 1.0
          ? Math.pow(rawDensityRatio, 0.78)
          : Math.max(0.55, Math.pow(rawDensityRatio, 0.92));

      // Cap stacked calibration gain at 1.48 so Stage 4 (1.38) & Stage 4+/Pulling (1.46) beat Stage 3 (1.26) (fixes #32!)
      const stageGain = Math.min(1.48, ecu.calibrationGain || 1.0);
      const fuelEnergy = Math.min(1.18, hw.fuelEnergyScale || 1.0);
      const turboHealthMult =
        this.damageEnabled && (hw.hasTurbo || hw.hasSuper)
          ? this.health.turbo < 15
            ? 0.62
            : 0.72 + 0.28 * (this.health.turbo / 100)
          : 1.0;
      const blockHealthMult = this.damageEnabled ? Math.max(0.28, this.health.block / 100) : 1.0;

      // Exact textbook BMEP / FMEP calculation:
      //   BMEP [bar] = (4 * pi * T [Nm]) / (Vd [L] * 100)   (2-stroke & rotary use 2 * pi)
      //   P [kW]     = (T [Nm] * 2 * pi * RPM) / 60000
      //   P [PS]     = P [kW] * 1.35962 = (T * RPM) / 7023.5
      const bmepDispL = Math.max(0.05, EngineSim.getPresetDisplacementLiters(p));
      const cyclesPerRev = p.type === 'rotary' || p.isTwoStroke ? 1.0 : 0.5;
      const barToNmFactor = (cyclesPerRev * bmepDispL * 100) / (2 * Math.PI);
      const nmToBarFactor = 1 / barToNmFactor;

      // Baseline FMEP (bar) increases realistically with RPM (Chen-Flynn style rubbing friction)
      // Two-stroke engines have no camshaft/valvetrain/oil pump so rubbing friction is much lower!
      const stockRpmNorm = Math.min(1.25, this.rpm / Math.max(1000, p.redlineRpm || redline));
      const fmepScale = p.isTwoStroke ? 0.55 : 1.0;
      const baseFmepBar = ((isDiesel ? 1.15 : 0.85) + stockRpmNorm * 0.95 + stockRpmNorm * stockRpmNorm * 0.45) * fmepScale;
      const frictionBar = baseFmepBar * (1 - (hw.oilFrictionBonus || 0));

      // Stock indicated mean effective pressure (IMEP) calibrated directly from the preset's real peakTorqueNm
      const refFmepAtPeak = ((isDiesel ? 1.15 : 0.85) + (p.torquePeakRpm / Math.max(1000, p.redlineRpm)) * 0.95) * fmepScale;
      const stockImepBar = p.peakTorqueNm * nmToBarFactor + refFmepAtPeak;

      let meanCombustionTorque = 0;
      let combustionTorque = 0;

      const seizedNow = this.damageEnabled && (this.engineSeized || this.health.block <= 0);
      const cutByLimiter = seizedNow || !this.fuelEnabled || this.limiterCutActive || this.launchCutActive || this.shiftCutActive || sparkBlowout;
      if (this.ignitionOn && !cutByLimiter && this.rpm > 120) {
        const loadFactor = Math.pow(this.effectiveThrottle, 0.72);
        const veClamped = Math.min(1.48, ve) * (this._stockTorqueScale || 1.0);
        let imepBar =
          stockImepBar *
          veClamped *
          loadFactor *
          boostScale *
          timingEff *
          afrPowerBonus *
          crPowerMult *
          fuelEnergy *
          stageGain *
          blockHealthMult *
          turboHealthMult *
          carbBogFactor;

        // Soft asymptotic BMEP saturation so tuning parts always add real gains & curves keep shape (fixes #9)
        const maxBmepBar = isDiesel
          ? 40.0
          : hw.hasTurbo || hw.hasSuper
          ? (p.id === 'w16-80-quad' ? 44.0 : 38.0)
          : p.redlineRpm > 12000
          ? 18.0
          : 17.5;
        const softStart = maxBmepBar * 0.85;
        const bmepRaw = imepBar - frictionBar;
        if (bmepRaw > softStart) {
          const excess = bmepRaw - softStart;
          const headroom = maxBmepBar - softStart;
          const bmepSoft = softStart + headroom * Math.tanh(excess / Math.max(0.5, headroom));
          imepBar = bmepSoft + frictionBar;
        }

        const autoShiftTorqueScale =
          this.shiftState.active && this.shiftState.isUpshift && trans.kind === 'auto' ? 0.1 : 1.0;
        meanCombustionTorque = imepBar * softLimiterScale * autoShiftTorqueScale * barToNmFactor;

        if (this.nosActive) {
          const nosRamp = (this.effectiveThrottle - 0.72) / 0.28;
          // Smoothly taper NOS approaching a soft rev limiter so low-inertia engines cannot overshoot redline (fixes #83)
          const nosSoftTaper =
            useSoftNaturalLimit && !this.dynoSweep.active
              ? Math.max(0, Math.min(1, (redline - 60 - this.rpm) / 200))
              : 1.0;
          // Exact SI torque from nitrous PS rating, scaled by softLimiterScale as defense-in-depth (fixes #83)
          const nosTorque =
            ((hw.nosPs * 7023.5) / Math.max(2400, this.rpm)) *
            nosRamp *
            softLimiterScale *
            nosSoftTaper *
            autoShiftTorqueScale;
          meanCombustionTorque += nosTorque;
          if (hw.nosPs >= 175 && nosSoftTaper > 0.2) {
            this.exhaustFlame = Math.max(this.exhaustFlame, 0.35 * nosRamp * nosSoftTaper);
          }
        }

        // Crankshaft firing-stroke ripple is applied ONLY to rotational dynamics/shake,
        // NOT to the reported Dyno brake shaft torque!
        const cylCount = p.cylinders;
        const pulsePhase = (this.crankAngleDeg * cylCount) / cycleDeg;
        const ripple = 1.0 + (0.14 / Math.max(1, Math.sqrt(cylCount))) * Math.sin(pulsePhase * Math.PI * 2);
        combustionTorque = meanCombustionTorque * ripple;
      }

      // Physical FMEP friction torque (seizes hard if block collapsed)
      let frictionTorque = frictionBar * barToNmFactor;
      if (this.damageEnabled && this.engineSeized) {
        frictionTorque = Math.max(frictionTorque * 8, p.peakTorqueNm * 2.2);
      }
      const engineBraking = (1 - this.effectiveThrottle) * (p.peakTorqueNm * 0.13) * (this.rpm / redline);

      // Starter motor (locks up if engine is seized)
      let starterTorque = 0;
      if (this.starterActive && !seizedNow && this.rpm < Math.max(520, p.idleRpm * 0.82)) {
        const crankPulse = 0.78 + 0.22 * Math.sin((this.crankAngleDeg * p.cylinders * Math.PI) / 180);
        starterTorque = Math.max(45, p.peakTorqueNm * 0.28) * crankPulse * (1 - this.rpm / Math.max(620, p.idleRpm));
      }

      // Realistic vehicle class mass, wheel radius, drag, tire grip, aero downforce & drivetrain layout
      let wheelRadius = 0.32;
      let vehicleMass = 1420;
      let aeroCdA = 0.42;
      let rollingResN = 150;
      let tireMu = 1.02;
      let downforceK = 0.14;
      let drivetrain = 'rwd';
      if (p.id === 'trabant-601') {
        // Trabant 601 compact car (615 kg, 145/80 R13 wheels, FWD) (fixes #100)
        wheelRadius = 0.285;
        vehicleMass = 615;
        aeroCdA = 0.68;
        rollingResN = 105;
        tireMu = 0.96;
        downforceK = 0.04;
        drivetrain = 'fwd';
      } else if (bmepDispL <= 0.08) {
        // 50cc Moped + upright Rider (realistic Cd*A ~0.34 caps top speed around ~90 km/h)
        wheelRadius = 0.24;
        vehicleMass = 145;
        aeroCdA = 0.34;
        rollingResN = 32;
        tireMu = 0.96;
        downforceK = 0.02;
        drivetrain = 'rwd';
      } else if (bmepDispL <= 0.32) {
        // 125cc-250cc Kart / MX / 2T + Rider
        wheelRadius = 0.27;
        vehicleMass = 185;
        aeroCdA = 0.19;
        rollingResN = 36;
        tireMu = 1.05;
        downforceK = 0.04;
        drivetrain = 'rwd';
      } else if (bmepDispL <= 0.85 && (p.isTwoStroke || p.cylinders <= 3)) {
        // 450cc-750cc Motorcycle / 2T GP + Rider
        wheelRadius = 0.30;
        vehicleMass = 240;
        aeroCdA = 0.22;
        rollingResN = 46;
        tireMu = 1.12;
        downforceK = 0.05;
        drivetrain = 'rwd';
      } else if (bmepDispL <= 1.25 && (p.redlineRpm >= 10000 || (p.isTwoStroke && p.redlineRpm >= 9000))) {
        // 1.0L Superbike / L-Twin + Rider
        wheelRadius = 0.31;
        vehicleMass = 275;
        aeroCdA = 0.23;
        rollingResN = 52;
        tireMu = 1.18;
        downforceK = 0.08;
        drivetrain = 'rwd';
      } else if (bmepDispL >= 9.0 && isDiesel) {
        // Heavy-duty Truck bobtail (dual rear drive tires)
        wheelRadius = 0.50;
        vehicleMass = 4200;
        aeroCdA = 1.45;
        rollingResN = 420;
        tireMu = 0.90;
        downforceK = 0;
        drivetrain = 'rwd';
      } else if (p.id === 'v8-diesel-hd' || p.id === 'cummins-59-6bt') {
        // Heavy-Duty 4x4 Pickup
        wheelRadius = 0.42;
        vehicleMass = 2650;
        aeroCdA = 1.05;
        rollingResN = 260;
        tireMu = 1.02;
        downforceK = 0.08;
        drivetrain = 'awd';
      } else if (p.id === 'v10-30-f1' || p.id === 'v12-35-f1') {
        // Formula 1 Race Car (slicks + high aero downforce)
        wheelRadius = 0.33;
        vehicleMass = 760;
        aeroCdA = 0.88;
        rollingResN = 135;
        tireMu = 1.62;
        downforceK = 1.75;
        drivetrain = 'rwd';
      } else if (p.id === 'w16-80-quad') {
        // Hypercar AWD
        wheelRadius = 0.35;
        vehicleMass = 1880;
        aeroCdA = 0.62;
        rollingResN = 195;
        tireMu = 1.32;
        downforceK = 0.58;
        drivetrain = 'awd';
      } else if (p.id === 'wankel-26b') {
        // Le Mans Group-C Prototype
        wheelRadius = 0.33;
        vehicleMass = 1020;
        aeroCdA = 0.65;
        rollingResN = 135;
        tireMu = 1.48;
        downforceK = 1.15;
        drivetrain = 'rwd';
      } else if (p.id === 'w12-60-tt') {
        // Grand Tourer AWD
        wheelRadius = 0.34;
        vehicleMass = 1780;
        aeroCdA = 0.56;
        rollingResN = 180;
        tireMu = 1.28;
        downforceK = 0.42;
        drivetrain = 'awd';
      } else if (
        p.id === 'v8-flatplane' ||
        p.id === 'v10-supercar' ||
        p.id === 'v12-exotic' ||
        p.id === 'ferrari-f140-63-v12' ||
        p.id === 'porsche-991-gt3-40' ||
        p.id === 'boxer-6' ||
        p.id === 'boxer-6-turbo'
      ) {
        // Supercar / GT3 (semi-slicks + active aero downforce)
        wheelRadius = 0.33;
        vehicleMass = 1460;
        aeroCdA = 0.52;
        rollingResN = 155;
        tireMu = 1.30;
        downforceK = 0.48;
        drivetrain = p.id === 'boxer-6-turbo' || p.id === 'v10-supercar' ? 'awd' : 'rwd';
      } else if (
        p.id === 'v8-crossplane' ||
        p.id === 'v8-62-supercharged' ||
        p.id === 'v10-84-viper' ||
        p.id === 'v8-40-biturbo' ||
        p.id === 'mercedes-m156-62' ||
        p.id === 'v6-tdi' ||
        p.id === 'r6-30-triturbo-diesel'
      ) {
        // Muscle Car / High-Torque V8/V10 / Performance Diesel Sedan
        wheelRadius = 0.34;
        vehicleMass = 1660;
        aeroCdA = 0.56;
        rollingResN = 170;
        tireMu = 1.22;
        downforceK = 0.26;
        drivetrain = p.id === 'v6-tdi' || p.id === 'r6-30-triturbo-diesel' || p.id === 'v8-40-biturbo' ? 'awd' : 'rwd';
      } else if (
        p.id === 'i4-20-wrc' ||
        p.id === 'i5-turbo' ||
        p.id === 'audi-25-tfsi-daza' ||
        p.id === 'subaru-ej257' ||
        p.id === 'mitsubishi-4g63t' ||
        p.id === 'nissan-rb26dett' ||
        p.id === 'boxer-4'
      ) {
        // AWD Rally / Turbo Sports
        wheelRadius = 0.32;
        vehicleMass = 1440;
        aeroCdA = 0.48;
        rollingResN = 150;
        tireMu = 1.22;
        downforceK = 0.28;
        drivetrain = 'awd';
      } else if (
        p.id === 'i6-classic' ||
        p.id === 'v6-tt' ||
        p.id === 'toyota-2jz-gte' ||
        p.id === 'bmw-b58b30' ||
        p.id === 'bmw-s65b40' ||
        p.id === 'bmw-s54b32' ||
        p.id === 'i6-32-na-itb' ||
        p.id === 'wankel-20b-3rotor' ||
        p.id === 'wankel-13b' ||
        p.id === 'honda-f20c'
      ) {
        // RWD Sport Coupé
        wheelRadius = 0.32;
        vehicleMass = 1460;
        aeroCdA = 0.44;
        rollingResN = 150;
        tireMu = 1.18;
        downforceK = 0.22;
        drivetrain = 'rwd';
      } else if (
        p.id === 'i3-10-turbo' ||
        p.id === 'i4-16-vtec' ||
        p.id === 'honda-k20a2' ||
        p.id === 'vw-vr6-28-aaa' ||
        p.id === 'vw-20-tfsi-ea888' ||
        p.id === 'i4-diesel' ||
        p.id === 'tdi-19-pd' ||
        p.id === 'vw-19-tdi-alh' ||
        p.id === 'vw-20-tdi-ea288' ||
        p.id === 'v6-32-busso'
      ) {
        // FWD Hot Hatch / Sport Compact
        wheelRadius = 0.31;
        vehicleMass = 1350;
        aeroCdA = 0.44;
        rollingResN = 140;
        tireMu = 1.12;
        downforceK = 0.14;
        drivetrain = 'fwd';
      } else if (p.type === 'radial') {
        wheelRadius = 0.36;
        vehicleMass = 1850;
        aeroCdA = 0.68;
        rollingResN = 190;
        tireMu = 1.25;
        downforceK = 0.25;
        drivetrain = 'awd';
      } else if (p.id !== 'i4-sport') {
        // Custom builder engines scale tire grip & aero smoothly with engine torque
        tireMu = Math.max(1.02, Math.min(1.40, 1.02 + Math.max(0, p.peakTorqueNm - 280) / 1400));
        downforceK = Math.min(0.85, 0.16 + Math.max(0, p.peakTorqueNm - 300) / 2000);
        drivetrain = p.peakTorqueNm >= 700 ? 'awd' : 'rwd';
        if (p.isCustom && p.isTwoStroke) {
          const tqFrac = Math.max(0, Math.min(1, (p.peakTorqueNm - 40) / 380));
          vehicleMass = Math.round(320 + tqFrac * 1060);
          aeroCdA = 0.28 + tqFrac * 0.16;
          rollingResN = Math.round(58 + tqFrac * 90);
          wheelRadius = 0.30 + tqFrac * 0.02;
        }
      }
      if (this.driveMode && this.vehicleOverride) {
        const ov = this.vehicleOverride;
        if (ov.massKg > 0) vehicleMass = ov.massKg;
        if (ov.wheelRadius > 0) wheelRadius = ov.wheelRadius;
        if (ov.aeroCdA > 0) aeroCdA = ov.aeroCdA;
        if (ov.rollingResN > 0) rollingResN = ov.rollingResN;
        if (ov.tireMu > 0) tireMu = Math.max(ov.tireMu, Math.min(1.38, tireMu));
        if (ov.downforceK !== undefined) downforceK = ov.downforceK;
      } else if (this.driveMode && this.vehicleMassOverrideKg > 0) {
        vehicleMass = this.vehicleMassOverrideKg;
      }
      if (hw.hardwareMaxBoostBar > (p.maxBoostBar || 0) + 0.35 || hw.nosPs > 0) {
        const boostAdd = Math.max(0, (hw.hardwareMaxBoostBar || 0) - (p.maxBoostBar || 0));
        tireMu = Math.min(1.55, tireMu + Math.min(0.22, boostAdd * 0.08 + (hw.nosPs > 0 ? 0.08 : 0)));
      }
      // Realistic flywheel inertia scaling for small-displacement & 2-stroke engines
      // (a 50cc/125cc 2-stroke crank weighs a fraction of a car flywheel!)
      let engineInertia = p.flywheelInertia * hw.flywheelScale;
      if (p.isTwoStroke || bmepDispL < 0.75) {
        const physicalInertia = Math.max(0.0032, Math.min(engineInertia, bmepDispL * (p.isTwoStroke ? 0.048 : 0.085) * hw.flywheelScale));
        engineInertia = physicalInertia;
      }
      let loadTorque = 0;
      let clutchTorque = 0;

      if (this.dynoSweep.active && this.dynoSweep.phase === 'spooling') {
        if (this.rpm > this.dynoSweep.targetRpm + 350) {
          loadTorque = Math.max(0, p.peakTorqueNm * 0.45);
        } else if (this.rpm >= this.dynoSweep.targetRpm - 250) {
          const holdErr = (this.rpm - this.dynoSweep.targetRpm) * 0.025;
          const freeTorque = Math.max(0, combustionTorque - frictionTorque);
          loadTorque = Math.max(0, freeTorque * (1.0 + Math.max(-0.5, Math.min(0.8, holdErr))));
        }
      } else if (this.dynoSweep.active && this.dynoSweep.phase === 'sweeping') {
        // Couple sweep speed to engine RPM band (~7-9 s per pull) so diesels & big turbos spool fully (fixes #10)
        const sweepSpan = Math.max(1800, redline - this.dynoSweep.targetRpm);
        const sweepRpmPerSec = Math.max(420, Math.min(1350, sweepSpan / 7.5));
        const targetAccelOmega = (sweepRpmPerSec * Math.PI) / 30;
        const freeTorque = combustionTorque - frictionTorque;
        loadTorque = Math.max(0, freeTorque - engineInertia * targetAccelOmega);
      } else if (this.tuning.dynoBrakeLoad > 0.01) {
        loadTorque = this.tuning.dynoBrakeLoad * p.peakTorqueNm * 1.35 * Math.min(1, this.rpm / 1500);
      }

      // Radial aircraft engines drive a propeller (cubic/quadratic aerodynamic load), NOT a car (fixes #22!)
      // In der 3D-Testfahrt treibt auch der Sternmotor die Räder an
      const isPropeller = p.type === 'radial' && !this.driveMode;
      const effTireMu = isPropeller ? 0 : tireMu;
      const downforceN = isPropeller ? 0 : downforceK * this.vehicleSpeedMs * this.vehicleSpeedMs;
      const maxTractionN = (vehicleMass * 9.81 + downforceN) * effTireMu;
      const surfaceGrip = this.driveMode ? Math.max(0.45, Math.min(1.0, this.driveGripScale || 1.0)) : 1.0;
      const effMaxTractionN = maxTractionN * surfaceGrip;
      const brakeDecel = 0.92 * Math.max(0.85, effTireMu || 1.0) * 9.81 * surfaceGrip;
      const brakeForceN = this.brakePedal * vehicleMass * brakeDecel + this.extraDragN;
      this.vehicle = { massKg: vehicleMass, wheelRadius, aeroCdA, tireMu: effTireMu };
      this.vehicleDrivetrain = drivetrain;
      this.maxTractionN = maxTractionN;

      // Launch Control only disengages clutch in 1st gear below ~10 km/h (EFI gasoline/rotary only) (fixes #27)
      const launchDisengage =
        !isDiesel &&
        !hw.isCarbureted &&
        ecu.launchControl.enabled &&
        ecu.launchControl.activeHold &&
        this.gear <= 1 &&
        this.vehicleSpeedKmh < 10;
      const drivingConnected =
        !isPropeller &&
        this.gear > 0 &&
        !this.dynoSweep.active &&
        !this.shiftState.active &&
        this.clutchPedal < 0.7 &&
        !launchDisengage;

      if (isPropeller && !this.dynoSweep.active) {
        const refOmega = (p.redlineRpm * Math.PI) / 30;
        const propK = (p.peakTorqueNm * 0.92) / Math.max(1, refOmega * refOmega);
        loadTorque = Math.max(loadTorque, propK * this.omega * this.omega);
        this.vehicleSpeedMs = 0;
        this.vehicleSpeedKmh = 0;
      }

      if (drivingConnected) {
        // Compute gear ratio (CVT varies continuously)
        let gearRatio = trans.ratios[this.gear] || 1.0;
        if (trans.kind === 'cvt') {
          const targetCvtRpm = p.idleRpm + (redline * 0.85 - p.idleRpm) * Math.pow(this.effectiveThrottle, 0.75);
          const wheelOmega = Math.max(1.0, this.vehicleSpeedMs / wheelRadius);
          const idealRatio = (targetCvtRpm * Math.PI / 30) / (wheelOmega * hw.finalDriveRatio);
          const clampedIdeal = Math.max(0.55, Math.min(2.85, idealRatio));
          this.cvtRatio += (clampedIdeal - this.cvtRatio) * Math.min(1, dt * 3.5);
          gearRatio = this.cvtRatio;
        }
        const totalRatio = gearRatio * hw.finalDriveRatio * this._getDriveMultiplier(bmepDispL, vehicleMass, wheelRadius);
        const wheelOmega = this.vehicleSpeedMs / wheelRadius;
        const reflectedInertia = (vehicleMass * wheelRadius * wheelRadius) / (totalRatio * totalRatio);
        const reducedInertia = (engineInertia * reflectedInertia) / (engineInertia + reflectedInertia);
        const steadyShaftTorque = Math.max(0, meanCombustionTorque - frictionTorque);

        const stallRpm = trans.converterStallRpm > 0 ? trans.converterStallRpm + hw.clutchStallBonus : 0;
        const clutchHealthMult =
          this.damageEnabled && this.health.clutch < 60
            ? 0.18 + 0.82 * (Math.max(0, this.health.clutch) / 60)
            : 1.0;
        const targetOmegaEq = wheelOmega * totalRatio;
        let tcTorqueMult = 1.0;
        let rawWheelForce = 0;
        if (stallRpm > 0 && this.vehicleSpeedMs < 14 && this.rpm < stallRpm * 1.12) {
          // Fluid torque converter slip & torque multiplication at launch
          const slipRatio = Math.max(0, 1 - (wheelOmega * totalRatio) / Math.max(1, this.omega));
          const stallProgress = Math.max(0.06, Math.pow(Math.min(1.2, this.rpm / stallRpm), 2.1));
          const mult = 1.0 + 0.72 * slipRatio;
          tcTorqueMult = mult;
          const kConv = 0.14 * stallProgress * (reducedInertia / Math.max(0.0005, dt));
          const maxConvTorque = Math.max(320, p.peakTorqueNm * 1.25) * clutchHealthMult;
          clutchTorque = Math.max(-250, Math.min(maxConvTorque, (this.omega - targetOmegaEq) * kConv));
          rawWheelForce = (clutchTorque * mult * totalRatio) / wheelRadius;
        } else {
          // Direct friction clutch coupling with low-RPM anti-stall launch feathering
          const deltaOmega = this.omega - targetOmegaEq;
          let effClutch = this.clutchEngagement;
          if (deltaOmega > 0 && this.rpm < p.idleRpm * 1.25) {
            const stallMargin = (this.rpm - p.idleRpm * 0.75) / Math.max(200, p.idleRpm * 0.5);
            effClutch = Math.min(effClutch, Math.max(0.02, Math.min(1.0, stallMargin)));
          }
          const baseClutchMargin = bmepDispL <= 0.35 ? 25 : Math.min(140, Math.max(20, p.peakTorqueNm * 0.45));
          const maxTorqueCap =
            (baseClutchMargin + p.peakTorqueNm * (bmepDispL <= 0.35 ? 1.65 : 1.25)) *
            hw.clutchBiteSpeed *
            effClutch *
            clutchHealthMult;
          const kClutch = 0.36 * effClutch * (reducedInertia / Math.max(0.0005, dt));
          clutchTorque = Math.max(-maxTorqueCap, Math.min(maxTorqueCap, deltaOmega * kClutch));

          // Universal launch clutch slip so high-revving NA, rotary, 2-stroke & turbo engines climb into their powerband instead of bogging below idle
          if (deltaOmega > 0 && this.effectiveThrottle > 0.2 && steadyShaftTorque > 0) {
            const bandFrac = p.isTwoStroke ? 0.44 : p.type === 'rotary' || redline >= 8500 ? 0.40 : hw.hasTurbo && !isDiesel ? 0.36 : 0.28;
            const launchSlipRpm = Math.min(
              redline * (p.isTwoStroke ? 0.45 : 0.40),
              Math.max(p.idleRpm * (p.isTwoStroke ? 1.55 : 1.45), (p.torquePeakRpm || redline * 0.7) * bandFrac)
            );
            if (this.rpm < launchSlipRpm) {
              const slipProgress = Math.max(
                0,
                Math.min(1, (this.rpm - p.idleRpm * 0.85) / Math.max(300, launchSlipRpm - p.idleRpm * 0.85))
              );
              const slipCap = steadyShaftTorque * (0.76 + 0.22 * slipProgress);
              if (clutchTorque > slipCap) clutchTorque = slipCap;
            }
          }

          // Avoid fake wheelspin spikes from post-shift flywheel rev-drop synchronization (never choke standing launch)
          let wheelTorque = clutchTorque;
          if (this.shiftCooldown > 0 && this.vehicleSpeedMs > 4.0 && wheelTorque > 0) {
            const syncCap = Math.max(steadyShaftTorque * 1.15, p.peakTorqueNm * 0.65);
            wheelTorque = Math.min(wheelTorque, syncCap);
          }
          rawWheelForce = (wheelTorque * totalRatio) / wheelRadius;
        }

        const aeroDrag = aeroCdA * this.vehicleSpeedMs * this.vehicleSpeedMs + rollingResN + brakeForceN;

        // Electronic Traction Control (TC): trims excess wheel torque cleanly to available grip
        if (this.tractionControl && this.driveMode && effMaxTractionN > 0) {
          const latScale = Math.max(0.45, Math.min(1.0, this.tcLateralScale || 1.0));
          const tcLimitN = effMaxTractionN * 0.96 * latScale;
          if (rawWheelForce > tcLimitN) {
            this._tcActiveInStep = true;
            rawWheelForce = tcLimitN;
            const maxEngineTq = (tcLimitN * wheelRadius) / Math.max(0.01, totalRatio * tcTorqueMult);
            if (clutchTorque > maxEngineTq) clutchTorque = maxEngineTq;
            const wheelAccelMs2 = Math.max(0, (tcLimitN - aeroDrag) / vehicleMass);
            const engineSyncTq = engineInertia * (wheelAccelMs2 / wheelRadius) * totalRatio;
            const maxCombTq =
              this.omega > targetOmegaEq + 3
                ? frictionTorque + maxEngineTq * 0.96
                : frictionTorque + maxEngineTq + engineSyncTq;
            if (combustionTorque > maxCombTq) {
              combustionTorque = maxCombTq;
            }
          }
        }

        this._rawWheelForceSum += Math.max(0, rawWheelForce);
        const wheelForce = Math.max(-effMaxTractionN, Math.min(effMaxTractionN, rawWheelForce));
        this.vehicleSpeedMs = Math.max(0, this.vehicleSpeedMs + ((wheelForce - aeroDrag) / vehicleMass) * dt);
      } else {
        // Coasting in Neutral or during Clutch/Shift decoupling
        const aeroDrag = aeroCdA * this.vehicleSpeedMs * this.vehicleSpeedMs + rollingResN + brakeForceN;
        if (this.vehicleSpeedMs > 0) {
          this.vehicleSpeedMs = Math.max(0, this.vehicleSpeedMs - (aeroDrag / vehicleMass) * dt);
        }
      }
      this.vehicleSpeedKmh = this.vehicleSpeedMs * 3.6;

      const netTorque = combustionTorque + starterTorque - frictionTorque - engineBraking - loadTorque - clutchTorque;
      const alpha = netTorque / Math.max(0.003, engineInertia);
      this.omega = Math.max(0, this.omega + alpha * dt);
      this.rpm = (this.omega * 30) / Math.PI;

      const hardCap = Math.max(p.maxRpm + 500, redline + 400);
      if (this.rpm > hardCap) {
        this.rpm = hardCap;
        this.omega = (this.rpm * Math.PI) / 30;
      }
      if (!this.dynoSweep.active && this.rpm >= redline - 60) {
        this.nosActive = false;
      }

      const degPerSec = (this.rpm / 60) * 360;
      this.crankAngleDeg = (this.crankAngleDeg + degPerSec * dt) % cycleDeg;

      // True cycle-averaged brake shaft torque (free of crank-pulse ripple!)
      const shaftTorque = Math.max(0, meanCombustionTorque - frictionTorque);
      this.torqueNm = this.ignitionOn && this.fuelEnabled && this.rpm > 350 ? shaftTorque : 0;
      this.powerKw = (this.torqueNm * 2 * Math.PI * this.rpm) / 60000;
      this.powerPs = this.powerKw * 1.35962;

      // Exhaust & Header Glow, Coolant & Oil thermal model (only heats above ambient while running — fixes #101)
      const engineRunning = this.ignitionOn && this.fuelEnabled && this.rpm > 200;
      const rpmFracHeat = Math.min(1.1, this.rpm / Math.max(1000, redline));
      const retardHeat = Math.max(0, 10 - ecuTiming) * 16;
      const sootHeat = isDiesel ? Math.max(0, this.smokeLevel - 0.2) * 240 * this.effectiveThrottle : 0;
      const leanHeat =
        !isDiesel && engineRunning && actualAfr > stoichRef * 1.05 && this.effectiveThrottle > 0.5
          ? Math.min(220, (actualAfr - stoichRef * 1.05) * 45)
          : 0;
      const knockHeat = this.knockLevel * 120;
      const overboostHeat =
        hw.hasTurbo || hw.hasSuper ? Math.max(0, this.boostBar - hw.maxSafeBoost) * 85 : 0;
      const targetExhaustTemp = engineRunning
        ? (isDiesel ? 220 + rpmFracHeat * 350 + this.effectiveThrottle * 230 : 260 + rpmFracHeat * 385 + this.effectiveThrottle * 235) +
          retardHeat +
          sootHeat +
          leanHeat +
          knockHeat +
          overboostHeat
        : 65;
      this.exhaustTempC += (targetExhaustTemp - this.exhaustTempC) * Math.min(1, dt * 0.9);
      this.headerGlow = Math.max(0, Math.min(1, (this.exhaustTempC - 620) / 360));

      const clampedCoolMargin = Math.max(-2, Math.min(18, hw.coolMarginC));
      const loadHeatC = this.effectiveThrottle * (9.5 - clampedCoolMargin * 0.3);
      const egtHeatC = Math.max(0, this.exhaustTempC - 860) * Math.max(0.015, 0.055 - hw.coolMarginC * 0.0018);
      const abuseHeatC =
        this.knockLevel * 12 +
        (this.fuelStarved && this.effectiveThrottle > 0.5 ? 11 : 0) +
        (hw.hasTurbo || hw.hasSuper ? Math.max(0, this.boostBar - hw.maxSafeBoost) * 9 : 0) +
        (this.damageEnabled && this.health.cooling < 65 ? (65 - this.health.cooling) * 0.35 : 0);
      const targetCoolant = engineRunning
        ? Math.max(70, 88 - hw.coolMarginC * 0.65) + loadHeatC + egtHeatC + abuseHeatC
        : 38;
      this.coolantTempC += (targetCoolant - this.coolantTempC) * Math.min(1, dt * 0.18 * hw.coolRate);

      const oilAbuseC =
        Math.max(0, this.coolantTempC - 102) * 1.15 +
        this.knockLevel * 8 +
        (hw.hasTurbo || hw.hasSuper ? Math.max(0, this.boostBar - hw.maxSafeBoost) * 6 : 0);
      const targetOilTemp = engineRunning
        ? p.isTwoStroke
          ? Math.min(108, 72 + rpmFracHeat * 22 + this.effectiveThrottle * 10)
          : Math.max(75, 92 - hw.oilCoolMarginC) + rpmFracHeat * 16 + this.effectiveThrottle * 4 + oilAbuseC
        : 35;
      this.oilTempC += (targetOilTemp - this.oilTempC) * Math.min(1, dt * 0.14);

      // Realistic oil pressure model (2-strokes use premix lubrication without oil pump)
      let targetOilPress = 0;
      if (!p.isTwoStroke && this.rpm > 60) {
        const visc = Math.max(0.55, Math.min(1.42, 1.0 + (88 - this.oilTempC) * 0.0085));
        const drySumpBonus = this.parts && this.parts.oilSystem === 'oil_drysump' ? 1.18 : 1.0;
        const healthFactor = this.damageEnabled && this.health
          ? Math.max(0.35, Math.min(1.0, (Math.min(this.health.block, this.health.cooling) / 100) * 0.65 + 0.35))
          : 1.0;
        targetOilPress = Math.max(0.4, Math.min(6.8, 1.1 + (this.rpm / 1200) * 0.95)) * visc * drySumpBonus * healthFactor;
      }
      this.oilPressureBar = p.isTwoStroke ? 0 : this.oilPressureBar + (targetOilPress - this.oilPressureBar) * Math.min(1, dt * 4.5);

      // Progressive Component Wear & Failure Simulation (only when damageEnabled is ON)
      if (this.damageEnabled && this.ignitionOn && !this.engineSeized && this.rpm > 140) {
        const h = this.health;
        // 1. Overboost & knock damage to Pistons/Rods (Block)
        if ((hw.hasTurbo || hw.hasSuper) && this.boostBar > hw.maxSafeBoost + 0.1) {
          const boostExcess = this.boostBar - hw.maxSafeBoost;
          h.block = Math.max(0, h.block - dt * (3.2 + boostExcess * 9.5));
        }
        if (this.knockLevel > 0.22 && this.effectiveThrottle > 0.45) {
          h.block = Math.max(0, h.block - dt * 7.5 * this.knockLevel);
        }

        // 2. Over-rev damage to Valvetrain (& severe over-rev to Block)
        if (this.valveFloat) {
          const overK = Math.max(0.2, (this.rpm - hw.safeRpmLimit) / 1000);
          h.valvetrain = Math.max(0, h.valvetrain - dt * 5.2 * overK);
          if (overK > 1.2) {
            h.block = Math.max(0, h.block - dt * 2.8 * (overK - 1.0));
          }
        }

        // 3. Turbocharger wear from overboost / excessive EGT
        if (hw.hasTurbo || hw.hasSuper) {
          if (this.boostBar > hw.hardwareMaxBoostBar + 0.25) {
            h.turbo = Math.max(0, h.turbo - dt * 4.5 * (this.boostBar - hw.hardwareMaxBoostBar));
          }
          if (hw.hasTurbo && this.exhaustTempC > 955) {
            h.turbo = Math.max(0, h.turbo - dt * ((this.exhaustTempC - 955) * 0.045));
          }
        }

        // 4. Fuel pump / injector overheat on fuel starvation
        if (this.fuelEnabled && this.fuelStarved && this.effectiveThrottle > 0.6) {
          h.fuelSystem = Math.max(0, h.fuelSystem - dt * 4.2);
        }

        // 5. Ignition coil degradation under spark blowout (never from valvetrain wear or on diesels)
        if (ignBlowout) {
          h.ignition = Math.max(0, h.ignition - dt * 18.0);
        }

        // 6. Coolant overheating -> head gasket damage
        if (this.coolantTempC > 107) {
          h.cooling = Math.max(0, h.cooling - dt * ((this.coolantTempC - 106) * 0.55));
        }

        // 7. Catalytic converter meltdown / DPF clogging (only when engine supports downpipe/catalyst — fixes #50 & #101!)
        const downpipeCompat = EngineSim.isSlotCompatible ? EngineSim.isSlotCompatible('downpipe', p, this.parts) : true;
        if (downpipeCompat && this.parts && (this.parts.downpipe === 'dp_stock' || this.parts.downpipe === 'dp_300cell' || this.parts.downpipe === 'dp_200cell')) {
          const egtExcess = Math.max(0, this.exhaustTempC - 950);
          if (this.exhaustFlame > 0.35) {
            h.catalyst = Math.max(0, h.catalyst - dt * 3.8);
          } else if (egtExcess > 0) {
            h.catalyst = Math.max(0, h.catalyst - dt * Math.min(6.0, (egtExcess / 60) * 2.5));
          } else if (isDiesel && this.smokeLevel > 0.72) {
            h.catalyst = Math.max(0, h.catalyst - dt * 1.8);
          }
        }

        // 8. Clutch thermal wear on hard high-torque driving
        if (drivingConnected && this.effectiveThrottle > 0.85 && combustionTorque > (420 + p.peakTorqueNm * 0.9) * hw.clutchBiteSpeed) {
          h.clutch = Math.max(0, h.clutch - dt * 2.5);
        }

        // Check catastrophic block failure -> engine seizure!
        if (h.block <= 0) {
          this.engineSeized = true;
          this.dynoSweep.active = false;
          this.starterActive = false;
          this.backfirePulse = 0.95;
          this.smokeTint = 'steam';
          this.smokeLevel = 1.0;
        }
      }
    }

    _updateCylinderStates() {
      const p = this.preset;
      const count = Math.max(1, Number(p.cylinders) || 1);
      if (!Array.isArray(this.cylinderStates)) {
        this.cylinderStates = [];
      }
      while (this.cylinderStates.length < count) {
        this.cylinderStates.push({
          phaseDeg: 0,
          stroke: 'intake',
          pistonPos: 0,
          intakeLift: 0,
          exhaustLift: 0,
          pressureBar: 1.0,
          combustionFlash: 0,
          flameIntensity: 0
        });
      }
      if (this.cylinderStates.length > count) {
        this.cylinderStates.length = count;
      }
      const cycleDeg = this.getCycleDegrees();
      const load = Math.max(0.15, this.effectiveThrottle * (1 + this.boostBar * 0.5));
      const isFiring = !this.engineSeized && this.ignitionOn && this.fuelEnabled && !this.limiterCutActive && !this.launchCutActive && this.rpm > 140;

      for (let i = 0; i < count; i++) {
        const st = this.cylinderStates[i];
        const fireOffset =
          Array.isArray(p.firingOffsetsDeg) && p.firingOffsetsDeg[i] !== undefined
            ? p.firingOffsetsDeg[i]
            : (i * cycleDeg) / count;
        const phase = (this.crankAngleDeg - fireOffset + cycleDeg) % cycleDeg;
        st.phaseDeg = phase;

        if (p.type === 'rotary') {
          st.pistonPos = (1 - Math.cos((phase * Math.PI) / 180)) * 0.5;
          st.stroke = phase < 120 ? 'combustion' : phase < 220 ? 'exhaust' : phase < 300 ? 'intake' : 'compression';
          st.intakeLift = phase >= 220 && phase <= 315 ? Math.sin(((phase - 220) / 95) * Math.PI) : 0;
          st.exhaustLift = phase >= 115 && phase <= 225 ? Math.sin(((phase - 115) / 110) * Math.PI) : 0;
          st.combustionFlash = isFiring && phase < 22 ? 1 - phase / 22 : 0;
          st.flameIntensity = isFiring && phase < 95 ? Math.pow(1 - phase / 95, 1.4) * load : 0;
          st.pressureBar =
            phase < 90
              ? 1 + 42 * load * Math.exp(-phase / 24)
              : phase > 280
              ? 1 + 9 * Math.pow((phase - 280) / 80, 2)
              : 1;
          continue;
        }

        const rad = (phase * Math.PI) / 180;
        const rRatio = (p.strokeMm * 0.5) / p.rodLengthMm;
        const cosA = Math.cos(rad);
        const sinA = Math.sin(rad);
        const rodTerm = Math.sqrt(Math.max(0.01, 1 - rRatio * rRatio * sinA * sinA));
        const yFromTdc = 1 + 1 / rRatio - (cosA + rodTerm / rRatio);
        st.pistonPos = Math.max(0, Math.min(1, yFromTdc / 2));

        if (p.isTwoStroke) {
          // 2-stroke 360° port scavenging cycle
          st.exhaustLift = phase >= 105 && phase <= 255 ? Math.sin(((phase - 105) / 150) * Math.PI) : 0;
          st.intakeLift = phase >= 130 && phase <= 235 ? Math.sin(((phase - 130) / 105) * Math.PI) : 0;
          if (phase < 105) st.stroke = 'combustion';
          else if (phase < 180) st.stroke = 'exhaust';
          else if (phase < 255) st.stroke = 'intake';
          else st.stroke = 'compression';

          st.combustionFlash = isFiring && phase < 20 ? 1 - phase / 20 : 0;
          st.flameIntensity = isFiring && phase < 100 ? Math.pow(1 - phase / 100, 1.5) * load : 0;
        } else {
          const overlapDeg = 18 + this.hw.camOverlap * 42;
          const exhOpen = 135 - overlapDeg * 0.3;
          const exhClose = 360 + overlapDeg * 0.65;
          const intOpen = 360 - overlapDeg * 0.65;
          const intClose = 575 + overlapDeg * 0.3;

          st.exhaustLift =
            phase >= exhOpen && phase <= exhClose
              ? Math.sin(((phase - exhOpen) / (exhClose - exhOpen)) * Math.PI)
              : 0;
          st.intakeLift =
            phase >= intOpen && phase <= intClose
              ? Math.sin(((phase - intOpen) / (intClose - intOpen)) * Math.PI)
              : 0;

          if (phase < 180) st.stroke = 'combustion';
          else if (phase < 360) st.stroke = 'exhaust';
          else if (phase < 540) st.stroke = 'intake';
          else st.stroke = 'compression';

          st.combustionFlash = isFiring && phase < 24 ? 1 - phase / 24 : 0;
          st.flameIntensity = isFiring && phase < 120 ? Math.pow(1 - phase / 120, 1.5) * load : 0;
        }

        const cr = this.hw.compressionRatio;
        const volRatio = 1 + (cr - 1) * st.pistonPos;
        if (phase < 180) {
          const baseComp = this.manifoldPressureBar * Math.pow(cr / volRatio, 1.32);
          const peakComb = isFiring ? (p.fuelType === 'diesel' ? 78 : 62) * load * Math.exp(-phase / 26) : 0;
          st.pressureBar = baseComp + peakComb;
        } else if (phase >= (p.isTwoStroke ? 255 : 540)) {
          st.pressureBar = this.manifoldPressureBar * Math.pow(cr / volRatio, 1.32);
        } else {
          st.pressureBar = this.manifoldPressureBar;
        }
      }
    }

    _recordDynoSample() {
      const redline = (this.ecu && this.ecu.revLimiterRpm) || this.preset.redlineRpm || 6000;
      const minRecRpm = Math.min(900, Math.max(350, ((this.ecu && this.ecu.idleRpm) || this.preset.idleRpm || 800) + 100));
      if (
        !this.ignitionOn ||
        !this.fuelEnabled ||
        this.rpm < minRecRpm ||
        this.limiterCutActive ||
        this._softLimiterActive ||
        (!this.dynoSweep.active && this.rpm > redline - 50) ||
        this.launchCutActive ||
        this.shiftCutActive
      ) {
        return;
      }
      if ((this.dynoSweep.active && this.dynoSweep.phase === 'sweeping') || this.effectiveThrottle > 0.85) {
        if (this.boostBar > (this.dynoPeakBoostBar || 0)) {
          this.dynoPeakBoostBar = this.boostBar;
        }
        const bucket = Math.round(this.rpm / 100) * 100;
        const existing = this.liveDynoMap.get(bucket);
        if (!existing || this.powerPs > existing.powerPs) {
          this.liveDynoMap.set(bucket, {
            rpm: bucket,
            torqueNm: this.torqueNm,
            powerPs: this.powerPs
          });
        }
      }
    }

    getDynoCurve() {
      return Array.from(this.liveDynoMap.values()).sort((a, b) => a.rpm - b.rpm);
    }
  }

  EngineSim.GEAR_RATIOS = GEAR_RATIOS;
  EngineSim.sampleTable2D = sampleTable2D;
  EngineSim.EnginePhysics = EnginePhysics;
})(window);
