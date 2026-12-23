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
