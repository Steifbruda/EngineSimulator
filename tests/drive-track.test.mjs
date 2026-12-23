import test from 'node:test';
import assert from 'node:assert/strict';
import { Track, QUARTER_MILE_M } from '../js/drive3d/track.js';
import { RunTimer } from '../js/drive3d/run-timer.js';
import { CarDynamics } from '../js/drive3d/car-dynamics.js';

const track = new Track();

test('Strecke ist geschlossen und beginnt mit einer Geraden über die ¼-Meile hinaus', () => {
  const start = track.at(0);
  const end = track.at(track.length);
  assert.ok(Math.hypot(end.x - start.x, end.z - start.z) < 0.01);
  for (let s = 0; s <= 1000; s += 50) {
    const p = track.at(s);
    assert.ok(Math.abs(p.z - start.z) < 0.01, `s=${s}`);
    assert.ok(Math.abs(p.x - (start.x - s)) < 0.5, `s=${s}`);
  }
  assert.ok(track.length > 2000);
});

test('Kurven sind fahrbar und überschneiden sich nicht', () => {
  for (let s = 0; s < track.length; s += 5) assert.ok(Math.abs(track.at(s).curvature) < 1 / 18, `s=${s}`);
  for (let a = 0; a < track.length; a += 20) {
    for (let b = a + 120; b < track.length - 120 + a; b += 20) {
      if (b >= track.length) break;
      const p = track.at(a);
      const q = track.at(b);
      assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > track.barrier * 2, `${a} / ${b}`);
    }
  }
});

test('Lage auf der Strecke: Mitte, Rand, Wiese', () => {
  const p = track.at(300);
  assert.ok(Math.abs(track.locate(p.x, p.z).offset) < 0.05);
  assert.ok(Math.abs(track.locate(p.x, p.z).s - 300) < 1.5);
  assert.equal(track.surface(0), 'asphalt');
  assert.equal(track.surface(track.halfWidth + 0.3), 'curb');
  assert.equal(track.surface(-(track.halfWidth + 3)), 'grass');
});

test('Leitplanke hält das Auto auf dem Gelände', () => {
  const car = new CarDynamics();
  const p = track.at(300);
  const physics = { vehicleSpeedMs: 30, vehicleSpeedKmh: 108 };
  car.x = p.x;
  car.z = p.z + track.barrier + 4;
  car.heading = 0.6;
  const hit = track.constrain(car, physics);
  assert.ok(hit > 0);
  assert.ok(Math.abs(track.locate(car.x, car.z).offset) <= track.barrier + 0.01);
  assert.ok(physics.vehicleSpeedMs < 30);
  assert.ok(Math.abs(physics.vehicleSpeedKmh - physics.vehicleSpeedMs * 3.6) < 1e-9);
});

function run(timer, accel, seconds, dt = 1 / 60) {
  let v = 0;
  for (let t = 0; t < seconds; t += dt) {
    const v0 = v;
    v += accel * dt;
    timer.update(dt, v, ((v0 + v) / 2) * dt);
  }
}

test('Zeitmessung: 0–100, 100–200 und ¼-Meile stimmen mit der Rechnung überein', () => {
  const timer = new RunTimer();
  run(timer, 5, 16);
  assert.ok(Math.abs(timer.result.t100 - 100 / 3.6 / 5) < 0.03, `${timer.result.t100}`);
  assert.ok(Math.abs(timer.result.t100to200 - 100 / 3.6 / 5) < 0.03);
  const quarter = Math.sqrt((2 * QUARTER_MILE_M) / 5);
  assert.ok(Math.abs(timer.result.quarter - quarter) < 0.05, `${timer.result.quarter}`);
  assert.ok(Math.abs(timer.result.quarterKmh - quarter * 5 * 3.6) < 1);
});

test('Zeitmessung hängt nicht von der Bildrate ab', () => {
  const slow = new RunTimer();
  const fast = new RunTimer();
  run(slow, 6, 12, 1 / 20);
  run(fast, 6, 12, 1 / 240);
  assert.ok(Math.abs(slow.result.t100 - fast.result.t100) < 0.06);
});

test('neuer Lauf erst nach dem Anhalten, Bestzeit bleibt', () => {
  const timer = new RunTimer();
  run(timer, 5, 8);
  const best = timer.result.t100;
  timer.update(0.016, 0, 0);
  assert.equal(timer.state, 'ready');
  assert.equal(timer.result.t100, best, 'letztes Ergebnis bleibt bis zum nächsten Start stehen');
  run(timer, 3, 1);
  assert.equal(timer.state, 'running');
  assert.equal(timer.result.t100, null);
  assert.equal(timer.best.t100, best);
});

test('fliegend begonnene Messung zählt nicht', () => {
  const timer = new RunTimer();
  timer.update(0.016, 20, 0.3);
  assert.equal(timer.state, 'idle');
  timer.update(5, 40, 150);
  assert.equal(timer.result.t100, null);
});
