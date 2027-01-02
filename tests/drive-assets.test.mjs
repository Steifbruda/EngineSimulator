import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { Box3, Vector3 } from '../js/vendor/three/three.module.min.js';
import { EngineSim, ROOT, fileExists, loadGlb } from './helpers.mjs';
import { CarModel } from '../js/drive3d/car-model.js';
import { buildProceduralVehicle } from '../js/drive3d/procedural-vehicles.js';
import { VEHICLES, getVehicleById, vehicleForPreset } from '../js/drive3d/vehicle-catalog.js';
import { TRACK_PROPS } from '../js/drive3d/track-props.js';
import { Track } from '../js/drive3d/track.js';
import { buildSimsonEngineModel } from '../js/engine3d/simson-engine.js';

const pose = { wheelAngle: 0, steerAngle: 0, steer: 0, pitch: 0, roll: 0, heave: 0, brakeTemp: 20, reversing: false };
const loadVehicle = (v) => (v.procedural ? Promise.resolve(buildProceduralVehicle(v.id)) : loadGlb(v.file.replace(/^\.\//, '')));

test('Sportwagen nutzt Klarlack, getrennte Lichtkammern und Reifen mit erhaltenem Abrollradius', async () => {
  const car = new CarModel(await loadVehicle(getVehicleById('sportwagen')));
  try {
    const paint = car.body.getObjectByName('body_mesh').material;
    const hood = car.parts.get('hood').getObjectByName('hood_mesh');
    assert.ok(paint.isMeshPhysicalMaterial && paint.clearcoat > 0.8);
    assert.equal(hood.material.clearcoat, paint.clearcoat);
    car.setHood('clear');
    assert.equal(paint.transparent, false);
    assert.equal(hood.material.transparent, true);
    car.setHood('closed');
    assert.equal(hood.material.transparent, false);

    const lens = car.body.getObjectByName('body_mesh_10');
    assert.equal(lens.geometry.groups.length, 2);
    assert.ok(lens.material[1].transparent && !lens.material[1].depthWrite);
    const tail = car.lights.tail.list;
    const brake = car.lights.brake.list;
    const bezel = car.body.getObjectByName('brake_bezel_l').material;
    assert.equal(tail.length, 2);
    assert.equal(brake.length, 2);
    car.update({ ...pose }, { brake: 0.8 });
    assert.ok(brake.every((material) => material.emissiveIntensity > 3));
    assert.ok(tail.every((material) => material.emissiveIntensity === car.lights.tail.base));
    assert.equal(bezel.emissive.getHex(), 0);
    car.update({ ...pose }, { brake: 0 });
    assert.ok(brake.every((material) => material.emissiveIntensity === car.lights.brake.base));

    for (const id of ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']) {
      const tire = car.parts.get(id).getObjectByName(`${id}_mesh_3`);
      const bounds = new Box3().setFromObject(tire, true);
      assert.ok(Math.abs(bounds.min.y) < 0.001, id);
      assert.ok(Math.abs((bounds.max.y - bounds.min.y) / 2 - car.wheelRadius) < 0.001, id);
      assert.ok(tire.material.normalMap?.isDataTexture && tire.material.roughnessMap?.isDataTexture, id);
    }
  } finally {
    car.dispose();
  }
});

test('Jedes Fahrzeug erhält ein typgerechtes Lack-, Reifen- und Rücklichtprofil', async () => {
  const wheelId = /^(wheel|tire)_[fr][lr]$/;
  for (const spec of VEHICLES) {
    const gltf = await loadVehicle(spec);
    const rest = new Map(gltf.scene.children[0].children.filter(({ name }) => wheelId.test(name))
      .map((wheel) => [wheel.name, new Box3().setFromObject(wheel, true).min.y]));
    const car = new CarModel(gltf);
    try {
      const materials = new Set();
      car.object.traverse((mesh) => {
        if (!mesh.isMesh) return;
        for (const material of [mesh.material].flat()) materials.add(material);
      });
      assert.ok([...materials].some((material) => material.isMeshPhysicalMaterial &&
        /^(Fahrzeuglack|Sportwagen – Graphit|lack$)/.test(material.name)), `${spec.id}: Lack`);
      assert.ok([...materials].some((material) => material.transparent && /Rückleuchten/.test(material.name)), `${spec.id}: Leuchtenglas`);
      for (const [id, floor] of rest) {
        const wheel = car.parts.get(id);
        const tires = [];
        wheel.traverse((mesh) => {
          if (mesh.isMesh && mesh.material.normalMap?.isDataTexture && mesh.material.roughnessMap?.isDataTexture) tires.push(mesh);
        });
        assert.ok(tires.length, `${spec.id}/${id}: Reifenprofil`);
        assert.ok(Math.abs(new Box3().setFromObject(wheel, true).min.y - floor) < 0.006, `${spec.id}/${id}: Bodenauflage`);
      }

      const stop = car.lights.brake || car.lights.tail;
      assert.ok(stop?.list.length, `${spec.id}: Bremslicht`);
      car.update({ ...pose }, { brake: 0 });
      assert.ok(stop.list.every((material) => material.emissiveIntensity === stop.base));
      car.update({ ...pose }, { brake: 0.85 });
      assert.ok(stop.list.every((material) => material.emissiveIntensity > stop.base));
      if (spec.id === 'pickup' || spec.id === 'lkw') {
        assert.ok(car.lights.tail?.list.length >= 2 && car.lights.brake?.list.length >= 2);
      }
      if (spec.id === 'lkw') {
        const tire = car.parts.get('wheel_rl').getObjectByName('wheel_rl_mesh_3');
        const center = new Box3().setFromObject(tire, true).getCenter(new Vector3());
        const point = new Vector3();
        const vertices = tire.geometry.attributes.position;
        for (let i = 0; i < vertices.count; i++) {
          point.fromBufferAttribute(vertices, i).applyMatrix4(tire.matrixWorld);
          assert.ok(Math.abs(point.z - center.z) > 0.009, 'Spalt zwischen Zwillingsreifen');
        }
      }
    } finally {
      car.dispose();
    }
  }
});

test('alle Fahrzeugmodelle existieren im Budget und jedes Engine-Preset hat ein passendes Fahrzeug', () => {
  let totalBytes = 0;
  for (const v of VEHICLES) {
    if (v.procedural) {
      const gltf = buildProceduralVehicle(v.id);
      assert.ok(gltf && gltf.scene, `Prozedurales Fahrzeug fehlt: ${v.id}`);
      continue;
    }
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

test('alle 16 neuen Detailfahrzeuge laden korrekt, stehen auf dem Boden und lenken/drehen sauber', async () => {
  const newVehicles = VEHICLES.filter((v) => v.id !== 'simulator-coupe');
  assert.equal(newVehicles.length, 16);

  for (const v of newVehicles) {
    const gltf = await loadVehicle(v);
    assert.ok(gltf && gltf.scene, `${v.id} leer`);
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

    car.update({ ...pose, roll: 0.08 }, { brake: 0 });
    if (car.isBike) {
      assert.ok(Math.abs(car.axles.rotation.x) > 0.2, `${v.id} Motorrad-Räder neigen sich nicht`);
      assert.ok(Math.abs(car.axles.rotation.x - car.body.rotation.x) < 1e-6, `${v.id} Räder und Aufbau neigen unterschiedlich`);
    } else {
      assert.equal(car.axles.rotation.x, 0, `${v.id} PKW-Achsen dürfen nicht neigen`);
    }

    const anchors = car.getCameraAnchors();
    for (const vec of [anchors.cockpitEye, anchors.cockpitLook, anchors.hoodEye, anchors.hoodLook]) {
      assert.ok(Number.isFinite(vec.x) && Number.isFinite(vec.y) && Number.isFinite(vec.z), `${v.id} Kamera ungültig`);
    }
    const tips = car.getExhaustTips();
    const dirs = car.getExhaustDirs();
    assert.ok(tips.length >= 1, `${v.id} keine Auspuffposition`);
    assert.equal(dirs.length, tips.length, `${v.id} Auspuffrichtungen fehlen`);
    if (v.id === 'monstertruck') {
      assert.ok(dirs.every((d) => d.y > 0.99), `${v.id} vertikale Auspuffrichtung fehlt`);
    }
    if (['supersportwagen', 'coupe', 'limousine'].includes(v.id)) {
      assert.equal(tips.length, 4, `${v.id} sollte 4 symmetrische Endrohre haben`);
      const left = tips.filter((t) => t.z > 0.4);
      const right = tips.filter((t) => t.z < -0.4);
      assert.equal(left.length, 2, `${v.id}: 2 linke Endrohre erwartet`);
      assert.equal(right.length, 2, `${v.id}: 2 rechte Endrohre erwartet`);
      for (let i = 0; i < 2; i++) {
        assert.ok(Math.abs(left[i].x - right[i].x) < 1e-4 && Math.abs(left[i].y - right[i].y) < 1e-4 && Math.abs(left[i].z + right[i].z) < 1e-4, `${v.id}: gespiegeltes Endrohr ${i} passt nicht`);
      }
    }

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

test('Werkstatt-Motoren passen in den Motorraum aller Fahrzeuge mit Haube oder offenem Motor', async () => {
  const { scene: i4 } = await loadGlb('assets/models/engines/i4-sport.glb');
  const { scene: v8 } = await loadGlb('assets/models/engines/v8-crossplane.glb');
  const { scene: s51Engine } = buildSimsonEngineModel('simson-s51-m541');
  for (const v of VEHICLES.filter((x) => !x.isBike && x.id !== 'simulator-coupe')) {
    const car = new CarModel(await loadVehicle(v));
    if (v.id === 'bierkasten-moped') {
      assert.equal(car.hasHood, false, v.id);
      car.dispose();
      continue;
    }
    assert.equal(car.hasHood, true, v.id);
    const b1 = car.mountEngine(i4.clone());
    assert.ok(car.engineBay.containsBox(b1), `${v.id} i4`);
    const b2 = car.mountEngine(v8.clone());
    assert.ok(car.engineBay.containsBox(b2), `${v.id} v8`);
    car.dispose();
  }

  // Simson S51 besitzt einen offenen Rahmen für den animierten Werkstatt-Motor
  const s51 = new CarModel(buildProceduralVehicle('simson-s51'));
  assert.equal(s51.hasHood, false, 'simson-s51 hasHood');
  assert.equal(s51.hasOpenEngine, true, 'simson-s51 hasOpenEngine');
  const bS51 = s51.mountEngine(s51Engine.clone());
  assert.ok(s51.engineBay.containsBox(bS51), 'simson-s51 m541');
  s51.dispose();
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
