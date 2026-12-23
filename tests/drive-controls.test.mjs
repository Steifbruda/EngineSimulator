import test from 'node:test';
import assert from 'node:assert/strict';
import { DriveControls } from '../js/drive3d/controls.js';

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
