import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../js/vendor/three/three.module.min.js';
import { addEngineSection, sectionSurface, updateEngineSection } from '../js/engine3d/engine-section.js';
import { EngineModel, MODEL_FILE_ALIASES, SIMSON_PROCEDURAL_IDS } from '../js/engine3d/engine-models.js';
import { Engine3DView } from '../js/engine3d/engine3d-view.js';
import { buildSimsonEngineModel } from '../js/engine3d/simson-engine.js';
import { EngineSim, loadGlb } from './helpers.mjs';

test('Schnittfläche schließt die Wand und lässt ein Durchgangsloch offen', () => {
  const tube = new THREE.Shape();
  tube.absarc(0, 0, 0.1, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.05, 0, Math.PI * 2, true);
  tube.holes.push(hole);
  const housing = new THREE.ExtrudeGeometry(tube, { depth: 0.08, bevelEnabled: false });
  const geometry = sectionSurface(housing, new THREE.Matrix4(), 0.04);
  assert.ok(geometry);
  const cap = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 0, 0.2), new THREE.Vector3(0, 0, -1));
  assert.equal(ray.intersectObject(cap).length, 0);
  ray.ray.origin.set(0.08, 0.007, 0.2);
  assert.ok(ray.intersectObject(cap).length > 0);
  housing.dispose();
  geometry.dispose();
  cap.material.dispose();
});

test('2JZ behält bewegliche Teile, freien Bohrungsquerschnitt und den Transparenzzustand', async () => {
  const gltf = await loadGlb('assets/models/engines/toyota-2jz-gte.glb');
  const block = gltf.scene.getObjectByName('engine_block');
  const before = new THREE.Box3().setFromObject(block, true);
  const model = new EngineModel(gltf);
  const view = Object.assign(Object.create(Engine3DView.prototype), {
    model, transparent: true, renderer: {}, grid: {}, onSectionMode() {}
  });
  const piston = model.parts.find(({ obj }) => obj.userData.partId === 'piston_1').obj;
  const after = new THREE.Box3().setFromObject(block, true);
  assert.ok(block.material.normalMap?.isDataTexture);
  assert.ok(block.material.roughness > piston.material.roughness);
  assert.ok(after.max.z > before.max.z && after.max.z < before.max.z + 0.02);
  const rest = piston.position.clone();

  view.setClipping(true);
  const cap = block.getObjectByName('engine_block_section');
  assert.ok(cap.visible);
  assert.equal(block.material.transparent, false);
  assert.equal(piston.layers.mask, 2);
  model.object.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(-0.235, 0.155, 0.5), new THREE.Vector3(0, 0, -1));
  assert.equal(ray.intersectObject(cap).length, 0);
  ray.ray.origin.x = -0.188;
  assert.ok(ray.intersectObject(cap).length > 0);
  model.pose(99);
  assert.ok(piston.position.distanceTo(rest) > 0.01);
  view.setClipping(false);
  assert.equal(cap.visible, false);
  assert.equal(piston.layers.mask, 1);
  assert.equal(block.material.transparent, true);
  model.dispose();
});

test('Alle Serienmotoren erhalten Gussdetails und einen zur Bauart passenden Gehäuseschnitt', async () => {
  const directions = {
    inline: [0, 0, 1], vr: [0, 0, 1], 'two-stroke': [0, 0, 1],
    v: [-1, 0, 0], 'v-two-stroke': [-1, 0, 0], w: [-1, 0, 0],
    radial: [-1, 0, 0], rotary: [-1, 0, 0], boxer: [0, 1, 0]
  };
  const mainPart = /^(engine_block|crankcase(?:_left|_right)?|rotor_housing(?:_\d+)?)$/;
  for (const { id } of EngineSim.PRESETS) {
    if (id === 'toyota-2jz-gte') continue;
    const gltf = SIMSON_PROCEDURAL_IDS.has(id) ? buildSimsonEngineModel(id)
      : await loadGlb(`assets/models/engines/${MODEL_FILE_ALIASES[id] || id}.glb`);
    const castings = new Map();
    gltf.scene.traverse((obj) => {
      if (obj.isMesh && mainPart.test(obj.userData.partId)) {
        castings.set(obj, obj.geometry.index?.count || obj.geometry.attributes.position.count);
      }
    });
    const model = new EngineModel(gltf);
    try {
      const profile = model.sectionProfile;
      assert.deepEqual(profile.normal.toArray(), directions[profile.kind], id);
      assert.ok([...castings].some(([obj, count]) => obj.material.normalMap?.isDataTexture &&
        obj.geometry.attributes.position.count > count), `${id}: Gehäuseverstärkung`);
      const section = addEngineSection(model.object, profile);
      assert.ok(section.faces.some(({ cap }) => cap.visible), `${id}: Schnittflächen`);
      assert.ok(profile.intactParts.length > 0, `${id}: sichtbare Mechanik`);
    } finally {
      model.dispose();
    }
  }
});

test('Der axiale Wankelschnitt folgt beim Explodieren der verschobenen Gehäusekontur', async () => {
  const model = new EngineModel(await loadGlb('assets/models/engines/wankel-13b.glb'));
  try {
    const profile = model.sectionProfile;
    const section = addEngineSection(model.object, profile);
    const housing = section.faces.find(({ obj }) => obj.userData.partId === 'rotor_housing_1');
    assert.ok(housing.cap.visible);
    const offset = housing.offset;
    model.pose(0, { explode: 0.7 });
    updateEngineSection(model.object, profile, section);
    assert.notEqual(housing.offset, offset);
    model.pose(0);
    updateEngineSection(model.object, profile, section);
    assert.ok(housing.cap.visible);
    const capBounds = new THREE.Box3().setFromObject(housing.cap, true);
    assert.ok(Math.abs(capBounds.min.x + profile.depth - 0.00007) < 0.000001);
  } finally {
    model.dispose();
  }
});
