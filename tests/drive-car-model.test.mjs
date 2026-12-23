import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from '../js/vendor/three/three.module.min.js';
import { readFileSync } from 'node:fs';
import { ROOT, fileExists, loadGlb } from './helpers.mjs';
import { CarModel } from '../js/drive3d/car-model.js';

const FILE = 'assets/models/car.glb';
const load = async () => new CarModel(await loadGlb(FILE));

test('Fahrzeugmodell besteht aus benannten Einzelteilen aller Baugruppen', async () => {
  const car = await load();
  const ids = [...car.parts.keys()];
  for (const id of [
    'hood', 'roof', 'door_l', 'door_r', 'fender_l', 'fender_r', 'bumper_front', 'bumper_rear', 'sill_l', 'diffuser', 'spoiler',
    'mirror_l', 'mirror_r', 'door_handle_l', 'windshield', 'rear_window', 'grille', 'intercooler',
    'headlight_l', 'headlight_r', 'tail_light_l', 'brake_light_l', 'brake_light_r', 'brake_light_center', 'reverse_light_l',
    'dashboard', 'steering_wheel', 'seat_l', 'seat_r', 'console', 'shift_lever', 'exhaust_tip_l', 'exhaust_tip_r'
  ]) assert.ok(ids.includes(id), id);
  for (const w of ['fl', 'fr', 'rl', 'rr']) {
    for (const part of ['tire', 'rim', 'brake_disc', 'brake_caliper', 'spring']) assert.ok(ids.includes(`${part}_${w}`), `${part}_${w}`);
  }
  assert.ok(ids.length > 90, `${ids.length} Teile`);
});

const pose = { wheelAngle: 0, steerAngle: 0, steer: 0, pitch: 0, roll: 0, heave: 0, brakeTemp: 20, reversing: false };

test('Räder drehen, Vorderräder und Lenkrad lenken mit, Bremssättel drehen nicht', async () => {
  const car = await load();
  car.update({ ...pose }, { brake: 0 });
  const at = (id) => car.parts.get(id).getWorldQuaternion(car.parts.get(id).quaternion.clone());
  const world = (id) => { car.object.updateMatrixWorld(true); return at(id).clone(); };
  const before = Object.fromEntries(['tire_fl', 'tire_rl', 'brake_caliper_fl', 'brake_caliper_rl', 'steering_wheel'].map((id) => [id, world(id)]));
  car.update({ ...pose, wheelAngle: 1 }, { brake: 0 });
  assert.ok(Math.abs(world('tire_rl').angleTo(before.tire_rl) - 1) < 0.01);
  assert.ok(world('brake_caliper_rl').angleTo(before.brake_caliper_rl) < 1e-3);
  car.update({ ...pose, steerAngle: 0.4, steer: 1 }, { brake: 0 });
  assert.ok(Math.abs(world('tire_fl').angleTo(before.tire_fl) - 0.4) < 0.01);
  assert.ok(Math.abs(world('brake_caliper_fl').angleTo(before.brake_caliper_fl) - 0.4) < 0.01);
  assert.ok(world('tire_rl').angleTo(before.tire_rl) < 1e-3);
  assert.ok(world('steering_wheel').angleTo(before.steering_wheel) > 1);
});

test('Aufbau nickt und wankt, Räder bleiben auf der Straße', async () => {
  const car = await load();
  car.update({ ...pose, pitch: 0.05, roll: 0.05 }, { brake: 0 });
  car.object.updateMatrixWorld(true);
  const height = (id) => car.parts.get(id).getWorldPosition(car.parts.get(id).position.clone()).y;
  const [fl, rr] = [height('tire_fl'), height('tire_rr')];
  assert.ok(Math.abs(fl - rr) < 1e-3);
  // Bug hebt sich, rechte Seite federt ein (Linkskurve)
  const middle = (id) => new Box3().setFromObject(car.parts.get(id)).getCenter(new Vector3()).y;
  const [l, r] = [middle('mirror_l'), middle('mirror_r')];
  assert.ok(l > r + 0.05, `links ${l}, rechts ${r}`);
  const nose = middle('grille');
  car.update({ ...pose }, { brake: 0 });
  car.object.updateMatrixWorld(true);
  assert.ok(nose > middle('grille') + 0.05);
});

test('Lichter, Ladeluftkühler, Motorhaube und glühende Bremsen folgen dem Zustand', async () => {
  const car = await load();
  const glow = (id) => car.parts.get(id).material.emissiveIntensity;
  car.update({ ...pose }, { brake: 0, intercooler: false });
  const off = glow('brake_light_l');
  assert.equal(car.parts.get('intercooler').visible, false);
  assert.equal(glow('brake_disc_fl'), 0);
  car.update({ ...pose, brakeTemp: 700, reversing: true }, { brake: 1, intercooler: true });
  assert.ok(glow('brake_light_l') > off + 1);
  assert.ok(glow('reverse_light_l') > 1);
  assert.ok(glow('brake_disc_fl') > 0.3);
  assert.equal(car.parts.get('intercooler').visible, true);
  car.setHood('open');
  for (let i = 0; i < 120; i++) car.animate(1 / 60);
  assert.ok(Math.abs(car.hoodAngle) > 0.7);
  car.setHood('clear');
  assert.ok(car.parts.get('hood').material.opacity < 0.5);
  car.setHood('closed');
  assert.equal(car.parts.get('hood').material.opacity, 1);
});

test('Motor passt in den Motorraum', async () => {
  const car = await load();
  for (const id of ['i4-sport', 'w16-80-quad', '2t-50-moped', 'radial-9']) {
    const { scene } = await loadGlb(`assets/models/engines/${id}.glb`);
    const box = car.mountEngine(scene);
    assert.ok(car.engineBay.containsBox(box), `${id} ${JSON.stringify(box)}`);
  }
});

test('Testfahrt wird erst beim Öffnen geladen', () => {
  assert.ok(fileExists(FILE));
  const html = readFileSync(new URL('index.html', ROOT), 'utf8');
  assert.ok(html.includes('data-view="drive3d"'));
  assert.ok(!/<script[^>]+drive3d/.test(html));
  assert.match(readFileSync(new URL('js/app.js', ROOT), 'utf8'), /import\('\.\/drive3d\//);
});
