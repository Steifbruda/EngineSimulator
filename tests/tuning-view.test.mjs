import test from 'node:test';
import assert from 'node:assert/strict';
import { EngineSim, preset, stockParts } from './helpers.mjs';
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
