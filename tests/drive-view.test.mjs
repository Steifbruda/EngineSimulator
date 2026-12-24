import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../js/vendor/three/three.module.min.js';
import { EngineSim, preset } from './helpers.mjs';
import { Drive3DView } from '../js/drive3d/drive3d-view.js';
import { DriveControls } from '../js/drive3d/controls.js';
import { RunTimer } from '../js/drive3d/run-timer.js';

// Ansicht ohne WebGL: nur der Umgang mit der Simulation
function view() {
  const none = { dispose() {} };
  return Object.assign(Object.create(Drive3DView.prototype), {
    controls: new DriveControls(), timer: new RunTimer(), effects: { clear() {} }, orbit: none, env: none, renderer: none,
    sun: { shadow: none }, scene: new THREE.Scene(), engine: null, _placeCar() {}
  });
}

test('eine Fahrt beginnt stehend im Leerlauf und beendet einen laufenden Prüfstandslauf', () => {
  const physics = new EngineSim.EnginePhysics(preset('i4-sport'));
  physics.startDynoSweep();
  Object.assign(physics, { vehicleSpeedMs: 30, gear: 4 });
  view().resetRun(physics);
  assert.deepEqual([physics.dynoSweep.active, physics.vehicleSpeedMs, physics.gear], [false, 0, 0]);
});

test('Verlassen gibt Pedale, Launch Control und Fahrwiderstand frei', () => {
  const physics = new EngineSim.EnginePhysics(preset('i4-sport'));
  const v = view();
  for (const name of ['brake', 'launch', 'throttle']) v.controls.press(name, 'test');
  v.applyInput(physics);
  physics.extraDragN = 500;
  assert.ok(physics.driveMode && physics.brakePedal === 1);
  v.dispose(physics);
  assert.deepEqual(
    [physics.driveMode, physics.extraDragN, physics.brakePedal, physics.clutchPedal, physics.ecu.launchControl.activeHold],
    [false, 0, 0, 0, false]
  );
});
