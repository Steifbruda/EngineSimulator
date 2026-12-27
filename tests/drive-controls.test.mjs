import test from 'node:test';
import assert from 'node:assert/strict';
import { EngineSim, preset } from './helpers.mjs';
import { DriveControls, applyDriveInput } from '../js/drive3d/controls.js';

const key = (code, extra = {}) => ({ code, target: { tagName: 'BODY' }, preventDefault() {}, stopImmediatePropagation() { this.stopped = true; }, ...extra });

test('Tasten bedienen Gas, Bremse, Lenkung, Kupplung, Handbremse und Launch Control', () => {
  const c = new DriveControls();
  for (const [code, field, value] of [
    ['KeyW', 'throttle', 1], ['ArrowUp', 'throttle', 1], ['KeyS', 'brake', 1], ['ArrowDown', 'brake', 1], ['KeyA', 'steer', 1], ['ArrowLeft', 'steer', 1],
    ['KeyD', 'steer', -1], ['ArrowRight', 'steer', -1], ['KeyC', 'clutch', 1], ['Space', 'handbrake', true], ['KeyL', 'launch', true]
  ]) {
    const e = key(code);
    c.keyDown(e);
    assert.equal(c.state[field], value, code);
    assert.ok(e.stopped, `${code} darf keinen Cockpit-Kurzbefehl auslösen`);
    c.keyUp(key(code));
    assert.ok(!c.state[field], code);
  }
});

test('gleichzeitig links und rechts hebt sich auf, zwei Gas-Tasten lösen erst gemeinsam', () => {
  const c = new DriveControls();
  c.keyDown(key('KeyA'));
  c.keyDown(key('KeyD'));
  assert.equal(c.state.steer, 0);
  c.keyUp(key('KeyD'));
  assert.equal(c.state.steer, 1);
  c.keyDown(key('KeyW'));
  c.keyDown(key('ArrowUp'));
  c.keyUp(key('KeyW'));
  assert.equal(c.state.throttle, 1);
});

test('Launch Control gibt Vollgas', () => {
  const c = new DriveControls();
  c.press('launch', 'touch');
  assert.equal(c.state.throttle, 1);
});

test('Eingabefelder, Strg-Kombinationen und fremde Tasten bleiben unberührt', () => {
  const c = new DriveControls();
  for (const e of [key('KeyW', { target: { tagName: 'INPUT', type: 'text' } }), key('KeyA', { ctrlKey: true }), key('KeyM')]) {
    c.keyDown(e);
    assert.ok(!e.stopped);
  }
  assert.equal(c.state.throttle, 0);
});

test('Tastenwiederholung löst Aktionen nur einmal aus', () => {
  const actions = [];
  const c = new DriveControls((a) => actions.push(a));
  c.keyDown(key('KeyV'));
  c.keyDown(key('KeyV', { repeat: true }));
  assert.deepEqual(actions, ['camera']);
});

test('Finger wirken unabhängig, Loslassen aller Eingaben bei Fokusverlust', () => {
  const c = new DriveControls();
  c.press('throttle', 1);
  c.press('left', 2);
  c.release('left', 2);
  assert.equal(c.state.throttle, 1);
  assert.equal(c.state.steer, 0);
  c.releaseAll();
  assert.equal(c.state.throttle, 0);
});

function drive(physics, seconds, input) {
  const state = { throttle: 0, brake: 0, steer: 0, clutch: 0, handbrake: false, launch: false, reverse: false, ...input };
  for (let i = 0; i < seconds * 60; i++) {
    physics.throttleInput = applyDriveInput(physics, state);
    physics.step(1 / 60);
  }
}
function running(id) {
  const physics = new EngineSim.EnginePhysics(preset(id));
  physics.driveMode = true;
  physics.autoShift = true;
  physics.setIgnition(true);
  physics.triggerStarter(true);
  drive(physics, 2);
  return physics;
}

test('Automatik legt beim Gasgeben den ersten Gang ein und schaltet im Stand zurück', () => {
  const physics = running('i4-sport');
  assert.equal(physics.gear, 0);
  drive(physics, 6, { throttle: 1 });
  assert.ok(physics.gear >= 2, `Gang ${physics.gear}`);
  physics.vehicleSpeedMs = 0;
  drive(physics, 1, { brake: 1 });
  assert.equal(physics.gear, 1);
});

test('Launch Control hält das Auto auf Drehzahl im Stand und gibt es beim Loslassen frei', () => {
  const physics = running('mitsubishi-4g63t');
  drive(physics, 3, { throttle: 1, launch: true });
  assert.ok(physics.vehicleSpeedKmh < 3, `${physics.vehicleSpeedKmh} km/h`);
  assert.ok(physics.rpm > 2500, `${physics.rpm} U/min`);
  drive(physics, 3, { throttle: 1 });
  assert.ok(physics.vehicleSpeedKmh > 40, `${physics.vehicleSpeedKmh} km/h`);
});

test('Rückwärts wählt im Stand den Leerlauf', () => {
  const physics = running('i4-sport');
  physics.requestShift(1);
  drive(physics, 0.5);
  physics.vehicleSpeedMs = 0;
  drive(physics, 0.6, { reverse: true, brake: 1 });
  assert.equal(physics.gear, 0);
});

test('ein Schieberegler mit Fokus blockiert das Fahren nicht, behält aber seine Pfeiltasten', () => {
  const c = new DriveControls();
  const range = { target: { tagName: 'INPUT', type: 'range' } };
  c.keyDown(key('KeyD', range));
  assert.equal(c.state.steer, -1);
  const arrow = key('ArrowLeft', range);
  c.keyDown(arrow);
  assert.equal(c.state.steer, -1);
  assert.ok(!arrow.stopped);
  c.keyDown(key('KeyW', { target: { tagName: 'INPUT', type: 'text' } }));
  assert.equal(c.state.throttle, 0);
});

test('Aktionen lösen einmal aus, abgeschaltete Kurzbefehle wirken nicht', () => {
  const actions = [];
  let on = true;
  const c = new DriveControls((name) => actions.push(name), () => on);
  for (const code of ['KeyV', 'KeyH', 'KeyT', 'KeyF', 'Backspace']) c.keyDown(key(code));
  c.keyDown(key('KeyV', { repeat: true }));
  assert.deepEqual(actions, ['camera', 'hood', 'auto', 'esp', 'reset']);
  c.keyDown(key('Space', { target: { tagName: 'BUTTON' } }));
  assert.equal(c.state.handbrake, false);
  c.keyDown(key('KeyX'));
  assert.ok(c.state.reverse);
  on = false;
  c.keyDown(key('KeyW'));
  c.keyDown(key('KeyV'));
  assert.equal(c.state.throttle, 0);
  assert.equal(actions.length, 5);
});

test('ohne Automatik wählt die Testfahrt keinen Gang', () => {
  const physics = running('i4-sport');
  physics.autoShift = false;
  drive(physics, 1, { throttle: 1 });
  assert.equal(physics.gear, 0);
});
