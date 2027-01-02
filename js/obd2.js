(function (global) {
  'use strict';

  const EngineSim = (global.EngineSim = global.EngineSim || {});

  /**
   * Standard SAE OBD-II Diagnostic Trouble Code (DTC) catalog.
   */
  EngineSim.OBD_DTC_CATALOG = {
    P0300: {
      code: 'P0300',
      title: 'Zufällige / Mehrere Fehlzündungen erkannt',
      category: 'Zündung & Verbrennung',
      severity: 'crit',
      subsystem: 'ignition',
      cause: 'Zündaussetzer unter hohem Ladedruck (Spark Blowout) oder verschlissene Zündspulen/Ventile.',
      remedy: 'Zündspulen (COP/CDI) upgraden, Zündkerzen prüfen oder Ladedruck absenken.'
    },
    P0301: {
      code: 'P0301',
      title: 'Zylinder 1 – Fehlzündung / Kompressionsverlust',
      category: 'Zündung & Verbrennung',
      severity: 'warn',
      subsystem: 'valvetrain',
      cause: 'Ventilflattern bei Überdrehzahl oder beschädigte Ventilfedern an Bank 1.',
      remedy: 'Drehzahlbegrenzer senken oder verstärkte Titan-Ventilfedern verbauen.'
    },
    P0325: {
      code: 'P0325',
      title: 'Klopfsensor 1 – Starkes Motorklopfen erkannt',
      category: 'Zündung & Verbrennung',
      severity: 'crit',
      subsystem: 'block',
      cause: 'Frühzündung zu aggressiv, Ansaugluft zu heiß (IAT) oder Oktanzahl für Ladedruck zu niedrig.',
      remedy: 'Zündwinkel im Steuergerät zurücknehmen, LLK/WMI verbauen oder 102 ROZ / E85 tanken.'
    },
    P0219: {
      code: 'P0219',
      title: 'Motordrehzahl überschritten (Over-Rev Zustand)',
      category: 'Ventiltrieb',
      severity: 'crit',
      subsystem: 'valvetrain',
      cause: 'Drehzahl überstieg das mechanische Ventilfeder-Limit (Ventilflattern).',
      remedy: 'Begrenzer in der ECU reduzieren oder Sport-/Titan-Ventilfedern einbauen.'
    },
    P0234: {
      code: 'P0234',
      title: 'Turbolader Überladungszustand (Overboost)',
      category: 'Aufladung',
      severity: 'crit',
      subsystem: 'turbo',
      cause: 'Ladedruck überschreitet Pleuel-/Kolben-Freigabe oder Lader-Maximaldruck.',
      remedy: 'Schmiedekolben/Billet-Pleuel einbauen oder Ziel-Ladedruck im Kennfeld reduzieren.'
    },
    P0299: {
      code: 'P0299',
      title: 'Turbolader / Kompressor Unterladung (Laderschaden)',
      category: 'Aufladung',
      severity: 'crit',
      subsystem: 'turbo',
      cause: 'Verschlissene Laderlager, verbranntes Turbinenrad oder Ladedruckleck.',
      remedy: 'Turbolader/Kompressor reparieren bzw. erneuern und EGT-Belastung senken.'
    },
    P0171: {
      code: 'P0171',
      title: 'Kraftstoffsystem zu mager (Bank 1)',
      category: 'Kraftstoff',
      severity: 'crit',
      subsystem: 'fuelSystem',
      cause: 'Einspritzdüsen/Pumpe am Limit (IDC > 100%) oder Kraftstoffzufuhr unterbrochen.',
      remedy: 'Kraftstoffzufuhr [K] einschalten oder größere Injektoren (550–1700 cc) & Pumpe einbauen.'
    },
    P0172: {
      code: 'P0172',
      title: 'Kraftstoffsystem zu fett / Extreme Überfettung',
      category: 'Kraftstoff',
      severity: 'warn',
      subsystem: 'fuelSystem',
      cause: 'AFR deutlich zu fett (z. B. aggressives Diesel Rolling Coal oder extremes Boost-Gemisch).',
      remedy: 'Ziel-AFR Kennfeld abmagern oder Rolling-Coal-Intensität reduzieren.'
    },
    P0087: {
      code: 'P0087',
      title: 'Kraftstoff-Rail-/Systemdruck zu niedrig',
      category: 'Kraftstoff',
      severity: 'crit',
      subsystem: 'fuelSystem',
      cause: 'Benzinpumpe ausgeschaltet ([K] Kraftstoff: AUS) oder Hochdruckpumpe verschlissen.',
      remedy: 'Kraftstoffschalter [K] aktivieren bzw. Kraftstoffpumpe/Druckregler prüfen.'
    },
    P0191: {
      code: 'P0191',
      title: 'Kraftstoff-Raildrucksensor Bereichs-/Überlastfehler',
      category: 'Kraftstoff',
      severity: 'warn',
      subsystem: 'fuelSystem',
      cause: 'Einspritzdüsen über 105 % Auslastung (IDC) – Fördergrenze überschritten.',
      remedy: 'Größere Einspritzdüsen und höheren Benzindruckregler (4,0 / 1:1 BDR) montieren.'
    },
    P0217: {
      code: 'P0217',
      title: 'Motorkühlmittel Übertemperatur (Überhitzung)',
      category: 'Kühlung & Öl',
      severity: 'crit',
      subsystem: 'cooling',
      cause: 'Kühlmittel > 106 °C unter Dauerlast – Kopfdichtung stark gefährdet.',
      remedy: 'Gas wegnehmen, Alu-Race-Kühler oder elektrische Wasserpumpe (EWP) nachrüsten.'
    },
    P0524: {
      code: 'P0524',
      title: 'Motoröl Temperatur kritisch / Öldruckabfall',
      category: 'Kühlung & Öl',
      severity: 'warn',
      subsystem: 'cooling',
      cause: 'Öltemperatur über 116 °C oder verschlissene Hauptlager.',
      remedy: 'Thermostat-Ölkühler oder Trockensumpf-Schmierung verbauen.'
    },
    P0544: {
      code: 'P0544',
      title: 'Abgastemperatursensor (EGT Bank 1) Übertemperatur',
      category: 'Abgas & Kat',
      severity: 'warn',
      subsystem: 'turbo',
      cause: 'Abgastemperatur über 940 °C durch extreme Spätzündung, ALS oder Überfettung.',
      remedy: 'ALS/Spätzündung entschärfen, Inconel/Top-Mount-Teile nutzen oder Gemisch anpassen.'
    },
    P0420: {
      code: 'P0420',
      title: 'Katalysator-/DPF-Wirkungsgrad unter Schwellenwert',
      category: 'Abgas & Kat',
      severity: 'warn',
      subsystem: 'catalyst',
      cause: 'Katalysator fehlt (Catless) oder Wabenstruktur durch Schubknallen/Ruß geschmolzen bzw. verstopft.',
      remedy: 'Downpipe/Kat erneuern oder 100-/200-Zellen Sportkat bzw. Catless verbauen.'
    },
    P0700: {
      code: 'P0700',
      title: 'Antriebsstrang / Kupplungsschlupf erkannt',
      category: 'Getriebe & Kupplung',
      severity: 'warn',
      subsystem: 'clutch',
      cause: 'Motordrehmoment übersteigt Kupplungs-Anpressdruck – Kupplung rutscht/überhitzt.',
      remedy: 'Zweischeiben-Sintermetall- oder Carbon-Kupplung in der Werkstatt verbauen.'
    },
    P1399: {
      code: 'P1399',
      title: 'KAPITALER MOTORSCHADEN (Pleuelriss / Kolbenfresser)',
      category: 'Kurbeltrieb / Block',
      severity: 'crit',
      subsystem: 'block',
      cause: 'Mechanischer Block-Kollaps durch massiven Überboost, Klopfen oder Überdrehzahl.',
      remedy: 'Motor komplett überholen („Alles reparieren“) und Schmiede-/Billet-Innereien nutzen!'
    }
  };

  class EngineOBD2 {
    constructor() {
      this.dtcs = new Map(); // code -> entry
      this.timers = {};
      this.lastScanTimestamp = null;
    }

    resetAll() {
      this.dtcs.clear();
      this.timers = {};
    }

    clearCodes(physics) {
      this.dtcs.clear();
      this.timers = {};
      if (physics) {
        physics.knockCount = 0;
      }
    }

    _track(code, conditionMet, physics, dt, delaySec = 0.25) {
      if (conditionMet) {
        this.timers[code] = (this.timers[code] || 0) + dt;
        if (this.timers[code] >= delaySec) {
          this._log(code, physics);
        }
      } else {
        this.timers[code] = Math.max(0, (this.timers[code] || 0) - dt * 2);
        const existing = this.dtcs.get(code);
        if (existing && existing.status === 'Aktiv') {
          existing.status = 'Gespeichert';
        }
      }
    }

    _resolveSubsystem(code, defSubsystem, physics) {
      if (!physics || !physics.health) return defSubsystem;
      const h = physics.health;
      const hw = physics.hw || {};
      if (code === 'P0524') {
        return physics.damageEnabled && h.block < 50 ? 'block' : 'cooling';
      }
      if (code === 'P0234') {
        return h.block < h.turbo || h.turbo >= 98 ? 'block' : 'turbo';
      }
      if (code === 'P0300') {
        return h.valvetrain < h.ignition ? 'valvetrain' : 'ignition';
      }
      if (code === 'P0544') {
        return (!hw.hasTurbo && !hw.hasSuper) || h.catalyst < h.turbo ? 'catalyst' : 'turbo';
      }
      return defSubsystem;
    }

    _log(code, physics) {
      const def = EngineSim.OBD_DTC_CATALOG[code];
      if (!def) return;
      const existing = this.dtcs.get(code);
      const freeze = {
        rpm: Math.round(physics.rpm),
        boostBar: Number(physics.boostBar.toFixed(2)),
        afr: Number(physics.afr.toFixed(1)),
        coolantC: Math.round(physics.coolantTempC),
        egtC: Math.round(physics.exhaustTempC),
        throttlePct: Math.round(physics.effectiveThrottle * 100)
      };
      const effectiveSubsystem = this._resolveSubsystem(code, def.subsystem, physics);
      if (existing) {
        if (existing.status !== 'Aktiv') {
          existing.count += 1;
        }
        existing.status = 'Aktiv';
        existing.subsystem = effectiveSubsystem;
        existing.lastSeen = new Date().toLocaleTimeString('de-DE');
        existing.freezeFrame = freeze;
      } else {
        this.dtcs.set(code, {
          ...def,
          subsystem: effectiveSubsystem,
          status: 'Aktiv',
          count: 1,
          lastSeen: new Date().toLocaleTimeString('de-DE'),
          freezeFrame: freeze
        });
      }
    }

    evaluate(physics, dt) {
      if (!physics.ignitionOn && !physics.engineSeized) {
        // Mark any previously active codes as stored when ignition is off
        this.dtcs.forEach((entry) => {
          if (entry.status === 'Aktiv') entry.status = 'Gespeichert';
        });
        return;
      }

      const hw = physics.hw;
      const h = physics.health;
      const isDiesel = physics.getEngineFamily() === 'diesel';

      // Fuel supply cut while cranking/running
      this._track('P0087', !physics.fuelEnabled && physics.rpm > 140, physics, dt, 0.2);

      // Lean mixture (Fuel starvation or fuel cut under throttle)
      this._track(
        'P0171',
        (physics.fuelStarved && physics.effectiveThrottle > 0.5) ||
          (!physics.fuelEnabled && physics.rpm > 200 && physics.effectiveThrottle > 0.2),
        physics,
        dt,
        0.25
      );

      // Injector duty overload
      this._track('P0191', physics.fuelEnabled && physics.injectorDutyPct > 105 && physics.rpm > 900, physics, dt, 0.35);

      // Over-rich mixture (Lambda-based so E85 AFR ~9.2 never falsely triggers P0172 — fixes #6!)
      const stoichRef = hw.stoichAfr || (isDiesel ? 14.5 : 14.7);
      const lambdaCur = physics.afr / Math.max(3.5, stoichRef);
      this._track(
        'P0172',
        physics.fuelEnabled && physics.rpm > 1000 && physics.effectiveThrottle > 0.45 && (isDiesel ? physics.afr < 12.6 : lambdaCur < 0.68),
        physics,
        dt,
        1.1
      );

      // Over-rev / valve float
      this._track('P0219', physics.rpm > hw.safeRpmLimit + 250, physics, dt, 0.15);

      // Overboost
      const overBoost =
        (hw.hasTurbo || hw.hasSuper) &&
        (physics.boostBar > hw.maxSafeBoost + 0.15 || physics.boostBar > hw.hardwareMaxBoostBar + 0.28);
      this._track('P0234', overBoost, physics, dt, 0.3);

      // Underboost / blown turbo or supercharger
      const redline = (physics.ecu && physics.ecu.revLimiterRpm) || (physics.preset && physics.preset.redlineRpm) || 6000;
      const underBoostTarget =
        physics.preDamageTargetBoostBar !== undefined ? physics.preDamageTargetBoostBar : physics.targetBoostBar;
      const underBoost =
        physics.damageEnabled &&
        (hw.hasTurbo || hw.hasSuper) &&
        h.turbo < 55 &&
        physics.effectiveThrottle > 0.7 &&
        physics.rpm > Math.min(2800, redline * 0.52) &&
        underBoostTarget > 0.30;
      this._track('P0299', underBoost, physics, dt, 0.35);

      // Knocking
      this._track('P0325', physics.fuelEnabled && physics.rpm > 140 && physics.knockLevel > 0.25 && physics.effectiveThrottle > 0.4, physics, dt, 0.2);

      // Misfire (spark blowout, damaged ignition or severe valvetrain wear)
      const misfireCond =
        physics._sparkBlowoutInStep ||
        physics.sparkBlowoutActive ||
        (physics.damageEnabled && (h.ignition < 65 || h.valvetrain < 55) && physics.rpm > 500);
      this._track('P0300', misfireCond, physics, dt, 0.2);

      this._track(
        'P0301',
        physics.damageEnabled && h.valvetrain < 65 && physics.rpm > 600,
        physics,
        dt,
        0.4
      );

      // Cooling & Oil Temp (2-strokes use total-loss premix without sump oil pressure/cooler)
      const isTwoStroke = Boolean(physics.preset && physics.preset.isTwoStroke);
      this._track('P0217', physics.coolantTempC > 105 || (physics.damageEnabled && h.cooling < 55), physics, dt, 0.45);
      this._track('P0524', !isTwoStroke && (physics.oilTempC > 116 || (physics.damageEnabled && h.block < 50)), physics, dt, 0.45);

      // EGT overtemp
      this._track('P0544', physics.exhaustTempC > 940 && physics.rpm > 1200, physics, dt, 0.6);

      // Catalyst / DPF efficiency (catless triggers emissions monitor only on engines equipped with a catalyst ab Werk)
      const downpipeSupported = EngineSim.isSlotCompatible
        ? EngineSim.isSlotCompatible('downpipe', physics.preset, physics.parts)
        : true;
      const stockDefaults = EngineSim.getDefaultPartsForPreset
        ? EngineSim.getDefaultPartsForPreset(physics.preset)
        : null;
      const stockCatless = Boolean(stockDefaults && stockDefaults.downpipe === 'dp_catless');
      this._track(
        'P0420',
        (downpipeSupported && !stockCatless && physics.parts.downpipe === 'dp_catless' && physics.rpm > 1000 && physics.effectiveThrottle > 0.2) ||
          (downpipeSupported && physics.parts.downpipe !== 'dp_catless' && physics.damageEnabled && h.catalyst < 55),
        physics,
        dt,
        1.4
      );

      // Clutch slip / drivetrain
      this._track(
        'P0700',
        physics.damageEnabled && h.clutch < 55 && physics.gear > 0 && physics.effectiveThrottle > 0.5,
        physics,
        dt,
        0.35
      );

      // Catastrophic Engine Seizure / Block Failure
      this._track('P1399', physics.engineSeized || (physics.damageEnabled && h.block < 30), physics, dt, 0.05);
    }

    getDTCs() {
      return Array.from(this.dtcs.values()).sort((a, b) => {
        if (a.status !== b.status) return a.status === 'Aktiv' ? -1 : 1;
        if (a.severity !== b.severity) return a.severity === 'crit' ? -1 : 1;
        return a.code.localeCompare(b.code);
      });
    }

    getActiveCount() {
      let c = 0;
      this.dtcs.forEach((d) => {
        if (d.status === 'Aktiv') c++;
      });
      return c;
    }

    getTotalCount() {
      return this.dtcs.size;
    }

    hasMil() {
      return this.dtcs.size > 0;
    }

    getReadiness(physics) {
      const h = physics.health;
      const dmg = physics.damageEnabled;
      const downpipeSupported = EngineSim.isSlotCompatible
        ? EngineSim.isSlotCompatible('downpipe', physics.preset, physics.parts)
        : true;
      const stockDefaults = EngineSim.getDefaultPartsForPreset
        ? EngineSim.getDefaultPartsForPreset(physics.preset)
        : null;
      const stockCatless = Boolean(stockDefaults && stockDefaults.downpipe === 'dp_catless');
      return [
        { name: 'Fehlzündungs-Monitor (Misfire)', ok: !this.dtcs.has('P0300') && (!dmg || h.ignition >= 65) },
        { name: 'Kraftstoffsystem-Monitor (Fuel)', ok: !this.dtcs.has('P0171') && !this.dtcs.has('P0087') && physics.fuelEnabled },
        { name: 'Ladedruckregelung (Boost)', ok: !this.dtcs.has('P0234') && !this.dtcs.has('P0299') },
        { name: 'Katalysator / DPF-Monitor', ok: !this.dtcs.has('P0420') && (!downpipeSupported || stockCatless || physics.parts.downpipe !== 'dp_catless') },
        { name: 'Kühlung & Thermomanagement', ok: !this.dtcs.has('P0217') && physics.coolantTempC <= 104 }
      ];
    }
  }

  const SUBSYSTEM_META = [
    { key: 'block', name: 'Kurbeltrieb (Kolben & Pleuel)', slot: 'pistonsRods' },
    { key: 'valvetrain', name: 'Ventiltrieb & Federn', slot: 'valvesprings' },
    { key: 'turbo', name: 'Aufladung (Turbo / Kompressor)', slot: 'turboCharger' },
    { key: 'fuelSystem', name: 'Kraftstoffsystem & Düsen', slot: 'injectors' },
    { key: 'ignition', name: 'Zündspulen & Kerzen', slot: 'ignitionSystem' },
    { key: 'cooling', name: 'Kühlung & Kopfdichtung', slot: 'coolingSystem' },
    { key: 'catalyst', name: 'Katalysator / DPF / Downpipe', slot: 'downpipe' },
    { key: 'clutch', name: 'Kupplung & Antriebsstrang', slot: 'clutch' }
  ];

  class EngineOBDController {
    constructor(physics, callbacks) {
      this.physics = physics;
      this.callbacks = callbacks || {};
      this.isScanning = false;
      this._lastDtcSig = null;
      this._lastHealthRowSig = null;

      this._bindElements();
      this._bindEvents();
      this.renderAll();
    }

    _setStatusClass(el, statusClass) {
      if (!el) return;
      el.style.color = '';
      el.classList.remove('status-ok', 'status-warn', 'status-crit', 'status-info', 'status-muted');
      if (statusClass) el.classList.add(statusClass);
    }

    _resolveSubsystem(code, defSubsystem, physics) {
      if (physics && physics.obd && typeof physics.obd._resolveSubsystem === 'function') {
        return physics.obd._resolveSubsystem(code, defSubsystem, physics);
      }
      return defSubsystem;
    }

    _bindElements() {
      this.navTabBadge = document.getElementById('obdMilBadge');
      this.cockpitMilBtn = document.getElementById('cockpitMilBtn');
      this.btnDamageToggle = document.getElementById('btnDamageToggle');
      this.btnObdDamageToggle = document.getElementById('btnObdDamageToggle');

      this.obdMilState = document.getElementById('obdMilState');
      this.obdDtcCount = document.getElementById('obdDtcCount');
      this.obdEngineState = document.getElementById('obdEngineState');
      this.obdLastScan = document.getElementById('obdLastScan');
      this.obdScanBadge = document.getElementById('obdScanBadge');
      this.obdDamageModeBadge = document.getElementById('obdDamageModeBadge');

      this.btnObdScan = document.getElementById('btnObdScan');
      this.btnObdClear = document.getElementById('btnObdClear');
      this.btnObdRepairAll = document.getElementById('btnObdRepairAll');

      this.obdDtcList = document.getElementById('obdDtcList');
      this.obdReadinessGrid = document.getElementById('obdReadinessGrid');
      this.obdLivePids = document.getElementById('obdLivePids');
      this.obdHealthGrid = document.getElementById('obdHealthGrid');
    }

    _bindEvents() {
      const toggleDamage = () => {
        this.physics.setDamageEnabled(!this.physics.damageEnabled);
        this.syncDamageButtons();
        this.renderHealth();
        if (this.callbacks.onStateChanged) this.callbacks.onStateChanged();
      };

      if (this.btnDamageToggle) this.btnDamageToggle.addEventListener('click', toggleDamage);
      if (this.btnObdDamageToggle) this.btnObdDamageToggle.addEventListener('click', toggleDamage);

      if (this.cockpitMilBtn) {
        this.cockpitMilBtn.addEventListener('click', () => {
          if (this.callbacks.onOpenObd) this.callbacks.onOpenObd();
        });
      }

      if (this.btnObdScan) {
        this.btnObdScan.addEventListener('click', () => {
          this.triggerScan();
        });
      }

      if (this.btnObdClear) {
        this.btnObdClear.addEventListener('click', () => {
          this.physics.obd.clearCodes(this.physics);
          if (this.obdLastScan) {
            this.obdLastScan.textContent = `Gelöscht (${new Date().toLocaleTimeString('de-DE')})`;
          }
          this.renderAll();
        });
      }

      if (this.btnObdRepairAll) {
        this.btnObdRepairAll.addEventListener('click', () => {
          this.physics.repairAll();
          this.physics.obd.clearCodes(this.physics);
          this.renderAll();
          if (this.callbacks.onStateChanged) this.callbacks.onStateChanged();
        });
      }
    }

    triggerScan() {
      if (this.isScanning) return;
      this.isScanning = true;
      if (this.obdScanBadge) this.obdScanBadge.textContent = 'Lese CAN-Bus...';
      setTimeout(() => {
        this.isScanning = false;
        this.physics.obd.evaluate(this.physics, 0.25);
        if (this.obdScanBadge) this.obdScanBadge.textContent = 'CAN-Bus Verbunden';
        if (this.obdLastScan) this.obdLastScan.textContent = new Date().toLocaleTimeString('de-DE');
        this.renderAll();
      }, 220);
    }

    syncDamageButtons() {
      const on = this.physics.damageEnabled;
      const clsAdd = on ? 'dmg-on' : 'dmg-off';
      const clsRem = on ? 'dmg-off' : 'dmg-on';

      if (this.btnDamageToggle) {
        this.btnDamageToggle.textContent = on ? '💥 Schäden: EIN' : '🛡 Schäden: AUS';
        this.btnDamageToggle.classList.add(clsAdd);
        this.btnDamageToggle.classList.remove(clsRem);
      }
      if (this.btnObdDamageToggle) {
        this.btnObdDamageToggle.textContent = on ? '💥 Schäden & Verschleiß: EIN' : '🛡 Schäden & Verschleiß: AUS';
        this.btnObdDamageToggle.classList.add(clsAdd);
        this.btnObdDamageToggle.classList.remove(clsRem);
      }
      if (this.obdDamageModeBadge) {
        this.obdDamageModeBadge.textContent = on ? 'Schäden AKTIV' : 'Schäden DEAKTIVIERT';
        this._setStatusClass(this.obdDamageModeBadge, on ? 'status-warn' : 'status-muted');
      }
    }

    syncMilBadges() {
      const obd = this.physics.obd;
      const dtcs = obd ? obd.getDTCs() : [];
      const count = dtcs.length;
      const hasCrit = this.physics.engineSeized || dtcs.some((d) => d.severity === 'crit');

      if (this.navTabBadge) {
        this.navTabBadge.style.display = count > 0 ? 'inline-flex' : 'none';
        this.navTabBadge.textContent = String(count);
        this.navTabBadge.style.background = hasCrit ? '#ef4444' : '#f59e0b';
      }

      if (this.cockpitMilBtn) {
        this.cockpitMilBtn.classList.remove('ok', 'warn', 'crit');
        if (this.physics.engineSeized) {
          this.cockpitMilBtn.classList.add('crit');
          this.cockpitMilBtn.textContent = '💥 SCHADEN';
        } else if (count > 0) {
          this.cockpitMilBtn.classList.add(hasCrit ? 'crit' : 'warn');
          this.cockpitMilBtn.textContent = `⚠ MKL (${count})`;
        } else {
          this.cockpitMilBtn.classList.add('ok');
          this.cockpitMilBtn.textContent = '✓ MKL';
        }
      }
    }

    renderAll() {
      this.syncDamageButtons();
      this.syncMilBadges();
      this.renderDtcPanel();
      this.renderReadinessAndPids();
      this.renderHealth();
    }

    renderDtcPanel() {
      const obd = this.physics.obd;
      const dtcs = obd ? obd.getDTCs() : [];
      const activeCount = obd ? obd.getActiveCount() : 0;

      if (this.obdMilState) {
        if (this.physics.engineSeized) {
          this.obdMilState.textContent = 'ROT (MOTORSCHADEN!)';
          this._setStatusClass(this.obdMilState, 'status-crit');
        } else if (dtcs.length > 0) {
          this.obdMilState.textContent = activeCount > 0 ? 'EIN (Aktive Fehler!)' : 'EIN (Gespeichert)';
          this._setStatusClass(this.obdMilState, 'status-warn');
        } else {
          this.obdMilState.textContent = 'AUS (System OK)';
          this._setStatusClass(this.obdMilState, 'status-ok');
        }
      }

      if (this.obdDtcCount) {
        this.obdDtcCount.textContent = `${dtcs.length} Codes (${activeCount} aktiv)`;
      }

      if (!this.obdDtcList) return;
      const dtcSig =
        dtcs.length === 0
          ? 'EMPTY'
          : dtcs
              .map((d) => {
                const f = d.freezeFrame;
                const repSub = this._resolveSubsystem(d.code, d.subsystem, this.physics);
                const subH = Math.round(this.physics.health[repSub] ?? 100);
                const needsRep = this.physics.damageEnabled && subH < 98 ? 1 : 0;
                return `${d.code}|${d.status}|${d.count}|${d.lastSeen}|${repSub}|${needsRep}|${subH}|${f.rpm},${f.boostBar},${f.afr},${f.coolantC},${f.egtC},${f.throttlePct}`;
              })
              .join(';');
      if (dtcSig === this._lastDtcSig) return;
      this._lastDtcSig = dtcSig;

      if (dtcs.length === 0) {
        this.obdDtcList.innerHTML =
          '<div class="obd-empty">✓ Fehlerspeicher sauber – Keine OBD-II Fehlercodes (DTCs) hinterlegt.</div>';
        return;
      }

      const subLabels = {
        block: 'Block',
        valvetrain: 'Ventiltrieb',
        turbo: 'Lader',
        catalyst: 'Kat',
        ignition: 'Zündung',
        cooling: 'Kühlung'
      };
      this.obdDtcList.innerHTML = '';
      for (const d of dtcs) {
        const card = document.createElement('div');
        card.className = `obd-dtc-card ${d.severity}`;
        const f = d.freezeFrame;
        const catDef = EngineSim.OBD_DTC_CATALOG[d.code];
        const repairSubsystem = this._resolveSubsystem(d.code, catDef ? catDef.subsystem : d.subsystem, this.physics);
        const subHealth = this.physics.health[repairSubsystem] ?? 100;
        const needsRepair = this.physics.damageEnabled && subHealth < 98;
        const repairLabel =
          catDef && repairSubsystem !== catDef.subsystem && subLabels[repairSubsystem]
            ? `🔧 ${subLabels[repairSubsystem]} reparieren (${Math.round(subHealth)}%)`
            : `🔧 Reparieren (${Math.round(subHealth)}%)`;
        card.innerHTML = `
          <div class="obd-dtc-top">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="obd-code-pill">${d.code}</span>
              <strong>${d.title}</strong>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="badge">${d.status} (${d.count}×)</span>
              ${needsRepair ? `<button class="btn btn-accent btn-sm" data-repair="${repairSubsystem}">${repairLabel}</button>` : ''}
            </div>
          </div>
          <div class="obd-dtc-cause"><strong>Ursache:</strong> ${d.cause}</div>
          <div class="obd-dtc-remedy"><strong>Abhilfe:</strong> ${d.remedy}</div>
          <div class="obd-freeze">Freeze-Frame @ ${d.lastSeen}: ${f.rpm} U/min • Boost ${f.boostBar.toFixed(2)} bar • ${f.afr.toFixed(1)} AFR • ${f.coolantC}°C Wasser • ${f.egtC}°C Abgas • ${f.throttlePct}% Gas</div>
        `;
        const repBtn = card.querySelector('[data-repair]');
        if (repBtn) {
          repBtn.addEventListener('click', () => {
            this.physics.repairSubsystem(repBtn.dataset.repair);
            this.physics.obd.evaluate(this.physics, 0.1);
            this.renderAll();
            if (this.callbacks.onStateChanged) this.callbacks.onStateChanged();
          });
        }
        this.obdDtcList.appendChild(card);
      }
    }

    renderReadinessAndPids() {
      const p = this.physics;
      if (this.obdReadinessGrid && p.obd) {
        const items = p.obd.getReadiness(p);
        this.obdReadinessGrid.innerHTML = items
          .map(
            (it) =>
              `<div class="obd-ready-item ${it.ok ? 'ok' : 'fail'}">${it.ok ? '✓' : '✗'} ${it.name}</div>`
          )
          .join('');
      }

      if (this.obdLivePids) {
        const pids = [
          ['PID 0C • Drehzahl', `${Math.round(p.rpm)} U/min`],
          ['PID 0B • MAP Druck', `${Math.round(p.manifoldPressureBar * 100)} kPa`],
          ['PID 05 • Kühlmittel', `${Math.round(p.coolantTempC)} °C`],
          ['PID 5C • Motoröl', `${Math.round(p.oilTempC)} °C`],
          ['PID 0E • Zündwinkel', `${p.currentTimingDeg.toFixed(1)}° v.OT`],
          ['PID 44 • Lambda/AFR', `${p.afr.toFixed(1)} AFR`],
          ['PID 3C • Abgas EGT', `${Math.round(p.exhaustTempC)} °C`],
          ['PID 11 • Drosselklappe', `${Math.round(p.effectiveThrottle * 100)} %`]
        ];
        this.obdLivePids.innerHTML = pids
          .map(([label, val]) => `<div class="obd-pid-card"><span>${label}</span><strong>${val}</strong></div>`)
          .join('');
      }
    }

    renderHealth() {
      const p = this.physics;
      const h = p.health;
      const family = p.getEngineFamily();
      const isDiesel = family === 'diesel';
      const isTwoStroke = family === 'twostroke';
      const isRotary = family === 'rotary';
      const downpipeSupported = EngineSim.isSlotCompatible
        ? EngineSim.isSlotCompatible('downpipe', p.preset, p.parts)
        : true;

      const visibleMeta = [];
      for (const meta of SUBSYSTEM_META) {
        if (meta.key === 'ignition' && isDiesel) continue;
        if (meta.key === 'catalyst' && !isTwoStroke && !downpipeSupported) continue;
        let name = meta.name;
        let slot = meta.slot;
        if (meta.key === 'block' && isRotary) {
          name = 'Rotoren & Dichtleisten (Apex)';
          slot = 'rotarySeals';
        } else if (meta.key === 'valvetrain' && isTwoStroke) {
          name = '2T Zylinder & Steuerzeiten';
          slot = 'twoStrokePorting';
        } else if (meta.key === 'valvetrain' && isRotary) {
          name = 'Wankel Gehäuse-Porting';
          slot = 'rotaryPorting';
        } else if (meta.key === 'catalyst' && isTwoStroke) {
          name = '2T Resonanzauspuff (Birne)';
          slot = 'twoStrokePipe';
        } else if (meta.key === 'fuelSystem' && isDiesel) {
          name = 'Diesel Einspritzung & Pumpe';
          slot = 'dieselPump';
        }
        visibleMeta.push({ key: meta.key, name, slot });
      }

      const activeKeys = visibleMeta.map((m) => m.key);
      const minHealth = activeKeys.length > 0 ? Math.min(...activeKeys.map((k) => h[k] ?? 100)) : 100;
      const avgHealth =
        activeKeys.length > 0
          ? Math.round(activeKeys.reduce((s, k) => s + (h[k] ?? 100), 0) / activeKeys.length)
          : 100;

      if (this.obdEngineState) {
        if (p.engineSeized && p.damageEnabled) {
          this.obdEngineState.textContent = '0 % (KAPITALER SCHADEN!)';
          this._setStatusClass(this.obdEngineState, 'status-crit');
        } else if (!p.damageEnabled) {
          this.obdEngineState.textContent = `${avgHealth} % (Schutz aktiv)`;
          this._setStatusClass(this.obdEngineState, 'status-info');
        } else {
          this.obdEngineState.textContent = `${avgHealth} % (Min ${Math.round(minHealth)}%)`;
          this._setStatusClass(
            this.obdEngineState,
            minHealth < 45 ? 'status-crit' : minHealth < 80 ? 'status-warn' : 'status-ok'
          );
        }
      }

      if (!this.obdHealthGrid) return;
      // Update existing rows in-place so keyboard focus & text selection survive 50ms redraws (fixes #12!)
      const rowSig = activeKeys.join(',');
      const needRebuild = this._lastHealthRowSig !== rowSig;
      if (needRebuild) {
        this._lastHealthRowSig = rowSig;
        this.obdHealthGrid.innerHTML = '';
      }
      for (const meta of visibleMeta) {
        const val = Math.round(h[meta.key] ?? 100);
        let dispName = meta.name;
        let partDesc = '-';
        if (meta.key === 'turbo') {
          const tcOpt = EngineSim.findPartOption('turboCharger', p.parts.turboCharger);
          const scOpt = EngineSim.findPartOption('superCharger', p.parts.superCharger);
          if (p.hw.hasTurbo && p.hw.hasSuper) partDesc = `${tcOpt.name} + ${scOpt.name}`;
          else if (p.hw.hasSuper) partDesc = scOpt.name;
          else partDesc = tcOpt ? tcOpt.name : '-';
        } else if (meta.key === 'fuelSystem' && p.hw.isCarbureted) {
          dispName = isTwoStroke ? '2T Vergaser & Bedüsung' : 'Vergaser & Bedüsung';
          const cSlot = isTwoStroke ? 'twoStrokeCarb' : 'carbSystem';
          const cOpt = EngineSim.findPartOption(cSlot, p.parts[cSlot]);
          partDesc = `${cOpt ? cOpt.name : 'Vergaser'} (#${p.ecu.carb.mainJet} HD)`;
        } else if (meta.key === 'fuelSystem' && isDiesel) {
          const dpOpt = EngineSim.findPartOption('dieselPump', p.parts.dieselPump);
          const injOpt = EngineSim.findPartOption('injectors', p.parts.injectors);
          partDesc = dpOpt && injOpt ? `${dpOpt.name} • ${injOpt.badge}` : dpOpt ? dpOpt.name : '-';
        } else {
          const opt = EngineSim.findPartOption(meta.slot, p.parts[meta.slot]);
          partDesc = opt ? opt.name : '-';
        }
        const barColor = val < 35 ? '#ef4444' : val < 75 ? '#f59e0b' : '#22c55e';

        let row = needRebuild ? null : this.obdHealthGrid.querySelector(`.obd-part-row[data-subsys="${meta.key}"]`);
        if (!row) {
          row = document.createElement('div');
          row.className = 'obd-part-row';
          row.dataset.subsys = meta.key;
          row.innerHTML = `
            <div class="obd-part-head">
              <div>
                <strong class="obd-sub-name" style="font-size:12px;"></strong>
                <div class="obd-sub-part"></div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <strong class="obd-sub-val" style="font-family:monospace;"></strong>
                <button type="button" class="btn btn-secondary btn-sm obd-fix-btn" data-fix="${meta.key}">Reparieren</button>
              </div>
            </div>
            <div class="obd-health-bar">
              <div class="obd-health-fill"></div>
            </div>
          `;
          const fixBtn = row.querySelector('[data-fix]');
          if (fixBtn) {
            fixBtn.addEventListener('click', () => {
              p.repairSubsystem(fixBtn.dataset.fix);
              p.obd.evaluate(p, 0.1);
              this.renderAll();
              if (this.callbacks.onStateChanged) this.callbacks.onStateChanged();
            });
          }
          this.obdHealthGrid.appendChild(row);
        }
        const nameEl = row.querySelector('.obd-sub-name');
        const partEl = row.querySelector('.obd-sub-part');
        const valEl = row.querySelector('.obd-sub-val');
        const fixBtn = row.querySelector('.obd-fix-btn');
        const fillEl = row.querySelector('.obd-health-fill');
        if (nameEl && nameEl.textContent !== dispName) nameEl.textContent = dispName;
        const partTxt = `Verbaut: ${partDesc}`;
        if (partEl && partEl.textContent !== partTxt) partEl.textContent = partTxt;
        if (valEl) {
          valEl.textContent = `${val} %`;
          valEl.style.color = barColor;
        }
        if (fixBtn) {
          fixBtn.style.display = val < 100 ? '' : 'none';
        }
        if (fillEl) {
          fillEl.style.width = `${val}%`;
          fillEl.style.background = barColor;
        }
      }
    }

    updateLive() {
      this.syncMilBadges();
      this.renderReadinessAndPids();
      this.renderDtcPanel();
      this.renderHealth();
    }
  }

  EngineSim.EngineOBD2 = EngineOBD2;
  EngineSim.EngineOBDController = EngineOBDController;
})(window);
