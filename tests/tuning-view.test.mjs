import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../js/vendor/three/three.module.min.js';
import { EngineSim, loadGlb, preset, stockParts } from './helpers.mjs';
import { Engine3DView } from '../js/engine3d/engine3d-view.js';

globalThis.window = { EngineSim };

// Ansicht ohne WebGL: nur die Buchführung über den Umbauzustand
function view() {
  const v = Object.create(Engine3DView.prototype);
  v.model = {};
  v.tuningKey = '';
  v.calls = [];
  v._applyTuning = (id, plan, parts, first, changed) => v.calls.push({ first, changed });
  return v;
}

test('überholt eine Änderung einen noch ladenden Umbau, bleiben dessen Slots für die Kamera erhalten', () => {
  const v = view();
  const physics = { preset: preset('i4-sport'), parts: stockParts('i4-sport') };
  v._updateTuning(physics);
  v.model.appliedParts = { ...physics.parts };
  physics.parts = { ...physics.parts, turboCharger: 'single_k04' };
  v._updateTuning(physics);
  physics.parts = { ...physics.parts, wastegate: 'open_bov' };
  v._updateTuning(physics);
  assert.deepEqual(v.calls.map((c) => c.first), [true, false, false]);
  assert.deepEqual(v.calls[2].changed.sort(), ['turboCharger', 'wastegate']);
  v._updateTuning(physics);
  assert.equal(v.calls.length, 3, 'ohne Änderung wird nichts neu geladen');
});

test('Hinweis trennt nicht dargestellte von vereinfachten Umbauten', () => {
  const v = view();
  v.model.tinted = (slot) => slot === 'camshaft';
  const hint = v._tuningHint({ missing: ['flywheel'], approx: ['header'], tints: ['camshaft', 'injectors'] });
  const [missing, approx] = hint.split(' • ');
  assert.match(missing, /nicht dargestellt: .*, .*Injektoren/);
  assert.match(approx, /^vereinfacht: .*, Nockenwellenprofil$/);
  assert.equal(v._tuningHint({ missing: [], approx: [], tints: [] }), '');
});

test('schlägt das Laden fehl, bleibt der alte Stand maßgeblich und der Nutzer wird informiert', async () => {
  const v = view();
  delete v._applyTuning;
  const status = [];
  v.onLoadStatus = (msg) => status.push(msg);
  v.model.appliedParts = stockParts('i4-sport');
  const before = v.model.appliedParts;
  const warn = console.warn;
  console.warn = () => {};
  v._updateTuning({ preset: preset('i4-sport'), parts: { ...before, turboCharger: 'single_k04' } });
  while (status.length < 2) await new Promise((r) => setTimeout(r, 5)); // Node kann die relative Adresse nicht laden
  console.warn = warn;
  assert.match(status[1], /konnten nicht geladen werden/);
  assert.equal(v.model.appliedParts, before);
});

test('beim schnellen Hin- und Rückwechsel (A → B → A) darf eine überholte Anfrage weder den Umbau doppelt einbauen noch warnen', async () => {
  const v = view();
  delete v._applyTuning;
  const status = [];
  v.onLoadStatus = (msg) => status.push(msg);
  v.model.tinted = () => false;
  v.model.appliedParts = stockParts('i4-sport');
  const stock = v.model.appliedParts;
  const bigTurbo = { ...stock, turboCharger: 'single_gt30' };
  const planA = { kits: ['turbo-l'], carb: null, carbCount: 1, filter: null, finish: null, tints: [], tintOptions: {}, hide: [], boltOns: [], missing: [], approx: [] };
  const planB = { kits: [], carb: null, carbCount: 1, filter: null, finish: null, tints: [], tintOptions: {}, hide: [], boltOns: [], missing: [], approx: [] };

  const origFetch = globalThis.fetch;
  const origRequest = globalThis.Request;
  globalThis.Request = class { constructor(url) { this.url = url; } };
  globalThis.fetch = () => Promise.reject(new Error('load failed'));
  const warn = console.warn;
  console.warn = () => {};
  try {
    // A startet zuerst, wird von B (Serie) überholt und dann erneut durch A ersetzt
    const req1 = v._applyTuning('i4-sport', planA, bigTurbo, false, ['turboCharger']);
    const req2 = v._applyTuning('i4-sport', planB, stock, false, ['turboCharger']);
    const req3 = v._applyTuning('i4-sport', planA, bigTurbo, false, ['turboCharger']);
    await Promise.all([req1, req2, req3]);
  } finally {
    globalThis.fetch = origFetch;
    globalThis.Request = origRequest;
    console.warn = warn;
  }
  const errors = status.filter((msg) => /konnten nicht geladen werden/.test(msg));
  assert.equal(errors.length, 1);
  assert.equal(v.model.appliedParts, stock);
  assert.equal(v.tuningRequest, 3);
});

test('beim verzögerten Erfolg (A → B → A) baut nur req3 ein und verwirft req1 sauber ohne Doppelmontage', async () => {
  const v = view();
  delete v._applyTuning;
  const status = [];
  const applyCalls = [];
  v.onLoadStatus = (msg) => status.push(msg);
  v.crankDeg = 0;
  v._lookAt = () => {};
  v.model = {
    appliedParts: stockParts('i4-sport'),
    tinted: () => false,
    pose: () => {},
    applyTuning: (tuning) => {
      applyCalls.push(tuning);
      for (const kit of tuning.kits || []) {
        kit.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) o.material.dispose();
        });
      }
      for (const unit of Object.values(tuning.units || {})) {
        unit.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) o.material.dispose();
        });
      }
      if (tuning.filter) {
        tuning.filter.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) o.material.dispose();
        });
      }
    }
  };
  const stock = v.model.appliedParts;
  const headerParts = { ...stock, header: 'hdr_41' };
  const planA = { kits: ['header-long'], carb: null, carbCount: 1, filter: null, finish: 'steel', tints: [], tintOptions: {}, hide: [], boltOns: [], missing: [], approx: [], units: [] };
  const planB = { kits: [], carb: null, carbCount: 1, filter: null, finish: null, tints: [], tintOptions: {}, hide: [], boltOns: [], missing: [], approx: [], units: [] };

  const gltf1 = await loadGlb('assets/models/parts/i4-sport/header-long.glb');
  const gltf3 = await loadGlb('assets/models/parts/i4-sport/header-long.glb');
  const staleResources = new Set();
  gltf1.scene.traverse((o) => {
    if (o.geometry) {
      staleResources.add(o.geometry);
      o.geometry.addEventListener('dispose', () => staleResources.delete(o.geometry));
    }
    if (o.material) {
      staleResources.add(o.material);
      o.material.addEventListener('dispose', () => staleResources.delete(o.material));
    }
  });
  assert.ok(staleResources.size > 0, 'Test-GLB enthält freizugebende Geometrien/Materialien');

  const deferred = [];
  const payloads = [gltf1, gltf3];
  v._loadGlb = () =>
    new Promise((resolve) => {
      const payload = payloads[deferred.length];
      deferred.push(() => resolve(payload));
    });

  const req1 = v._applyTuning('i4-sport', planA, headerParts, false, ['header']);
  const req2 = v._applyTuning('i4-sport', planB, stock, false, ['header']);
  const req3 = v._applyTuning('i4-sport', planA, headerParts, false, ['header']);
  await req2;
  assert.equal(deferred.length, 2, 'req1 und req3 haben jeweils ein GLB angefordert');

  // req3 wird ZUERST fertig und eingebaut
  deferred[1]();
  await req3;
  assert.equal(applyCalls.length, 1);
  assert.equal(v.model.appliedParts, headerParts);

  // req1 (überholt) trifft DANACH ein: darf NICHT nochmal einbauen und muss alle Ressourcen freigeben
  deferred[0]();
  await req1;

  assert.equal(applyCalls.length, 1, 'applyTuning wurde nur einmal für req3 aufgerufen');
  assert.equal(staleResources.size, 0, 'überholtes Ergebnis von req1 wurde vollständig freigegeben');
  assert.equal(v.model.appliedParts, headerParts);
  assert.equal(v.tuningRequest, 3);
  assert.equal(status.filter((msg) => /konnten nicht geladen werden/.test(msg)).length, 0);
});

test('resize aktualisiert pixelRatio und vergleicht mit Math.floor(w * dpr)', () => {
  const v = Object.create(Engine3DView.prototype);
  let pixelRatio = 1;
  let sizeCalls = 0;
  v.canvas = {
    width: 0,
    height: 0,
    getBoundingClientRect: () => ({ width: 333, height: 221 })
  };
  v.renderer = {
    getPixelRatio: () => pixelRatio,
    setPixelRatio: (r) => { pixelRatio = r; },
    setSize: (w, h) => {
      sizeCalls++;
      v.canvas.width = Math.floor(w * pixelRatio);
      v.canvas.height = Math.floor(h * pixelRatio);
    }
  };
  v.camera = { aspect: 1, updateProjectionMatrix: () => {} };
  const origDpr = globalThis.window.devicePixelRatio;
  globalThis.window.devicePixelRatio = 1.5;
  try {
    v.resize();
    assert.equal(pixelRatio, 1.5);
    assert.equal(sizeCalls, 1);
    assert.equal(v.canvas.width, Math.floor(333 * 1.5));
    assert.equal(v.canvas.height, Math.floor(221 * 1.5));
    // Zweiter Aufruf bei unveränderter Größe & DPR (1.5) darf kein erneutes setSize auslösen
    v.resize();
    assert.equal(sizeCalls, 1);
  } finally {
    globalThis.window.devicePixelRatio = origDpr;
  }
});

test('setPartVisibility schaltet nur Meshes (keine Gruppen mit fremden Kindern) und isolatePart unterdrückt Flammen', () => {
  const v = Object.create(Engine3DView.prototype);
  v.root = new THREE.Group();
  const crankGroup = new THREE.Group();
  crankGroup.userData.partId = 'crankshaft';
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  shaft.userData.partId = 'crankshaft';
  const flywheel = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  flywheel.userData.partId = 'flywheel';
  crankGroup.add(shaft, flywheel);
  const flameDisc = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  v.root.add(crankGroup, flameDisc);
  v.anim = { cylinders: [{ flameDisc }] };
  v.model = { flames: [{ mesh: new THREE.Mesh() }], showAll: () => {} };

  v.setPartVisibility('crankshaft', false);
  assert.equal(shaft.visible, false);
  assert.equal(crankGroup.visible, true, 'Gruppe bleibt sichtbar');
  assert.equal(flywheel.visible, true, 'Schwungrad in derselben Gruppe bleibt sichtbar');

  v.isolatePart('flywheel');
  assert.equal(v._isolatedPartId, 'flywheel');
  assert.equal(flywheel.visible, true);
  assert.equal(shaft.visible, false);
  assert.equal(flameDisc.visible, false);
  assert.equal(v.model.flames[0].mesh.visible, false);

  v.showAllParts();
  assert.equal(v._isolatedPartId, null);
  assert.equal(shaft.visible, true);

  shaft.geometry.dispose();
  shaft.material.dispose();
  flywheel.geometry.dispose();
  flywheel.material.dispose();
  flameDisc.geometry.dispose();
  flameDisc.material.dispose();
});
