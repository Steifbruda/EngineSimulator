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
  const ctx = { Math, Float32Array, Array, Number, Boolean, Object, console, globalThis: {} };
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
