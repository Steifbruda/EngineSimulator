import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { EngineSim, preset } from './helpers.mjs';
import { Engine3DView } from '../js/engine3d/engine3d-view.js';
import { Track } from '../js/drive3d/track.js';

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
