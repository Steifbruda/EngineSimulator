import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { Box3, Vector3 } from '../js/vendor/three/three.module.min.js';
import { EngineSim, ROOT, fileExists, loadGlb } from './helpers.mjs';
import { CarModel } from '../js/drive3d/car-model.js';
import { VEHICLES, getVehicleById, vehicleForPreset } from '../js/drive3d/vehicle-catalog.js';
import { TRACK_PROPS } from '../js/drive3d/track-props.js';
import { Track } from '../js/drive3d/track.js';

const pose = { wheelAngle: 0, steerAngle: 0, steer: 0, pitch: 0, roll: 0, heave: 0, brakeTemp: 20, reversing: false };

test('alle Fahrzeugmodelle existieren im Budget und jedes Engine-Preset hat ein passendes Fahrzeug', () => {
  let totalBytes = 0;
  for (const v of VEHICLES) {
    const rel = v.file.replace(/^\.\//, '');
    assert.ok(fileExists(rel), `Fehlt: ${rel}`);
    const sz = statSync(new URL(rel, ROOT)).size;
    if (v.id !== 'simulator-coupe') {
      assert.ok(sz < 3.5 * 1024 * 1024, `${v.id} zu groß: ${(sz / 1e6).toFixed(2)} MB`);
      totalBytes += sz;
    }
  }
  assert.ok(totalBytes < 35 * 1024 * 1024, `Fahrzeuge gesamt ${(totalBytes / 1e6).toFixed(2)} MB`);

  const ids = new Set(VEHICLES.map((v) => v.id));
  for (const p of EngineSim.PRESETS) {
    const mapped = vehicleForPreset(p);
    assert.ok(mapped && ids.has(mapped.id), `${p.id} -> ungültiges Fahrzeug ${mapped && mapped.id}`);
  }
  assert.equal(getVehicleById('unbekannt').id, 'sportwagen');
});

test('alle 11 neuen Detailfahrzeuge laden korrekt, stehen auf dem Boden und lenken/drehen sauber', async () => {
  const newVehicles = VEHICLES.filter((v) => v.id !== 'simulator-coupe');
  assert.equal(newVehicles.length, 11);

  for (const v of newVehicles) {
    const gltf = await loadGlb(v.file.replace(/^\.\//, ''));
    const car = new CarModel(gltf);
    assert.equal(car.isV1, true, v.id);
    assert.equal(car.isBike, Boolean(v.isBike), v.id);

    car.update({ ...pose }, { brake: 0 });
    car.object.updateMatrixWorld(true);
    const box = new Box3().setFromObject(car.object);
    assert.ok(box.min.y >= -0.08 && box.min.y <= 0.08, `${v.id} min.y=${box.min.y}`);

    const frontWheel = car.parts.get('wheel_fl');
    const rearWheel = car.parts.get('wheel_rl');
    assert.ok(frontWheel && rearWheel, `${v.id} Räder fehlen`);

    const qFront0 = frontWheel.getWorldQuaternion(frontWheel.quaternion.clone()).clone();
    const qRear0 = rearWheel.getWorldQuaternion(rearWheel.quaternion.clone()).clone();
    car.update({ ...pose, wheelAngle: 0.9 }, { brake: 0 });
    car.object.updateMatrixWorld(true);
    assert.ok(Math.abs(rearWheel.getWorldQuaternion(rearWheel.quaternion.clone()).angleTo(qRear0) - 0.9) < 0.02, `${v.id} Hinterrad dreht nicht`);

    car.update({ ...pose, steerAngle: 0.35, steer: 1 }, { brake: 0 });
    car.object.updateMatrixWorld(true);
    assert.ok(Math.abs(frontWheel.getWorldQuaternion(frontWheel.quaternion.clone()).angleTo(qFront0) - 0.35) < 0.02, `${v.id} Vorderrad lenkt nicht`);
    assert.ok(rearWheel.getWorldQuaternion(rearWheel.quaternion.clone()).angleTo(qRear0) < 1e-3, `${v.id} Hinterrad darf nicht lenken`);

    const anchors = car.getCameraAnchors();
    for (const vec of [anchors.cockpitEye, anchors.cockpitLook, anchors.hoodEye, anchors.hoodLook]) {
      assert.ok(Number.isFinite(vec.x) && Number.isFinite(vec.y) && Number.isFinite(vec.z), `${v.id} Kamera ungültig`);
    }
    const tips = car.getExhaustTips();
    assert.ok(tips.length >= 1, `${v.id} keine Auspuffposition`);

    if (car.hasHood) {
      assert.ok(car.parts.has('hood'), `${v.id} Haube fehlt`);
      car.setHood('open');
      for (let i = 0; i < 120; i++) car.animate(1 / 60);
      assert.ok(Math.abs(car.hoodAngle) > 0.6, `${v.id} Haube öffnet nicht`);
      car.setHood('clear');
      car.setHood('closed');
    }
    car.dispose();
  }
});

test('Werkstatt-Motoren passen in den Motorraum aller Fahrzeuge mit Haube', async () => {
  const { scene: i4 } = await loadGlb('assets/models/engines/i4-sport.glb');
  const { scene: v8 } = await loadGlb('assets/models/engines/v8-crossplane.glb');
  for (const v of VEHICLES.filter((x) => !x.isBike && x.id !== 'simulator-coupe')) {
    const car = new CarModel(await loadGlb(v.file.replace(/^\.\//, '')));
    assert.equal(car.hasHood, true, v.id);
    const b1 = car.mountEngine(i4.clone());
    assert.ok(car.engineBay.containsBox(b1), `${v.id} i4`);
    const b2 = car.mountEngine(v8.clone());
    assert.ok(car.engineBay.containsBox(b2), `${v.id} v8`);
    car.dispose();
  }
});

test('alle 16 Rennstrecken-Assets existieren, laden fehlerfrei und bleiben im Budget', async () => {
  assert.equal(TRACK_PROPS.length, 16);
  let totalBytes = 0;
  for (const prop of TRACK_PROPS) {
    const rel = prop.file.replace(/^\.\//, '');
    assert.ok(fileExists(rel), `Track-Prop fehlt: ${rel}`);
    const sz = statSync(new URL(rel, ROOT)).size;
    assert.ok(sz < 1.2 * 1024 * 1024, `${prop.id} zu groß: ${(sz / 1e6).toFixed(2)} MB`);
    totalBytes += sz;
    const gltf = await loadGlb(rel);
    assert.ok(gltf.scene.children.length >= 1, `${prop.id} leer`);
  }
  assert.ok(totalBytes < 10 * 1024 * 1024, `Track-Props gesamt ${(totalBytes / 1e6).toFixed(2)} MB`);

  // Startbrücke überspannt die Fahrbahn + Curbs breit genug für alle Fahrzeuge
  const bridge = await loadGlb('assets/models/track/startbruecke.glb');
  const track = new Track();
  const box = new Box3().setFromObject(bridge.scene);
  const size = box.getSize(new Vector3());
  assert.ok(size.x * 1.16 >= (track.halfWidth + track.curbWidth) * 2 + 2, `Startbrücke zu schmal: ${size.x}`);
  assert.ok(size.y * 1.16 >= 5.5, `Startbrücke zu niedrig: ${size.y}`);
});
