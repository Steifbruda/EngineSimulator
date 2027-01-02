import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { EngineSim, preset } from './helpers.mjs';
import { Engine3DView } from '../js/engine3d/engine3d-view.js';
import { Track } from '../js/drive3d/track.js';
import { VEHICLES, getVehicleById } from '../js/drive3d/vehicle-catalog.js';

function loadEngineDSP() {
  const src = readFileSync(new URL('../js/audio-dsp.js', import.meta.url), 'utf8');
  const ctx = { Math, Float32Array, Uint8Array, Array, Number, Boolean, Object, console, globalThis: {} };
  ctx.globalThis = ctx;
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'js/audio-dsp.js' });
  return ctx.EngineAudioDSP;
}

test('EnginePhysics berechnet realistischen Öldruck (0 im Stand, Anstieg mit RPM, Trockensumpf-Bonus)', () => {
  const p = preset('i4-sport');
  const phys = new EngineSim.EnginePhysics(p);
  assert.equal(phys.oilPressureBar, 0);

  phys.setIgnition(true);
  phys.rpm = p.idleRpm;
  phys.omega = (p.idleRpm * Math.PI) / 30;
  for (let i = 0; i < 60; i++) phys.step(0.02);
  const idlePress = phys.oilPressureBar;
  assert.ok(idlePress > 0.8 && idlePress < 4.0, `Leerlauf-Öldruck unplausibel: ${idlePress}`);

  phys.rpm = 6500;
  phys.omega = (6500 * Math.PI) / 30;
  for (let i = 0; i < 60; i++) phys.step(0.02);
  const highPress = phys.oilPressureBar;
  assert.ok(highPress > idlePress + 0.8, `Öldruck sollte bei hoher RPM steigen (${idlePress} -> ${highPress})`);

  // Trockensumpf liefert höheren Öldruck
  const dry = new EngineSim.EnginePhysics(p);
  dry.equipPart('oilSystem', 'oil_drysump');
  dry.setIgnition(true);
  dry.rpm = 6500;
  dry.omega = (6500 * Math.PI) / 30;
  dry.oilTempC = phys.oilTempC;
  for (let i = 0; i < 60; i++) dry.step(0.02);
  assert.ok(dry.oilPressureBar > highPress * 1.05, 'Trockensumpf erhöht Öldruck');
});

test('EngineDSP erzeugt Reifenquietschen und Fahrtwind im Drive3D-Modus ohne NaN', () => {
  const EngineDSP = loadEngineDSP();
  const dsp = new EngineDSP(48000);
  const run = (params) => {
    dsp.updateParams({
      rpm: 0,
      ignitionOn: false,
      starterActive: false,
      throttle: 0,
      ...params
    });
    const out = new Float32Array(2048);
    dsp.processBlock(out, 1.0);
    let energy = 0;
    for (let i = 0; i < out.length; i++) {
      assert.ok(Number.isFinite(out[i]), `NaN/Inf an Sample ${i}`);
      energy += out[i] * out[i];
    }
    return Math.sqrt(energy / out.length);
  };

  const silentRms = run({ driveMode: false, tireSlip: 0.9, vehicleSpeedKmh: 240 });
  assert.equal(silentRms, 0, 'Ohne driveMode kein Reifen-/Windgeräusch');

  const tireRms = run({ driveMode: true, tireSlip: 0.9, driveSurface: 'asphalt', vehicleSpeedKmh: 60 });
  assert.ok(tireRms > 0.002, `Reifenquietschen sollte hörbar sein (rms=${tireRms})`);

  const grassRms = run({ driveMode: true, tireSlip: 0.85, driveSurface: 'grass', vehicleSpeedKmh: 50 });
  assert.ok(grassRms > 0.002, `Schotter/Gras-Rauschen sollte hörbar sein (rms=${grassRms})`);

  const windRms = run({ driveMode: true, tireSlip: 0, driveSurface: 'asphalt', vehicleSpeedKmh: 260 });
  assert.ok(windRms > 0.001, `Fahrtwind sollte bei 260 km/h hörbar sein (rms=${windRms})`);
});

test('Engine3DView.setAutoRotate setzt controls.autoRotate korrekt', () => {
  const v = Object.create(Engine3DView.prototype);
  v.controls = { autoRotate: false, autoRotateSpeed: 0 };
  v.setAutoRotate(true);
  assert.equal(v.autoRotate, true);
  assert.equal(v.controls.autoRotate, true);
  assert.ok(v.controls.autoRotateSpeed > 0);
  v.setAutoRotate(false);
  assert.equal(v.autoRotate, false);
  assert.equal(v.controls.autoRotate, false);
});

test('Track liefert gültige Punkte für die Live-Minimap', () => {
  const track = new Track();
  assert.ok(Array.isArray(track.points) && track.points.length > 50);
  for (const p of track.points) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z));
  }
});

test('Kein Phantom-Klopfen ohne Kraftstoff oder bei 0 U/min & E85/Methanol Düsen-Skalierung', () => {
  const p = preset('v8-crossplane');
  const physics = new EngineSim.EnginePhysics(p);
  physics.ignitionOn = true;
  physics.fuelEnabled = false;
  physics.rpm = 0;
  physics.throttle = 1;
  physics.effectiveThrottle = 1;
  physics.step(0.5);
  assert.equal(physics.knockCount, 0, 'Kein Klopfen bei 0 U/min ohne Kraftstoff');

  const gas = EngineSim.computeEngineAnalysis(preset('i4-sport'), { powerPs: 400, boostBar: 1.5, fuelType: 'gasoline', stoichAfr: 14.7 });
  const meth = EngineSim.computeEngineAnalysis(preset('i4-sport'), { powerPs: 400, boostBar: 1.5, fuelType: 'methanol', stoichAfr: 6.4 });
  assert.ok(meth.perInjCcMin > gas.perInjCcMin * 1.8, `Methanol braucht deutlich größere Düsen (gas=${gas.perInjCcMin}, meth=${meth.perInjCcMin})`);
});

test('2-Takt Motoren mit >4 Zylindern drehen in Gang 1–3 sauber hoch (Cockpit & Drive3D)', () => {
  const cases = [
    ['2t-250-single', [5, 6, 8, 10, 12]],
    ['2t-750-triple', [5, 6, 8, 10, 12]],
    ['2t-500-v4-gp', [5, 6, 8, 10, 12]]
  ];

  for (const [baseId, cylList] of cases) {
    const base = preset(baseId);
    for (const cyls of cylList) {
      for (const scaled of [true, false]) {
        const p = JSON.parse(JSON.stringify(base));
        p.id = `custom-${baseId}-${cyls}-${scaled ? 'scaled' : 'legacy'}`;
        p.isCustom = true;
        p.isTwoStroke = true;
        p.cylinders = cyls;
        if (scaled) {
          p.peakTorqueNm = Math.round(base.peakTorqueNm * (cyls / base.cylinders));
          p.flywheelInertia = Number((base.flywheelInertia * Math.pow(cyls / base.cylinders, 0.55)).toFixed(3));
        }

        // Cockpit-Modus
        const phys = new EngineSim.EnginePhysics(p);
        phys.setIgnition(true);
        phys.rpm = p.idleRpm;
        phys.omega = (p.idleRpm * Math.PI) / 30;
        phys.throttleInput = 1.0;
        for (const gear of [1, 2, 3]) {
          phys.vehicleSpeedMs = 0;
          phys.vehicleSpeedKmh = 0;
          phys.rpm = p.idleRpm;
          phys.omega = (p.idleRpm * Math.PI) / 30;
          phys.gear = gear;
          phys.clutchEngagement = 1.0;
          for (let i = 0; i < 300; i++) phys.step(1 / 60);
          const minRpm = p.idleRpm * 1.8;
          assert.ok(
            phys.rpm > minRpm,
            `${p.id} Gang ${gear} Cockpit dreht nicht hoch: ${Math.round(phys.rpm)} <= ${Math.round(minRpm)}`
          );
          if (gear === 1 && scaled) {
            assert.ok(
              phys.vehicleSpeedKmh > 45,
              `${p.id} Gang 1 Cockpit zu langsam: ${phys.vehicleSpeedKmh.toFixed(1)} km/h`
            );
          }
        }

        // Drive3D-Modus (schweres PKW-Chassis)
        if (scaled) {
          const d3 = new EngineSim.EnginePhysics(p);
          d3.driveMode = true;
          d3.vehicleMassOverrideKg = 1480;
          d3.setIgnition(true);
          d3.rpm = p.idleRpm;
          d3.omega = (p.idleRpm * Math.PI) / 30;
          d3.throttleInput = 1.0;
          for (const gear of [1, 2, 3]) {
            d3.vehicleSpeedMs = 0;
            d3.vehicleSpeedKmh = 0;
            d3.rpm = p.idleRpm;
            d3.omega = (p.idleRpm * Math.PI) / 30;
            d3.gear = gear;
            d3.clutchEngagement = 1.0;
            for (let i = 0; i < 300; i++) d3.step(1 / 60);
            const minRpm = p.idleRpm * 1.8;
            assert.ok(
              d3.rpm > minRpm,
              `${p.id} Gang ${gear} Drive3D (1480 kg) dreht nicht hoch: ${Math.round(d3.rpm)} <= ${Math.round(minRpm)}`
            );
          }
        }
      }
    }
  }
});

test('2-Takt Getriebe- und Turbo-Vergaser-Defaults sowie twostroke_triple Angebote', () => {
  // Serien-2T behalten ihre Seriengetriebe
  assert.equal(EngineSim.getDefaultPartsForPreset(preset('2t-750-triple')).transmission, 'moto_6');
  assert.equal(EngineSim.getDefaultPartsForPreset(preset('2t-250-single')).transmission, 'moto_5');
  assert.equal(EngineSim.getDefaultPartsForPreset(preset('2t-500-v4-gp')).transmission, 'moto_6');

  // Großvolumige Custom-2T (>1.25 L) erhalten manual_6
  const big2T = { ...preset('2t-250-single'), id: 'custom-big-2t', isCustom: true, cylinders: 6 };
  const bigParts = EngineSim.getDefaultPartsForPreset(big2T);
  assert.equal(bigParts.transmission, 'manual_6');

  // Turbo-2T startet mit druckfestem Blow-Through-Vergaser
  const turbo2T = { ...big2T, aspiration: 'turbo', maxBoostBar: 1.2 };
  const turboParts = EngineSim.getDefaultPartsForPreset(turbo2T);
  assert.equal(turboParts.twoStrokeCarb, '2t_carb_blowthrough');

  // twostroke_triple darf PKW-Getriebe (manual_6, dct_7) wählen
  const transSlot = EngineSim.PART_CATEGORIES.flatMap((c) => c.slots).find((s) => s.slotId === 'transmission');
  const offeredIds = transSlot.options
    .filter((o) => EngineSim.isOptionCompatible('transmission', o, big2T, bigParts))
    .map((o) => o.id);
  assert.ok(offeredIds.includes('manual_6'), 'manual_6 muss für twostroke_triple angeboten werden');
  assert.ok(offeredIds.includes('dct_7'), 'dct_7 muss für twostroke_triple angeboten werden');
  assert.ok(offeredIds.includes('moto_6'), 'moto_6 muss für twostroke_triple erhalten bleiben');
});

test('Eigene Motoren werden erst nach erfolgreichem Schreiben hinzugefügt oder entfernt', () => {
  let stored = null;
  let full = true;
  const localStorage = {
    getItem: () => stored,
    setItem(key, value) {
      if (full) throw new Error('QuotaExceededError');
      stored = value;
    }
  };
  const win = { localStorage, EngineSim: { PRESETS: [] } };
  win.window = win;
  vm.runInNewContext(readFileSync(new URL('../js/builder.js', import.meta.url), 'utf8'), win);
  const Builder = win.EngineSim.CustomEngineBuilder;
  const builder = Object.create(Builder.prototype);
  const preset = { id: 'custom-test', cylinders: 4, boreMm: 86, strokeMm: 86 };

  assert.equal(builder._saveCustomEngine(preset), false);
  assert.equal(win.EngineSim.PRESETS.length, 0);
  full = false;
  assert.equal(builder._saveCustomEngine(preset), true);
  full = true;
  assert.equal(Builder.removeSavedEngine(preset.id), false);
  assert.equal(win.EngineSim.PRESETS[0], preset);
  assert.equal(Builder.loadSavedEngines()[0].id, preset.id);
  full = false;
  assert.equal(Builder.removeSavedEngine(preset.id), true);
  assert.equal(win.EngineSim.PRESETS.length, 0);
  assert.equal(Builder.loadSavedEngines().length, 0);
});

test('CustomEngineBuilder._scaleWithCylinders skaliert Drehmoment und Schwungradmasse', () => {
  const src = readFileSync(new URL('../js/builder.js', import.meta.url), 'utf8');
  const win = { console, Math, localStorage: { getItem: () => null, setItem: () => {} }, document: { getElementById: () => null } };
  win.window = win;
  const ctx = vm.createContext(win);
  vm.runInContext(src, ctx, { filename: 'js/builder.js' });

  const b = Object.create(win.EngineSim.CustomEngineBuilder.prototype);
  b.draft = { peakTorqueNm: 40, flywheelInertia: 0.045 };
  b._scaleWithCylinders(1, 6);
  assert.equal(b.draft.peakTorqueNm, 240);
  assert.ok(
    Math.abs(b.draft.flywheelInertia - Number((0.045 * Math.pow(6, 0.55)).toFixed(3))) < 1e-6,
    `Unerwartete Trägheit: ${b.draft.flywheelInertia}`
  );

  // Zurück auf 1 Zylinder skaliert symmetrisch herunter
  b._scaleWithCylinders(6, 1);
  assert.equal(b.draft.peakTorqueNm, 40);
  // Keine Änderung bei gleicher Zylinderzahl
  b._scaleWithCylinders(1, 1);
  assert.equal(b.draft.peakTorqueNm, 40);
});

test('Hochdrehzahl-, Sport- und Schwerlast-Swaps beschleunigen sauber ohne Anfahr-Blockade', () => {
  const highRevIds = [
    'i4-1000-superbike',
    'v2-90-ltwin',
    '2t-500-v4-gp',
    'v10-30-f1',
    'v12-35-f1',
    'honda-f20c',
    'i4-16-vtec',
    'wankel-13b'
  ];

  // F1 & Superbike Seriengetriebe
  assert.equal(EngineSim.getDefaultPartsForPreset(preset('v10-30-f1')).transmission, 'seq_7_f1');
  assert.equal(EngineSim.getDefaultPartsForPreset(preset('v12-35-f1')).transmission, 'seq_7_f1');
  assert.equal(EngineSim.getDefaultPartsForPreset(preset('i4-1000-superbike')).transmission, 'moto_6');
  assert.equal(EngineSim.getDefaultPartsForPreset(preset('v2-90-ltwin')).transmission, 'moto_6');

  // Alle VEHICLES haben vollständige Fahrphysik-Profile
  for (const v of VEHICLES) {
    assert.ok(v.wheelRadius > 0.15 && v.wheelRadius < 0.9, `${v.id}: ungültiger Radradius ${v.wheelRadius}`);
    assert.ok(v.aeroCdA > 0.15 && v.aeroCdA < 2.5, `${v.id}: ungültiger CdA ${v.aeroCdA}`);
    assert.ok(v.rollingResN > 10 && v.rollingResN < 900, `${v.id}: ungültiger Rollwiderstand ${v.rollingResN}`);
    assert.ok(v.tireMu > 0.8 && v.tireMu < 1.8, `${v.id}: ungültiger Reibwert ${v.tireMu}`);
    assert.ok(v.downforceK >= 0 && v.downforceK < 2.5, `${v.id}: ungültiger Abtrieb ${v.downforceK}`);
  }

  const runPull = (id, vehicleOverride, seconds = 5) => {
    const p = preset(id);
    const phys = new EngineSim.EnginePhysics(p);
    phys.damageEnabled = false;
    phys.autoShift = true;
    if (vehicleOverride) {
      phys.driveMode = true;
      phys.vehicleOverride = {
        massKg: vehicleOverride.fallbackMassKg,
        wheelRadius: vehicleOverride.wheelRadius,
        aeroCdA: vehicleOverride.aeroCdA,
        rollingResN: vehicleOverride.rollingResN,
        tireMu: vehicleOverride.tireMu,
        downforceK: vehicleOverride.downforceK
      };
    }
    phys.setIgnition(true);
    phys.rpm = p.idleRpm;
    phys.omega = (p.idleRpm * Math.PI) / 30;
    phys.requestShift(1);
    phys.throttleInput = 1.0;
    let maxGear = 1;
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i++) {
      phys.step(1 / 60);
      if (phys.gear > maxGear) maxGear = phys.gear;
    }
    return { kmh: phys.vehicleSpeedKmh, rpm: phys.rpm, maxGear };
  };

  // Hochdrehzahl-Motoren im eigenen Fahrzeug & im 1420 kg Sportwagen
  const sport = getVehicleById('sportwagen');
  for (const id of highRevIds) {
    const own = runPull(id, null, 5);
    assert.ok(own.kmh >= 62, `${id} (eigenes Fahrzeug) zu langsam nach 5s: ${own.kmh.toFixed(1)} km/h`);

    const inSport5 = runPull(id, sport, 5);
    const inSport10 = runPull(id, sport, 10);
    assert.ok(inSport5.kmh >= 48, `${id} (Sportwagen 1420 kg) zu langsam nach 5s: ${inSport5.kmh.toFixed(1)} km/h`);
    assert.ok(inSport10.kmh >= 100, `${id} (Sportwagen 1420 kg) zu langsam nach 10s: ${inSport10.kmh.toFixed(1)} km/h`);
  }

  // F1 V10 nutzt >=4 Gänge in 10s und erreicht >=180 km/h in 5s
  const f1_5 = runPull('v10-30-f1', null, 5);
  const f1_10 = runPull('v10-30-f1', null, 10);
  assert.ok(f1_5.kmh >= 180, `v10-30-f1 nach 5s zu langsam: ${f1_5.kmh.toFixed(1)} km/h`);
  assert.ok(f1_10.maxGear >= 4, `v10-30-f1 nutzt zu wenig Gänge in 10s: ${f1_10.maxGear}`);

  // Schwere Fahrzeuge (Monstertruck 3400 kg / 0.62 m & LKW 7500 kg / 0.50 m)
  const monster = getVehicleById('monstertruck');
  const truck = getVehicleById('lkw');
  for (const id of ['toyota-2jz-gte', 'v10-30-f1']) {
    const inMt10 = runPull(id, monster, 10);
    assert.ok(inMt10.kmh >= 70, `${id} (Monstertruck) zu langsam nach 10s: ${inMt10.kmh.toFixed(1)} km/h`);
  }
  const bikeMt10 = runPull('i4-1000-superbike', monster, 10);
  assert.ok(bikeMt10.kmh >= 35, `i4-1000-superbike (Monstertruck) zu langsam nach 10s: ${bikeMt10.kmh.toFixed(1)} km/h`);
  for (const id of ['toyota-2jz-gte', 'v10-30-f1']) {
    const inLkw10 = runPull(id, truck, 10);
    assert.ok(inLkw10.kmh >= 50, `${id} (LKW) zu langsam nach 10s: ${inLkw10.kmh.toFixed(1)} km/h`);
  }
});

test('ECU-Strategie-Menü verhindert Abschneiden durch responsive Grids und min-width: 0', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.strategy-cards\s*\{[^}]*repeat\(auto-fit,\s*minmax\(min\(/);
  assert.match(css, /\.strategy-card\s*\{[^}]*min-width:\s*0/);
  assert.match(css, /\.ecu-strategies-panel\s*\{[^}]*min-width:\s*0/);
  assert.match(css, /\.ecu-select\s*\{[^}]*max-width:\s*100%/);
});

function buildDspParamsFromPhysics(physics) {
  const p = physics.preset;
  const hw = physics.hw;
  return {
    rpm: physics.rpm,
    idleRpm: (physics.ecu && physics.ecu.idleRpm) || p.idleRpm || 800,
    timeScale: 1.0,
    throttle: physics.effectiveThrottle,
    ignitionOn: true,
    starterActive: false,
    limiterCut: false,
    dieselPopcornActive: false,
    turboSpool: physics.turboSpool,
    bovPulse: physics.bovPulse,
    bovBoostBar: physics.bovBoostBar || 0,
    backfirePulse: 0,
    wastegateOpen: physics.wastegateOpen,
    screamerPipe: hw.screamerPipe || 0,
    compressorFlutter: hw.compressorFlutter || 0,
    superWhine: hw.superWhine || 0,
    intakeGain: hw.intakeGain || 0.5,
    itbRasp: hw.itbRasp || 0,
    knockLevel: 0,
    gearWhine: 0,
    vehicleSpeedKmh: 0,
    inGear: false,
    driveMode: false,
    tireSlip: 0,
    driveSurface: 'asphalt',
    redlineRpm: physics.ecu.revLimiterRpm,
    exhaustOpenness: hw.exhaustOpenness,
    crackleIntensity: 0,
    cylinders: p.cylinders,
    cycleDeg: physics.getCycleDegrees(),
    firingOffsetsDeg: p.firingOffsetsDeg,
    bankIndices: p.bankIndices,
    bankPhaseOffsetMs: p.bankPhaseOffsetMs,
    isRotary: p.type === 'rotary',
    rotaryBrap: p.type === 'rotary' ? 0.55 : 0,
    isTwoStroke: Boolean(p.isTwoStroke),
    isDiesel: p.fuelType === 'diesel',
    exhaustResonanceHz: p.soundProfile.exhaustResonanceHz,
    bassGain: hw.exhaustBass,
    rasp: hw.exhaustRasp,
    mechanicalNoise: p.soundProfile.mechanicalNoise + (hw.mechNoiseBonus || 0),
    turboWhistle: hw.turboWhistle || 0,
    engineType: p.type || 'inline',
    isWEngine: Boolean(p.isWEngine),
    displacementL: Number(physics.getDisplacementLiters()) || 2.0,
    boreStrokeRatio: (p.boreMm || 86) / Math.max(10, p.strokeMm || 86),
    camOverlap: hw.camOverlap || 0.3,
    vtecActive: Boolean(physics.vtecActive),
    hasTurbo: Boolean(hw.hasTurbo),
    boostBar: Math.max(0, physics.boostBar || 0),
    turboSize: hw.hasTurbo ? Math.max(0.35, Math.min(2.0, (hw.turboMaxBoostBar || hw.hardwareMaxBoostBar || 1.2) / 1.45)) : 0,
    wastegateId: hw.wastegateId || 'internal_recirc',
    midpipeId: hw.midpipeId || 'mid_stock',
    mufflerId: hw.mufflerId || 'muf_stock',
    headerId: hw.headerId || 'hdr_cast',
    manifoldPressureBar: physics.manifoldPressureBar || 1.0,
    isCarbureted: Boolean(hw.isCarbureted),
    valvetrainKind: hw.valvetrainKind || 'dohc',
    presetId: p.id || ''
  };
}

function bandEnergyRatio(samples, sr, lowCutHz, highCutHz) {
  let total = 0;
  let band = 0;
  // Simple 1-pole LP / HP energy split (fast & deterministic)
  const aLow = 1 - Math.exp((-2 * Math.PI * lowCutHz) / sr);
  const aHigh = 1 - Math.exp((-2 * Math.PI * highCutHz) / sr);
  let lpLow = 0;
  let lpHigh = 0;
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i];
    total += x * x;
    lpLow += aLow * (x - lpLow);
    lpHigh += aHigh * (x - lpHigh);
    const v = lowCutHz === 0 ? lpHigh : highCutHz >= sr * 0.45 ? x - lpLow : lpHigh - lpLow;
    band += v * v;
  }
  return total > 1e-9 ? band / total : 0;
}

test('AudioDSP erzeugt unterschiedliche, stabile Stereo-Klangprofile je Motorarchitektur', () => {
  const EngineDSP = loadEngineDSP();
  const sr = 48000;
  const ids = [
    'v8-crossplane',
    'v10-30-f1',
    'i5-turbo',
    'bmw-s54b32',
    'boxer-4',
    'wankel-13b',
    '2t-250-single',
    'tdi-19-pd',
    'radial-9'
  ];
  const stats = {};

  for (const id of ids) {
    const phys = new EngineSim.EnginePhysics(preset(id));
    phys.setIgnition(true);
    phys.rpm = Math.round(phys.preset.redlineRpm * 0.55);
    phys.omega = (phys.rpm * Math.PI) / 30;
    phys.effectiveThrottle = 0.85;
    phys.turboSpool = phys.hw.hasTurbo ? 0.8 : 0;
    phys.boostBar = phys.hw.hasTurbo ? 1.1 : 0;

    const dsp = new EngineDSP(sr);
    dsp.updateParams(buildDspParamsFromPhysics(phys));

    const left = new Float32Array(128 * 188);
    const right = new Float32Array(128 * 188);
    const blkL = new Float32Array(128);
    const blkR = new Float32Array(128);
    for (let pos = 0; pos < left.length; pos += 128) {
      dsp.processBlock(blkL, 0.85, blkR);
      left.set(blkL, pos);
      right.set(blkR, pos);
    }

    let sum = 0;
    let sq = 0;
    let diffSq = 0;
    for (let i = 0; i < left.length; i++) {
      const l = left[i];
      const r = right[i];
      assert.ok(Number.isFinite(l) && Number.isFinite(r), `${id}: NaN/Inf bei Sample ${i}`);
      assert.ok(Math.abs(l) <= 1.001 && Math.abs(r) <= 1.001, `${id}: Peak > 1.0`);
      sum += l;
      sq += l * l;
      const d = l - r;
      diffSq += d * d;
    }
    const rms = Math.sqrt(sq / left.length);
    const mean = sum / left.length;
    const stereoDiff = Math.sqrt(diffSq / left.length);
    assert.ok(rms > 0.03, `${id}: RMS zu leise (${rms})`);
    assert.ok(Math.abs(mean) < 0.025, `${id}: DC-Offset zu hoch (${mean})`);

    stats[id] = {
      rms,
      stereoDiff,
      lowRatio: bandEnergyRatio(left, sr, 0, 250),
      hiRatio: bandEnergyRatio(left, sr, 1000, sr * 0.48)
    };
  }

  // Spektrale Differenzierung zwischen Architekturen
  assert.ok(
    stats['v8-crossplane'].lowRatio > stats['v10-30-f1'].lowRatio + 0.08,
    `V8 sollte mehr Tiefton als F1-V10 haben (V8=${stats['v8-crossplane'].lowRatio.toFixed(3)}, V10=${stats['v10-30-f1'].lowRatio.toFixed(3)})`
  );
  assert.ok(
    stats['radial-9'].lowRatio > stats['2t-250-single'].lowRatio + 0.2,
    `Radial-9 sollte deutlich mehr Tiefton als 2T haben (Rad9=${stats['radial-9'].lowRatio.toFixed(3)}, 2T=${stats['2t-250-single'].lowRatio.toFixed(3)})`
  );
  assert.ok(
    stats['tdi-19-pd'].hiRatio > 0.10 && stats['tdi-19-pd'].hiRatio > stats['v8-crossplane'].hiRatio,
    `TDI-19-PD sollte deutliche Turbo-/PD-Nagel-Hochtonanteile haben (TDI=${stats['tdi-19-pd'].hiRatio.toFixed(3)}, V8=${stats['v8-crossplane'].hiRatio.toFixed(3)})`
  );
  assert.ok(
    stats['2t-250-single'].lowRatio < 0.22,
    `2-Takter sollte bei hoher Drehzahl keinen matschigen Sub-Bass haben (${stats['2t-250-single'].lowRatio.toFixed(3)})`
  );
  assert.ok(
    stats['v10-30-f1'].hiRatio > stats['v8-crossplane'].hiRatio + 0.08,
    `F1-V10 sollte mehr Hochton als Crossplane-V8 haben (V10=${stats['v10-30-f1'].hiRatio.toFixed(3)}, V8=${stats['v8-crossplane'].hiRatio.toFixed(3)})`
  );

  // Echte Stereo-Kanaltrennung für V-/Boxer-Motoren
  assert.ok(stats['v8-crossplane'].stereoDiff > 0.01, `V8 Stereo-Diff zu gering: ${stats['v8-crossplane'].stereoDiff}`);
  assert.ok(stats['boxer-4'].stereoDiff > 0.01, `Boxer-4 Stereo-Diff zu gering: ${stats['boxer-4'].stereoDiff}`);
});

test('AudioDSP Turbo-Flutter (STU-TU-TU) und BOV-Charakteristiken sind klar unterscheidbar', () => {
  const EngineDSP = loadEngineDSP();
  const sr = 48000;

  const renderRelease = (wastegateId, flutterVal, boostBar = 1.6) => {
    const dsp = new EngineDSP(sr);
    dsp.updateParams({
      rpm: 0,
      ignitionOn: false,
      starterActive: false,
      hasTurbo: true,
      turboSize: 1.0,
      intakeGain: 0.95,
      wastegateId,
      compressorFlutter: flutterVal,
      bovBoostBar: boostBar,
      bovPulse: 0.95
    });
    const len = Math.round(sr * 0.65);
    const out = new Float32Array(len);
    const blk = new Float32Array(128);
    for (let pos = 0; pos < len; pos += 128) {
      if (pos > 0) dsp.updateParams({ bovPulse: 0 });
      const take = Math.min(128, len - pos);
      const view = take === 128 ? blk : blk.subarray(0, take);
      dsp.processBlock(view, 0.9);
      out.set(view, pos);
    }
    for (let i = 0; i < out.length; i++) {
      assert.ok(Number.isFinite(out[i]), `${wastegateId}: NaN/Inf bei Sample ${i}`);
    }
    return out;
  };

  const flutter = renderRelease('turbo_flutter', 1.0, 1.6);
  const openBov = renderRelease('open_bov', 0.0, 1.6);
  const recirc = renderRelease('internal_recirc', 0.0, 1.6);
  const screamer = renderRelease('external_screamer', 0.35, 1.6);

  // Zähle deutliche Flutter-Peaks über 10-ms-Fenster
  const win = Math.round(sr * 0.01);
  const envOf = (arr) => {
    const e = [];
    for (let i = 0; i + win <= arr.length; i += win) {
      let sq = 0;
      for (let j = 0; j < win; j++) sq += arr[i + j] * arr[i + j];
      e.push(Math.sqrt(sq / win));
    }
    return e;
  };

  const flutEnv = envOf(flutter);
  let peaks = 0;
  for (let i = 1; i < flutEnv.length - 1; i++) {
    if (flutEnv[i] > 0.06 && flutEnv[i] > flutEnv[i - 1] && flutEnv[i] > flutEnv[i + 1]) {
      peaks++;
    }
  }
  assert.ok(peaks >= 4, `Turbo-Flutter sollte >=4 deutliche Chop-Peaks erzeugen (gefunden: ${peaks})`);

  // Modulations-Tiefe (Jitter/Chop) von Flutter > glattem Open-BOV
  const modDepth = (env) => {
    let diff = 0;
    let sum = 0;
    for (let i = 1; i < env.length; i++) {
      diff += Math.abs(env[i] - env[i - 1]);
      sum += env[i];
    }
    return sum > 1e-6 ? diff / sum : 0;
  };
  assert.ok(
    modDepth(flutEnv) > modDepth(envOf(openBov)) * 1.35,
    `Flutter muss stärker moduliert sein als Open-BOV (flut=${modDepth(flutEnv).toFixed(3)}, bov=${modDepth(envOf(openBov)).toFixed(3)})`
  );

  // Open-BOV hat mehr Hochton-Energie als internes Schubumluftventil
  const openHi = bandEnergyRatio(openBov, sr, 2000, sr * 0.48);
  const recircHi = bandEnergyRatio(recirc, sr, 2000, sr * 0.48);
  const openRms = Math.sqrt(openBov.reduce((a, b) => a + b * b, 0) / openBov.length);
  const recircRms = Math.sqrt(recirc.reduce((a, b) => a + b * b, 0) / recirc.length);
  assert.ok(
    openRms > recircRms * 1.35 && openHi >= recircHi * 0.8,
    `Open-BOV sollte deutlich lauter/präsenter sein als Recirc (open=${openRms.toFixed(3)}, recirc=${recircRms.toFixed(3)})`
  );

  const flutPeak = flutter.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  const openPeak = openBov.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  assert.ok(flutPeak < 0.85 && openPeak < 0.85, `Flutter/BOV dürfen nicht clippen (flutPeak=${flutPeak.toFixed(3)}, openPeak=${openPeak.toFixed(3)})`);

  const screamerRms = Math.sqrt(screamer.reduce((a, b) => a + b * b, 0) / screamer.length);
  assert.ok(screamerRms > 0.04, `Screamer-BOV muss deutlich hörbar sein (${screamerRms})`);
});

test('AudioDSP Turbo-Spool ist ausgewogen (kein schrilles Übersteuern)', () => {
  const EngineDSP = loadEngineDSP();
  const sr = 48000;
  const dsp = new EngineDSP(sr);
  dsp.updateParams({
    rpm: 0,
    ignitionOn: false,
    hasTurbo: true,
    turboSpool: 0.95,
    boostBar: 1.6,
    turboWhistle: 0.85,
    throttle: 1.0,
    intakeGain: 0.8
  });
  const blkL = new Float32Array(128);
  const blkR = new Float32Array(128);
  let sumSq = 0;
  let peak = 0;
  let total = 0;
  for (let b = 0; b < 180; b++) {
    dsp.processBlock(blkL, 1.0, blkR);
    for (let i = 0; i < 128; i++) {
      const a = Math.abs(blkL[i]);
      sumSq += blkL[i] * blkL[i];
      if (a > peak) peak = a;
      total++;
    }
  }
  const rms = Math.sqrt(sumSq / total);
  assert.ok(rms >= 0.03 && rms <= 0.14, `Turbo-Spool RMS außerhalb Zielbereich: ${rms.toFixed(3)}`);
  assert.ok(peak < 0.55, `Turbo-Spool Peak zu hoch: ${peak.toFixed(3)}`);
});

test('EnginePhysics liefert bovPulse und bovBoostBar beim Gaswegnehmen unter Ladedruck', () => {
  const phys = new EngineSim.EnginePhysics(preset('toyota-2jz-gte'));
  phys.setIgnition(true);
  phys.rpm = 5200;
  phys.omega = (5200 * Math.PI) / 30;
  phys.throttleInput = 1.0;
  for (let i = 0; i < 90; i++) phys.step(1 / 60);
  assert.ok(phys.boostBar > 0.3, `Ladedruck sollte aufgebaut sein (${phys.boostBar})`);

  phys.throttleInput = 0.0;
  let maxBov = 0;
  let maxBovBoost = 0;
  for (let i = 0; i < 15; i++) {
    phys.step(1 / 60);
    if (phys.bovPulse > maxBov) maxBov = phys.bovPulse;
    if (phys.bovBoostBar > maxBovBoost) maxBovBoost = phys.bovBoostBar;
  }
  assert.ok(maxBov > 0.1, `bovPulse sollte auslösen (${maxBov})`);
  assert.ok(maxBovBoost > 0.15, `bovBoostBar sollte gesetzt sein (${maxBovBoost})`);
});
