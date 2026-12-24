import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../js/vendor/three/three.module.min.js';
import { Effects } from '../js/drive3d/effects.js';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

test('Qualm altert, verschwindet und bleibt begrenzt', () => {
  const fx = new Effects(new THREE.Scene());
  for (let i = 0; i < 400; i++) fx.puff(v(), v(1), { life: 1 });
  assert.ok(fx.puffs.length <= 240);
  fx.update(0.5, 800);
  assert.ok(fx.puffs[0].p.x > 0.3);
  fx.update(0.6, 800);
  assert.equal(fx.puffs.length, 0);
});

test('Reifenspuren sind zusammenhängend, enden beim Abheben und lassen sich löschen', () => {
  const fx = new Effects(new THREE.Scene());
  for (let x = 0; x <= 5; x++) fx.mark('rl', x, 0, 0);
  assert.equal(fx.marks.count, 5);
  fx.liftMark('rl');
  fx.mark('rl', 6, 0, 0);
  assert.equal(fx.marks.count, 5, 'neuer Ansatz ohne Verbindung zur alten Spur');
  fx.clear();
  assert.equal(fx.marks.count, 0);
});

test('Flammen erscheinen nur bei genug Stärke', () => {
  const fx = new Effects(new THREE.Scene());
  fx.addFlame(new THREE.Group(), v());
  fx.setFlames(0.05);
  assert.ok(!fx.flames[0].visible);
  fx.setFlames(0.8);
  assert.ok(fx.flames[0].visible);
});
