import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../js/vendor/three/three.module.min.js';
import { EngineSim, loadGlb, stockParts } from './helpers.mjs';
import { EngineModel } from '../js/engine3d/engine-models.js';
import { buildCustomEngineModel } from '../js/engine3d/custom-engine.js';
import { loadTuning, planCustomTuning, planTuning } from '../js/engine3d/tuning-kits.js';

globalThis.window = { EngineSim };

const load = (path) => loadGlb(path.replace(/^\.\//, ''));
const categories = new Set(EngineSim.PART_CATEGORIES.map((c) => c.groupId));

const collectIds = (model) => {
  const out = [];
  model.object.traverse((o) => {
    if (o.isMesh && o.userData && o.userData.partId) out.push(o.userData.partId);
  });
  return out;
};

function watch(model) {
  const open = new Set();
  const seen = new Set();
  return {
    open,
    scan() {
      model.object.traverse((o) => {
        for (const r of [o.geometry, o.material]) {
          if (!r || seen.has(r)) continue;
          seen.add(r);
          open.add(r);
          r.addEventListener('dispose', () => open.delete(r));
        }
      });
    }
  };
}

const CUSTOM_ARCHES = [
  { name: 'Inline-1 4T', preset: { id: 'c-i1', type: 'inline', cylinders: 1, boreMm: 90, strokeMm: 62, rodLengthMm: 108, fuelType: 'gasoline', aspiration: 'na' } },
  { name: 'Inline-4 4T Turbo', preset: { id: 'c-i4t', type: 'inline', cylinders: 4, boreMm: 86, strokeMm: 86, rodLengthMm: 144, fuelType: 'gasoline', aspiration: 'turbo', maxBoostBar: 1.4 } },
  { name: 'Inline-6 4T Turbo', preset: { id: 'c-i6t', type: 'inline', cylinders: 6, boreMm: 86, strokeMm: 86, rodLengthMm: 142, fuelType: 'gasoline', aspiration: 'turbo', maxBoostBar: 1.5 } },
  { name: 'Inline-6 Diesel Turbo', preset: { id: 'c-i6d', type: 'inline', cylinders: 6, boreMm: 102, strokeMm: 120, rodLengthMm: 192, fuelType: 'diesel', aspiration: 'turbo', maxBoostBar: 2.0 } },
  { name: 'Inline-2 2-Takt', preset: { id: 'c-2t2', type: 'inline', cylinders: 2, isTwoStroke: true, boreMm: 66, strokeMm: 64, rodLengthMm: 112, fuelType: 'gasoline', aspiration: 'na' } },
  { name: 'Inline-6 2-Takt Turbo', preset: { id: 'c-2t6t', type: 'inline', cylinders: 6, isTwoStroke: true, boreMm: 66, strokeMm: 64, rodLengthMm: 112, fuelType: 'gasoline', aspiration: 'turbo', maxBoostBar: 1.2 } },
  { name: 'V4 2-Takt', preset: { id: 'c-v4-2t', type: 'v', cylinders: 4, bankAngleDeg: 60, isTwoStroke: true, boreMm: 56, strokeMm: 50.6, rodLengthMm: 102, fuelType: 'gasoline', aspiration: 'na' } },
  { name: 'V6 Turbo', preset: { id: 'c-v6t', type: 'v', cylinders: 6, bankAngleDeg: 60, boreMm: 88, strokeMm: 84, rodLengthMm: 144, fuelType: 'gasoline', aspiration: 'turbo' } },
  { name: 'V8 Biturbo', preset: { id: 'c-v8tt', type: 'v', cylinders: 8, bankAngleDeg: 90, boreMm: 86, strokeMm: 86, rodLengthMm: 144, fuelType: 'gasoline', aspiration: 'turbo' } },
  { name: 'V8 Crossplane Supercharged', preset: { id: 'c-v8sc', type: 'v', cylinders: 8, bankAngleDeg: 90, boreMm: 103, strokeMm: 92, rodLengthMm: 155, fuelType: 'gasoline', aspiration: 'supercharger' } },
  { name: 'W12 Twin-Turbo', preset: { id: 'c-w12', type: 'v', isWEngine: true, cylinders: 12, bankAngleDeg: 72, boreMm: 84, strokeMm: 90, rodLengthMm: 150, fuelType: 'gasoline', aspiration: 'turbo' } },
  { name: 'Boxer-6', preset: { id: 'c-b6', type: 'boxer', cylinders: 6, bankAngleDeg: 180, boreMm: 102, strokeMm: 81.5, rodLengthMm: 132, fuelType: 'gasoline', aspiration: 'na' } },
  { name: 'Boxer-6 Turbo', preset: { id: 'c-b6t', type: 'boxer', cylinders: 6, bankAngleDeg: 180, boreMm: 99, strokeMm: 77.5, rodLengthMm: 130, fuelType: 'gasoline', aspiration: 'turbo' } },
  { name: 'Radial-7', preset: { id: 'c-r7', type: 'radial', cylinders: 7, boreMm: 125, strokeMm: 138, rodLengthMm: 245, fuelType: 'gasoline', aspiration: 'na' } },
  { name: 'Wankel-3-Rotor Turbo', preset: { id: 'c-w3t', type: 'rotary', cylinders: 3, boreMm: 80, strokeMm: 80, rodLengthMm: 100, fuelType: 'gasoline', aspiration: 'turbo' } }
];

test('buildCustomEngineModel erzeugt für alle Bauarten eindeutige, finite und animierte 3D-EngineModels ohne Leaks', () => {
  for (const { name, preset } of CUSTOM_ARCHES) {
    const model = new EngineModel(buildCustomEngineModel(preset));
    const res = watch(model);
    res.scan();

    const ids = collectIds(model);
    assert.ok(ids.length >= 12, `${name}: zu wenige Teile (${ids.length})`);
    assert.equal(new Set(ids).size, ids.length, `${name}: doppelte partIds`);

    for (const p of model.parts) {
      assert.ok(p.obj.userData.label, `${name}: fehlendes Label an ${p.obj.userData.partId}`);
      assert.ok(categories.has(p.obj.userData.workshopGroup), `${name}: ungültige Kategorie ${p.obj.userData.workshopGroup} an ${p.obj.userData.partId}`);
      const geo = p.obj.geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      const b = geo.boundingBox;
      for (const n of [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z]) {
        assert.ok(Number.isFinite(n), `${name}: NaN/Infinity in ${p.obj.userData.partId}`);
      }
    }

    // Bewegung bei pose(0) -> pose(90) -> pose(180)
    const snap = () => model.parts.map((p) => ({ pos: p.obj.position.clone(), quat: p.obj.quaternion.clone(), sz: p.obj.scale.z }));
    model.pose(0, { throttle: 0, spin: 0, starter: 0, starterAngle: 0 });
    const s0 = snap();
    model.pose(120, { throttle: 1, spin: 1.5, starter: 1, starterAngle: 2.0, boostNorm: 0.8 });
    const s1 = snap();
    let moved = 0;
    for (let i = 0; i < s0.length; i++) {
      if (s0[i].pos.distanceTo(s1[i].pos) > 1e-4 || Math.abs(s0[i].quat.dot(s1[i].quat)) < 0.999 || Math.abs(s0[i].sz - s1[i].sz) > 1e-4) {
        moved++;
      }
    }
    assert.ok(moved >= 5, `${name}: zu wenig bewegliche Teile (${moved})`);

    // Brennraumflammen (inkl. Wankel!)
    assert.ok(model.flames.length >= preset.cylinders, `${name}: fehlende Brennraumflammen (${model.flames.length}/${preset.cylinders})`);
    model.glow(
      Array.from({ length: preset.cylinders }, () => ({ flameIntensity: 0.9 })),
      0.7,
      true,
      null,
      0.85
    );
    assert.ok(model.flames.some((f) => f.mesh.visible), `${name}: Brennraumflammen werden nicht sichtbar`);

    // Transparenz & Explosion
    model.setTransparent(true);
    model.pose(90, { explode: 1 });
    model.setTransparent(false);

    // 0 Leaks beim dispose()
    model.dispose();
    assert.equal(res.open.size, 0, `${name}: ${res.open.size} nicht freigegebene Ressourcen nach dispose()`);
  }
});

test('planCustomTuning baut alle prozeduralen Anbauteile ein, animiert sie und räumt sauber auf', async () => {
  const preset = { id: 'custom-i4t', type: 'inline', cylinders: 4, boreMm: 86, strokeMm: 86, rodLengthMm: 144, fuelType: 'gasoline', aspiration: 'turbo', maxBoostBar: 1.2 };
  const stock = EngineSim.getDefaultPartsForPreset(preset);
  const tunedParts = {
    ...stock,
    turboCharger: 'single_k04',
    wastegate: 'forged_diverter',
    coolingSystem: 'cool_alu',
    transmission: 'manual_6',
    finalDrive: 'fd_short',
    muffler: 'muf_valve_open',
    oilSystem: 'oil_drysump',
    fuelRegulator: 'reg_race_50',
    vvlSystem: 'vvt_dual',
    camshaft: 'cam_race',
    injectors: 'inj_1200'
  };
  const model = new EngineModel(buildCustomEngineModel(preset, tunedParts));
  const res = watch(model);
  res.scan();
  const plan = planCustomTuning(preset, tunedParts, stock);
  const added = model.applyTuning({ plan, kits: [], units: {}, filter: null });
  assert.ok(added.length > 5, 'Umbauteile wurden hinzugefügt');

  const ids = collectIds(model);
  for (const expected of ['radiator_fan', 'driveshaft_rot', 'bov_piston', 'fuel_reg_needle', 'drysump_pulley_rot', 'exhaust_valve_flap_1', 'vvt_phaser_1']) {
    assert.ok(ids.some((id) => id.startsWith(expected)), `fehlendes animiertes Anbauteil: ${expected}`);
  }

  model.pose(0, { fanAngle: 0, driveAngle: 0, bovPulse: 0, exhaustValve: 0, fuelPressureNorm: 0 });
  const before = new Map(model.parts.map((p) => [p.obj.userData.partId, { pos: p.obj.position.clone(), quat: p.obj.quaternion.clone() }]));
  model.pose(90, { fanAngle: 1.2, driveAngle: 0.9, bovPulse: 1, exhaustValve: 1, fuelPressureNorm: 0.95 });
  for (const checkId of ['radiator_fan', 'driveshaft_rot', 'bov_piston', 'fuel_reg_needle', 'drysump_pulley_rot', 'exhaust_valve_flap_1', 'vvt_phaser_1']) {
    const p = model.parts.find((x) => x.obj.userData.partId.startsWith(checkId));
    assert.ok(p, `fehlt: ${checkId}`);
    const b = before.get(p.obj.userData.partId);
    assert.ok(
      p.obj.position.distanceTo(b.pos) > 1e-4 || Math.abs(p.obj.quaternion.dot(b.quat)) < 0.999,
      `${checkId} hat sich bei pose() nicht bewegt`
    );
  }

  res.scan();
  model.dispose();
  assert.equal(res.open.size, 0, 'keine Ressourcen-Leaks nach Custom-Tuning dispose()');
});

test('GLB-Detailmodelle erhalten Auto-Kinematik (starter_pinion, vtg_vanes, carb_slide_spring) und Wankel-Flammen', async () => {
  // starter_pinion in i4-sport.glb
  const i4 = new EngineModel(await loadGlb('assets/models/engines/i4-sport.glb'));
  const pinion = i4.parts.find((p) => p.obj.userData.partId === 'starter_pinion');
  assert.ok(pinion && pinion.k && pinion.k.t === 'starter', 'starter_pinion hat Auto-Kinematik');
  i4.pose(0, { starter: 0, starterAngle: 0 });
  const pPos0 = pinion.obj.position.clone();
  const pQuat0 = pinion.obj.quaternion.clone();
  i4.pose(0, { starter: 1, starterAngle: 1.5 });
  assert.ok(pinion.obj.position.distanceTo(pPos0) > 0.005, 'starter_pinion rückt ein');
  assert.ok(Math.abs(pinion.obj.quaternion.dot(pQuat0)) < 0.99, 'starter_pinion dreht sich');
  i4.dispose();

  // vtg_vanes in tdi-19-pd.glb
  const tdi = new EngineModel(await loadGlb('assets/models/engines/tdi-19-pd.glb'));
  const vtg = tdi.parts.find((p) => p.obj.userData.partId === 'vtg_vanes');
  assert.ok(vtg && vtg.k && vtg.k.t === 'vtg', 'vtg_vanes hat Auto-Kinematik');
  tdi.pose(0, { boostNorm: 0, throttle: 0 });
  const vQuat0 = vtg.obj.quaternion.clone();
  tdi.pose(0, { boostNorm: 1, throttle: 1 });
  assert.ok(Math.abs(vtg.obj.quaternion.dot(vQuat0)) < 0.999, 'vtg_vanes schwenkt mit Ladedruck');
  tdi.dispose();

  // carb_slide_spring in 2t-250-single.glb
  const ts = new EngineModel(await loadGlb('assets/models/engines/2t-250-single.glb'));
  const spr = ts.parts.find((p) => p.obj.userData.partId === 'carb_slide_spring_1');
  assert.ok(spr && spr.k && spr.k.t === 'spr_sl', 'carb_slide_spring_1 hat Auto-Kinematik');
  ts.pose(0, { throttle: 0 });
  const sz0 = spr.obj.scale.z;
  ts.pose(0, { throttle: 1 });
  assert.ok(spr.obj.scale.z < sz0 * 0.85, 'carb_slide_spring_1 komprimiert bei Vollgas');
  ts.dispose();

  // Wankel-Brennraumflammen in wankel-13b.glb
  const wankel = new EngineModel(await loadGlb('assets/models/engines/wankel-13b.glb'));
  assert.equal(wankel.flames.length, 2, 'wankel-13b hat 2 Brennraumflammen');
  wankel.glow([{ flameIntensity: 0.9 }, { flameIntensity: 0.1 }], 0.4, true, null, 0.7);
  assert.ok(wankel.flames[0].mesh.visible, 'Wankel-Rotor-1 Flamme sichtbar');
  wankel.dispose();
});

test('Diesel-Stacks Regenklappe, Wastegate-Ventil und Drehschieber-Scheibe sind im GLB-Umbau animiert', async () => {
  const stock = stockParts('i4-diesel');
  const m = new EngineModel(await loadGlb('assets/models/engines/i4-diesel.glb'));
  const plan = planTuning('i4-diesel', { ...stock, muffler: 'muf_dual_stacks', wastegate: 'external_screamer' }, stock);
  m.applyTuning(await loadTuning('i4-diesel', plan, load));
  const flap = m.parts.find((p) => p.obj.userData.partId.startsWith('stack_rain_flap_'));
  const wg = m.parts.find((p) => p.obj.userData.partId.startsWith('wastegate_valve_'));
  assert.ok(flap && flap.k && flap.k.t === 'flap', 'Regenklappe animiert');
  assert.ok(wg && wg.k && wg.k.t === 'wg', 'Wastegate-Ventil animiert');
  m.pose(0, { exhaustFlow: 0, wastegateOpen: 0 });
  const fq0 = flap.obj.quaternion.clone();
  const wp0 = wg.obj.position.clone();
  m.pose(45, { exhaustFlow: 1.0, wastegateOpen: 1.0 });
  assert.ok(Math.abs(flap.obj.quaternion.dot(fq0)) < 0.99, 'Regenklappe öffnet mit Abgasstrom');
  assert.ok(wg.obj.position.distanceTo(wp0) > 0.004, 'Wastegate-Ventil öffnet');
  m.dispose();
});

test('2-Takt Turbo (6-Zyl.) besitzt geschlossenes Plenum, Bar-and-Plate-LLK, keine 6 offenen Filter & überlappungsfreie Zylinder', () => {
  const preset = { id: 'c-2t6t-check', type: 'inline', cylinders: 6, isTwoStroke: true, boreMm: 66, strokeMm: 64, rodLengthMm: 112, fuelType: 'gasoline', aspiration: 'turbo', maxBoostBar: 1.2 };
  const model = new EngineModel(buildCustomEngineModel(preset));
  const ids = new Set(collectIds(model));

  for (const required of ['intake_manifold', 'throttle_body', 'intercooler_tubes', 'intercooler_fins', 'turbine_housing_1', 'compressor_housing_1', 'charge_pipe_hot_1', 'charge_pipe_cold', 'air_filter_1', 'air_filter_cap_1', 'downpipe_1', 'lambda_sensor_1']) {
    assert.ok(ids.has(required), `fehlendes Bauteil beim 6-Zyl. 2-Takt Turbo: ${required}`);
  }
  for (let i = 2; i <= 6; i++) {
    assert.ok(!ids.has(`air_filter_${i}`), `unerwarteter offener Einzelfilter air_filter_${i} beim aufgeladenen 2-Takter`);
  }

  // Überlappungsfreiheit der 6 Kühlrippen-Zylinder entlang X
  const cylBoxes = [];
  for (let i = 1; i <= 6; i++) {
    const p = model.parts.find((x) => x.obj.userData.partId === `cylinder_${i}`);
    assert.ok(p, `cylinder_${i} fehlt`);
    p.obj.updateWorldMatrix(true, false);
    const b = new THREE.Box3().setFromObject(p.obj);
    cylBoxes.push(b);
  }
  cylBoxes.sort((a, b) => a.min.x - b.min.x);
  for (let i = 0; i < cylBoxes.length - 1; i++) {
    assert.ok(cylBoxes[i].max.x <= cylBoxes[i + 1].min.x + 0.002, `Zylinder ${i + 1} und ${i + 2} überlappen sich in X`);
  }

  model.dispose();
});

test('V4 2-Takt Turbo, COP-Zündspulen-Höhe, Diesel-Leitungen & timing_cover/valve_cover_bolts', () => {
  // V4 2-Takt Turbo: geschlossenes Plenum + 2 Abgaskrümmer + 2 Turbos
  const v4t = new EngineModel(buildCustomEngineModel({
    id: 'c-v4-2tt', type: 'v', cylinders: 4, bankAngleDeg: 90, isTwoStroke: true,
    boreMm: 56, strokeMm: 50.6, rodLengthMm: 102, fuelType: 'gasoline', aspiration: 'turbo'
  }));
  const v4Ids = new Set(collectIds(v4t));
  for (const id of ['intake_manifold', 'exhaust_manifold_1', 'exhaust_manifold_2', 'turbine_housing_1', 'turbine_housing_2']) {
    assert.ok(v4Ids.has(id), `V4 2T Turbo fehlt: ${id}`);
  }
  v4t.dispose();

  // Inline-6 4T Turbo: COP-Zündspulen bündig auf Ventildeckel + valve_cover_bolts + timing_cover
  const i6 = new EngineModel(buildCustomEngineModel({
    id: 'c-i6-cop', type: 'inline', cylinders: 6,
    boreMm: 86, strokeMm: 86, rodLengthMm: 142, fuelType: 'gasoline', aspiration: 'turbo'
  }));
  const i6Ids = new Set(collectIds(i6));
  assert.ok(i6Ids.has('valve_cover_bolts'), 'valve_cover_bolts fehlt');
  assert.ok(i6Ids.has('timing_cover'), 'timing_cover fehlt');
  const vc = i6.parts.find((p) => p.obj.userData.partId === 'valve_cover');
  const coil = i6.parts.find((p) => p.obj.userData.partId === 'ignition_coil_1');
  assert.ok(vc && coil);
  i6.object.updateMatrixWorld(true);
  const vcBox = new THREE.Box3().setFromObject(vc.obj);
  const coilBox = new THREE.Box3().setFromObject(coil.obj);
  assert.ok(Math.abs(coilBox.max.y - vcBox.max.y) < 0.035, `COP-Zündspule schwebt (${coilBox.max.y.toFixed(3)} vs VC ${vcBox.max.y.toFixed(3)})`);
  i6.dispose();

  // Diesel Common-Rail: fuel_line_1..6 vorhanden
  const d6 = new EngineModel(buildCustomEngineModel({
    id: 'c-i6-diesel', type: 'inline', cylinders: 6,
    boreMm: 102, strokeMm: 120, rodLengthMm: 192, fuelType: 'diesel', aspiration: 'turbo'
  }));
  const d6Ids = new Set(collectIds(d6));
  for (let i = 1; i <= 6; i++) {
    assert.ok(d6Ids.has(`fuel_line_${i}`), `Diesel Hochdruckleitung fuel_line_${i} fehlt`);
  }
  d6.dispose();
});

test('Sauger-Abgasanlage: echter Fächerkrümmer, koaxiale vertikale Downpipe & Katalysator (R6, V8, Wankel)', () => {
  const cases = [
    { name: 'R6 Sauger', preset: { id: 'c-i6-na', type: 'inline', cylinders: 6, boreMm: 86, strokeMm: 86, rodLengthMm: 142, fuelType: 'gasoline', aspiration: 'na' }, sf: '' },
    { name: 'V8 Sauger', preset: { id: 'c-v8-na', type: 'v', cylinders: 8, bankAngleDeg: 90, boreMm: 92, strokeMm: 86, rodLengthMm: 148, fuelType: 'gasoline', aspiration: 'na' }, sf: '_1' },
    { name: 'Wankel 3-Rotor Sauger', preset: { id: 'c-w3-na', type: 'rotary', cylinders: 3, boreMm: 80, strokeMm: 80, rodLengthMm: 100, fuelType: 'gasoline', aspiration: 'na' }, sf: '' }
  ];
  for (const { name, preset, sf } of cases) {
    const model = new EngineModel(buildCustomEngineModel(preset));
    model.object.updateMatrixWorld(true);
    const em = model.parts.find((p) => p.obj.userData.partId === `exhaust_manifold${sf}`);
    const dp = model.parts.find((p) => p.obj.userData.partId === `downpipe${sf}`);
    const cat = model.parts.find((p) => p.obj.userData.partId === `catalyst${sf}`);
    const lam = model.parts.find((p) => p.obj.userData.partId === `lambda_sensor${sf}`);
    assert.ok(em && dp && cat && lam, `${name}: Abgas-Bauteile fehlen`);

    const emBox = new THREE.Box3().setFromObject(em.obj);
    const dpBox = new THREE.Box3().setFromObject(dp.obj);
    const catBox = new THREE.Box3().setFromObject(cat.obj);
    const dpC = dpBox.getCenter(new THREE.Vector3());
    const catC = catBox.getCenter(new THREE.Vector3());
    const catSz = catBox.getSize(new THREE.Vector3());
    const dpSz = dpBox.getSize(new THREE.Vector3());

    // Katalysator & Downpipe stehen vertikal und sind koaxial (im Welt-/Y-up-Raum ist Z-up => Y-Achse!)
    assert.ok(dpSz.y > dpSz.x && dpSz.y > dpSz.z, `${name}: Downpipe steht nicht vertikal`);
    assert.ok(Math.abs(catC.x - dpC.x) < 0.025 && Math.abs(catC.z - dpC.z) < 0.025, `${name}: Katalysator nicht koaxial zu Downpipe`);
    assert.ok(catSz.y >= catSz.x * 0.8, `${name}: Katalysator liegt quer (${catSz.x.toFixed(3)} vs ${catSz.y.toFixed(3)})`);
    assert.ok(emBox.intersectsBox(dpBox.clone().expandByScalar(0.03)), `${name}: Downpipe hat Spalt zum Krümmer`);
    model.dispose();
  }
});

test('replaceBaseMounts tauscht prozedurale Lader gegen echte Blender-GLB-Einheiten (turbo, turbo-m, turbo-vtg) ohne Leaks', async () => {
  const turboGltf = await loadGlb('assets/models/parts/units/turbo.glb');
  const turboMGltf = await loadGlb('assets/models/parts/units/turbo-m.glb');
  const turboVtgGltf = await loadGlb('assets/models/parts/units/turbo-vtg.glb');
  const loadedUnits = {
    turbo: turboGltf.scene,
    'turbo-m': turboMGltf.scene,
    'turbo-vtg': turboVtgGltf.scene
  };

  // Custom V8 Biturbo nutzt turbo + turbo-m
  const v8Preset = { id: 'c-v8-glb-swap', type: 'v', cylinders: 8, bankAngleDeg: 90, boreMm: 86, strokeMm: 86, rodLengthMm: 144, fuelType: 'gasoline', aspiration: 'turbo' };
  const v8Stock = EngineSim.getDefaultPartsForPreset(v8Preset);
  const v8Model = new EngineModel(buildCustomEngineModel(v8Preset, v8Stock));
  const res = watch(v8Model);
  res.scan();
  assert.ok(v8Model.root.userData.customUnitMounts.length === 2, 'V8 Biturbo meldet 2 Mounts');
  const ok = v8Model.replaceBaseMounts(loadedUnits);
  assert.equal(ok, true);
  res.scan();
  const ids = collectIds(v8Model);
  assert.equal(new Set(ids).size, ids.length, 'keine doppelten partIds nach GLB-Swap');
  assert.ok(ids.includes('turbine_housing_1') && ids.includes('turbine_housing_2'));

  // Spin-Animation an GLB-Turborädern prüfen
  const cw = v8Model.parts.find((p) => p.obj.userData.partId === 'compressor_wheel_1');
  v8Model.pose(0, { spin: 0 });
  const q0 = cw.obj.quaternion.clone();
  v8Model.pose(0, { spin: 1.5 });
  assert.ok(Math.abs(cw.obj.quaternion.dot(q0)) < 0.99, 'GLB Verdichterrad dreht sich');

  // Tuning anwenden + rückbauen: GLB-Turbo bleibt erhalten
  const plan = planCustomTuning(v8Preset, { ...v8Stock, camshaft: 'cam_race' }, v8Stock);
  v8Model.applyTuning({ plan, kits: [], units: {}, filter: null });
  v8Model.applyTuning({ plan: planCustomTuning(v8Preset, v8Stock, v8Stock), kits: [], units: {}, filter: null });
  assert.ok(collectIds(v8Model).includes('compressor_housing_1'), 'GLB-Turbo bleibt nach Tuning-Rückbau erhalten');

  res.scan();
  v8Model.dispose();
  assert.equal(res.open.size, 0, '0 Leaks nach replaceBaseMounts + applyTuning + dispose');

  // Diesel I4 nutzt turbo-vtg mit beweglichen Leitschaufeln
  const dPreset = { id: 'c-d4-vtg', type: 'inline', cylinders: 4, boreMm: 86, strokeMm: 86, rodLengthMm: 144, fuelType: 'diesel', aspiration: 'turbo' };
  const dModel = new EngineModel(buildCustomEngineModel(dPreset));
  const dRes = watch(dModel);
  dRes.scan();
  assert.equal(dModel.replaceBaseMounts(loadedUnits), true);
  const vtg = dModel.parts.find((p) => p.obj.userData.partId === 'vtg_vanes_1');
  assert.ok(vtg && vtg.k && vtg.k.t === 'vtg', 'GLB VTG-Leitschaufeln sind animiert');
  dRes.scan();
  dModel.dispose();
  assert.equal(dRes.open.size, 0, '0 Leaks nach Diesel VTG GLB-Swap');
});

test('Custom I4 Turbo trifft i4-sport.glb Proportionen (breiter DOHC-Kopf, zentrierter Turbo, kompakter Krümmer)', () => {
  const model = new EngineModel(buildCustomEngineModel({
    id: 'c-i4-parity', type: 'inline', cylinders: 4, boreMm: 86, strokeMm: 86, rodLengthMm: 144, fuelType: 'gasoline', aspiration: 'turbo'
  }));
  const byId = (id) => model.parts.find((p) => p.obj.userData.partId === id);
  const localBox = (id) => {
    const p = byId(id);
    assert.ok(p, `${id} fehlt`);
    p.obj.geometry.computeBoundingBox();
    return p.obj.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().compose(p.pos, p.quat, p.scale));
  };

  const head = localBox('cylinder_head');
  const headSz = head.getSize(new THREE.Vector3());
  assert.ok(headSz.y >= 0.155 && headSz.y <= 0.185, `DOHC-Kopfbreite i4-sport-nah: ${headSz.y.toFixed(3)}`);
  assert.ok(headSz.z >= 0.110 && headSz.z <= 0.138, `DOHC-Kopfhöhe i4-sport-nah: ${headSz.z.toFixed(3)}`);

  const vc = localBox('valve_cover');
  const vcC = vc.getCenter(new THREE.Vector3());
  assert.ok(vc.getSize(new THREE.Vector3()).y >= headSz.y * 0.96, 'Ventildeckel nutzt volle Kopfbreite');

  const turbo = localBox('turbo_center_housing_1');
  const turboC = turbo.getCenter(new THREE.Vector3());
  assert.ok(Math.abs(turboC.x) < 0.035, `Turbo X nahe Mitte: ${turboC.x.toFixed(3)}`);
  assert.ok(turboC.y > 0.18 && turboC.y < 0.26, `Turbo Y frei neben Kopf: ${turboC.y.toFixed(3)}`);

  const p1 = localBox('piston_1').getCenter(new THREE.Vector3());
  const p4 = localBox('piston_4').getCenter(new THREE.Vector3());
  const mani = localBox('exhaust_manifold');
  assert.ok(mani.min.x >= p1.x - 0.045 && mani.max.x <= p4.x + 0.045, `Abgaskrümmer steht nicht über Zyl 1/4 hinaus (${mani.min.x.toFixed(3)}..${mani.max.x.toFixed(3)})`);

  const im = localBox('intake_manifold');
  assert.ok(im.min.z > 0.22 && im.max.z >= vcC.z, `Ansaugplenum hoch & geschwungen (${im.min.z.toFixed(3)}..${im.max.z.toFixed(3)})`);
  model.dispose();
});

test('Workshop water_air Ladeluftkühler sitzt eng vor dem Block (kein schwebender Kühler) auf Custom I4 Turbo & i4-sport', async () => {
  // 1. Custom I4 Turbo + water_air
  const preset = { id: 'c-i4-w2a', type: 'inline', cylinders: 4, boreMm: 86, strokeMm: 86, rodLengthMm: 144, fuelType: 'gasoline', aspiration: 'turbo', maxBoostBar: 1.4 };
  const stock = EngineSim.getDefaultPartsForPreset(preset);
  const parts = { ...stock, turboCharger: 'single_k04', intercooler: 'water_air' };
  const cModel = new EngineModel(buildCustomEngineModel(preset, parts));
  const cRes = watch(cModel);
  cRes.scan();
  cModel.applyTuning({ plan: planCustomTuning(preset, parts, stock), kits: [], units: {}, filter: null });
  cRes.scan();
  const cBodyFront = Math.min(...cModel.parts.filter((p) => !/^(intercooler_|charge_pipe_)/.test(p.obj.userData.partId)).map((p) => {
    p.obj.geometry.computeBoundingBox();
    return p.obj.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().compose(p.pos, p.quat, p.scale)).min.x;
  }));
  const cW2a = cModel.parts.find((p) => p.obj.userData.partId.startsWith('intercooler_w2a'));
  assert.ok(cW2a, 'Custom intercooler_w2a fehlt');
  cW2a.obj.geometry.computeBoundingBox();
  const cW2aBox = cW2a.obj.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().compose(cW2a.pos, cW2a.quat, cW2a.scale));
  assert.ok(cBodyFront - cW2aBox.min.x < 0.25, `Custom W2A/Wärmetauscher nicht zu weit vor dem Motor (${(cBodyFront - cW2aBox.min.x).toFixed(3)}m)`);
  cModel.dispose();
  assert.equal(cRes.open.size, 0, '0 Leaks Custom water_air');

  // 2. i4-sport + single_gt30 + water_air
  const i4Stock = stockParts('i4-sport');
  const i4Parts = { ...i4Stock, turboCharger: 'single_gt30', intercooler: 'water_air' };
  const i4Model = new EngineModel(await loadGlb('assets/models/engines/i4-sport.glb'));
  const i4Res = watch(i4Model);
  i4Res.scan();
  const i4Plan = planTuning('i4-sport', i4Parts, i4Stock);
  i4Model.applyTuning(await loadTuning('i4-sport', i4Plan, load));
  i4Res.scan();
  const i4BodyFront = Math.min(...i4Model.parts.filter((p) => !/^(intercooler_|charge_pipe_)/.test(p.obj.userData.partId)).map((p) => {
    p.obj.geometry.computeBoundingBox();
    return p.obj.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().compose(p.pos, p.quat, p.scale)).min.x;
  }));
  const i4W2aParts = i4Model.parts.filter((p) => p.obj.userData.partId.startsWith('intercooler_w2a'));
  assert.ok(i4W2aParts.length > 0, 'i4-sport intercooler_w2a fehlt');
  const i4W2aMinX = Math.min(...i4W2aParts.map((p) => {
    p.obj.geometry.computeBoundingBox();
    return p.obj.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().compose(p.pos, p.quat, p.scale)).min.x;
  }));
  assert.ok(i4BodyFront - i4W2aMinX < 0.25, `i4-sport W2A/Wärmetauscher zu weit vor dem Block (${(i4BodyFront - i4W2aMinX).toFixed(3)}m)`);
  i4Model.dispose();
  assert.equal(i4Res.open.size, 0, '0 Leaks i4-sport water_air');
});

test('360°-Kapselung: keine freiliegenden Pleuel, Kolben oder schwebenden Zylinder in allen Bauarten (inkl. 2-Takt Langpleuel, Boxer & Stern)', () => {
  const cases = [
    { name: 'I4 4T std',          p: { id: 'seal-i4',   type: 'inline', cylinders: 4,  boreMm: 86,  strokeMm: 86,   rodLengthMm: 144, aspiration: 'turbo' } },
    { name: 'I4 4T longstroke',   p: { id: 'seal-i4l',  type: 'inline', cylinders: 4,  boreMm: 76,  strokeMm: 108,  rodLengthMm: 160, aspiration: 'turbo' } },
    { name: 'I6 4T bigdiesel',    p: { id: 'seal-i6d',  type: 'inline', cylinders: 6,  boreMm: 102, strokeMm: 120,  rodLengthMm: 192, fuelType: 'diesel', aspiration: 'turbo' } },
    { name: 'V8 4T',              p: { id: 'seal-v8',   type: 'v',      cylinders: 8,  bankAngleDeg: 90, boreMm: 86, strokeMm: 86, rodLengthMm: 144, aspiration: 'turbo' } },
    { name: 'W12 4T',             p: { id: 'seal-w12',  type: 'v',      isWEngine: true, cylinders: 12, bankAngleDeg: 72, boreMm: 84, strokeMm: 90, rodLengthMm: 150, aspiration: 'turbo' } },
    { name: 'Boxer-6 4T',         p: { id: 'seal-b6',   type: 'boxer',  cylinders: 6,  bankAngleDeg: 180, boreMm: 99, strokeMm: 77.5, rodLengthMm: 130, aspiration: 'turbo' } },
    { name: 'I6 2T std',          p: { id: 'seal-2t6',  type: 'inline', cylinders: 6,  isTwoStroke: true, boreMm: 66, strokeMm: 64, rodLengthMm: 112, aspiration: 'turbo' } },
    { name: 'I6 2T longrod',      p: { id: 'seal-2t6l', type: 'inline', cylinders: 6,  isTwoStroke: true, boreMm: 66, strokeMm: 64, rodLengthMm: 140, aspiration: 'turbo' } },
    { name: 'V4 2T',              p: { id: 'seal-2tv4', type: 'v',      cylinders: 4,  bankAngleDeg: 60, isTwoStroke: true, boreMm: 56, strokeMm: 50.6, rodLengthMm: 102, aspiration: 'turbo' } },
    { name: 'Boxer-4 2T',         p: { id: 'seal-2tb4', type: 'boxer',  cylinders: 4,  bankAngleDeg: 180, isTwoStroke: true, boreMm: 76, strokeMm: 70, rodLengthMm: 126, aspiration: 'turbo' } },
    { name: 'Radial-7',           p: { id: 'seal-r7',   type: 'radial', cylinders: 7,  boreMm: 125, strokeMm: 138, rodLengthMm: 245, aspiration: 'na' } }
  ];
  const shellRe = /^(engine_block|crankcase|crankcase_left|crankcase_right|oil_pan|cylinder_\d+|cylinder_head(_\d+)?)$/;

  for (const { name, p } of cases) {
    const m = new EngineModel(buildCustomEngineModel(p));
    const shellBoxes = [];
    for (const pt of m.parts) {
      if (!shellRe.test(pt.obj.userData.partId)) continue;
      pt.obj.geometry.computeBoundingBox();
      shellBoxes.push(pt.obj.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().compose(pt.pos, pt.quat, pt.scale)));
    }
    if (p.isTwoStroke) {
      const caseBox = new THREE.Box3();
      for (const pt of m.parts) {
        if (!/^crankcase_(left|right)$/.test(pt.obj.userData.partId)) continue;
        pt.obj.geometry.computeBoundingBox();
        caseBox.union(pt.obj.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().compose(pt.pos, pt.quat, pt.scale)));
      }
      const c1 = m.parts.find((pt) => pt.obj.userData.partId === 'cylinder_1');
      c1.obj.geometry.computeBoundingBox();
      const cylBox = c1.obj.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().compose(c1.pos, c1.quat, c1.scale));
      assert.ok(cylBox.intersectsBox(caseBox), `${name}: cylinder_1 schwebt über dem Kurbelgehäuse`);
    }

    let worstExposed = 0;
    let worstInfo = '';
    const v = new THREE.Vector3();
    const clamped = new THREE.Vector3();
    for (let deg = 0; deg < 360; deg += 30) {
      m.pose(deg);
      for (const pt of m.parts) {
        if (!/^(conrod_1|conrod_cap_1|piston_1)$/.test(pt.obj.userData.partId)) continue;
        const pos = pt.obj.geometry.attributes.position;
        const mat = new THREE.Matrix4().compose(pt.obj.position, pt.obj.quaternion, pt.obj.scale);
        for (let i = 0; i < pos.count; i += 4) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mat);
          let minDist = Infinity;
          for (const sb of shellBoxes) {
            clamped.copy(v).clamp(sb.min, sb.max);
            const d = v.distanceTo(clamped);
            if (d < minDist) minDist = d;
          }
          if (minDist > worstExposed) {
            worstExposed = minDist;
            worstInfo = `${pt.obj.userData.partId}@${deg}°`;
          }
        }
      }
    }
    assert.ok(worstExposed < 0.002, `${name}: ${worstInfo} ragt ${(worstExposed * 1000).toFixed(1)}mm aus dem Gehäuse heraus`);
    m.dispose();
  }
});

test('Auspuffflammen, Endrohr-Ausrichtung und Heiß-/Kalt-Glow stimmen über alle GLB-, Simson-, Custom-Motoren und Auspuff-Variationen', async () => {
  const fs = await import('node:fs');
  const { buildSimsonEngineModel } = await import('../js/engine3d/simson-engine.js');
  const presets = EngineSim.PRESETS || [];
  const allGlbIds = fs.readdirSync('./assets/models/engines')
    .filter((f) => f.endsWith('.glb'))
    .map((f) => f.replace(/\.glb$/, ''));

  const BAD_HOT_PART = /^(muffler|silencer|exhaust_mid|exhaust_valve_flap|stack_rain_flap)/;
  const BAD_HOT_MAT = /^(keramik|kunststoff|gummi|carbon|chrom|alu|alu_glatt|aluguss|silikon_|filter_|schild|dunkel|schwarz|messing|rot|blau|gelb|gruen|orange|weiss|milchig)/;

  const checkHotMats = (model, label) => {
    for (const p of model.parts) {
      if (!model.hotMats.includes(p.obj.material)) continue;
      const pid = p.obj.userData.partId || '';
      const mn = (p.obj.material && p.obj.material.name) || '';
      assert.ok(!BAD_HOT_PART.test(pid), `${label}: kaltes Abgasteil in hotMats: ${pid} (${mn})`);
      assert.ok(!BAD_HOT_MAT.test(mn), `${label}: unzulässiges Material in hotMats: ${pid} (${mn})`);
    }
  };

  // 1. Alle 65 GLB- & Simson-Modelle im Serienzustand
  for (const id of [...allGlbIds, 'simson-s51-m541', 'simson-bb130']) {
    const preset = presets.find((e) => e.id === id);
    const gltf = id.startsWith('simson-') ? buildSimsonEngineModel(preset) : await load(`./assets/models/engines/${id}.glb`);
    const m = new EngineModel(gltf);
    assert.ok(m.exhaustFlames.length >= 1, `${id}: mindestens 1 Serien-Auspuffflamme erwartet`);
    checkHotMats(m, `stock:${id}`);
    m.dispose();
  }

  // 2. Alle 15 Custom-Bauarten im Serienzustand (inkl. I6 2T Vorwärts-/Rückwärts-Prüfung)
  for (const { name, preset } of CUSTOM_ARCHES) {
    const m = new EngineModel(buildCustomEngineModel(preset));
    assert.ok(m.exhaustFlames.length >= 1, `custom:${name}: mindestens 1 Auspuffflamme erwartet`);
    if (name === 'Inline-6 2-Takt') {
      assert.equal(m.exhaustFlames.length, 6, 'I6 2T: 6 Auspuffflammen erwartet');
      for (const f of m.exhaustFlames) {
        const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(f.group.quaternion);
        assert.ok(dir.x > 0.5, `I6 2T: Flamme zeigt rückwärts (${dir.toArray().map((n) => n.toFixed(2))})`);
      }
    }
    checkHotMats(m, `custom:${name}`);
    m.dispose();
  }

  // 3. Alle Midpipe- & Muffler-Variationen auf i4-sport prüfen
  const i4Preset = presets.find((e) => e.id === 'i4-sport');
  const i4Stock = stockParts('i4-sport');
  const variants = [
    { midpipe: 'mid_xpipe', muffler: 'muf_valve_open', count: 2, axis: 'x', min: 0.8 },
    { midpipe: 'mid_xpipe', muffler: 'muf_touring', count: 4, axis: 'x', min: 0.8 },
    { midpipe: 'mid_hpipe', muffler: 'muf_twinloop', count: 4, axis: 'x', min: 0.5 },
    { midpipe: 'mid_stock', muffler: 'muf_sport', count: 1, axis: 'x', min: 0.8 },
    { midpipe: 'mid_sport', muffler: 'muf_stock', count: 1, axis: 'x', min: 0.8 },
    { midpipe: 'mid_sport', muffler: 'muf_sport', count: 1, axis: 'x', min: 0.8 },
    { midpipe: 'mid_straight', muffler: 'muf_titanium', count: 1, axis: 'x', min: 0.8 },
    { midpipe: 'mid_straight', muffler: 'muf_akra', count: 1, axis: 'x', min: 0.8 },
    { midpipe: 'mid_straight', muffler: 'muf_tdi_owl', count: 1, axis: 'x', min: 0.6 },
    { midpipe: 'mid_xpipe', muffler: 'muf_sidepipes', count: 2, axis: 'x', min: 0.8 },
    { midpipe: 'mid_xpipe', muffler: 'muf_dual_stacks', count: 2, axis: 'z', min: 0.8 },
    { midpipe: 'mid_straight', muffler: 'muf_hoodstack', count: 1, axis: 'z', min: 0.8 }
  ];
  for (const v of variants) {
    const m = new EngineModel(await load('./assets/models/engines/i4-sport.glb'));
    const res = watch(m);
    res.scan();
    const tuned = { ...i4Stock, midpipe: v.midpipe, muffler: v.muffler };
    const plan = planTuning('i4-sport', tuned, i4Stock, i4Preset);
    const loaded = await loadTuning('i4-sport', plan, load);
    m.applyTuning(loaded);
    const lbl = `${v.midpipe}+${v.muffler}`;
    assert.equal(m.exhaustFlames.length, v.count, `${lbl}: erwartete Flammenanzahl ${v.count}, erhalten ${m.exhaustFlames.length}`);
    for (const f of m.exhaustFlames) {
      const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(f.group.quaternion);
      assert.ok(dir[v.axis] > v.min, `${lbl}: erwartete Richtung +${v.axis} > ${v.min}, erhalten ${dir.toArray().map((n) => n.toFixed(2))}`);
    }
    checkHotMats(m, lbl);
    // Explode verschiebt Auspuffflammen mit dem Endrohr
    const p0 = m.exhaustFlames[0].group.position.clone();
    m.pose(90, { explode: 1 });
    assert.ok(m.exhaustFlames[0].group.position.distanceTo(p0) > 0.01, `${lbl}: Auspuffflamme folgt Explode nicht`);
    res.scan();
    m.dispose();
    assert.equal(res.open.size, 0, `${lbl}: Ressourcen-Leak nach dispose()`);
  }

  // 4. Sonderfälle: radial-9 + hdr_stubs (9 Flammen), 2t-250-single + 2t_esd_carbon, retroTurbo
  const r9Preset = presets.find((e) => e.id === 'radial-9');
  const r9Stock = stockParts('radial-9');
  const r9 = new EngineModel(await load('./assets/models/engines/radial-9.glb'));
  const r9Plan = planTuning('radial-9', { ...r9Stock, header: 'hdr_stubs' }, r9Stock, r9Preset);
  r9.applyTuning(await loadTuning('radial-9', r9Plan, load));
  assert.equal(r9.exhaustFlames.length, 9, 'radial-9 + hdr_stubs: 9 Flammen erwartet');
  checkHotMats(r9, 'radial-9+hdr_stubs');
  r9.dispose();

  const t2Preset = presets.find((e) => e.id === '2t-250-single');
  const t2Stock = stockParts('2t-250-single');
  const t2 = new EngineModel(await load('./assets/models/engines/2t-250-single.glb'));
  const t2Plan = planTuning('2t-250-single', { ...t2Stock, twoStrokeSilencer: '2t_esd_carbon' }, t2Stock, t2Preset);
  t2.applyTuning(await loadTuning('2t-250-single', t2Plan, load));
  assert.equal(t2.exhaustFlames.length, 1, '2t-250-single + 2t_esd_carbon: 1 Flamme erwartet');
  checkHotMats(t2, '2t-250-single+2t_esd_carbon');
  t2.dispose();

  const rt = new EngineModel(await load('./assets/models/engines/i4-sport.glb'));
  const rtPlan = planTuning('i4-sport', { ...i4Stock, turboCharger: 'single_gt30' }, i4Stock, i4Preset);
  rt.applyTuning(await loadTuning('i4-sport', rtPlan, load));
  assert.ok(rt.exhaustFlames.length >= 1, 'i4-sport + single_gt30: Flamme am Turbinenauslass erwartet');
  checkHotMats(rt, 'i4-sport+single_gt30');
  rt.dispose();
});

test('2-Takt Filter/Auspuff, Wankel Filter/Zündspulen und water_air/wmi_meth Rohre bleiben kollisionsfrei', async () => {
  const presets = EngineSim.PRESETS || [];
  const boxVol = (b) => {
    if (b.isEmpty()) return 0;
    const s = b.getSize(new THREE.Vector3());
    return s.x * s.y * s.z;
  };
  const pairOverlap = (partsA, partsB) => {
    let vol = 0;
    for (const a of partsA) {
      const ba = new THREE.Box3().setFromObject(a.obj);
      for (const b of partsB) {
        if (a === b) continue;
        vol += boxVol(ba.clone().intersect(new THREE.Box3().setFromObject(b.obj)));
      }
    }
    return vol;
  };
  const vertsInsideCount = (srcParts, tgtParts) => {
    let inside = 0;
    const v = new THREE.Vector3();
    const boxes = tgtParts.map((p) => new THREE.Box3().setFromObject(p.obj));
    for (const sp of srcParts) {
      const pos = sp.obj.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(sp.obj.matrixWorld);
        if (boxes.some((b) => b.containsPoint(v))) inside++;
      }
    }
    return inside;
  };

  // 1. Custom 2-Takt (Inline-6, V5, V10, W12, Boxer-6)
  const twoStrokes = [
    ['I6 2T', { id: 'c-i6-2t', type: 'inline', cylinders: 6, isTwoStroke: true, boreMm: 66, strokeMm: 64, rodLengthMm: 112, fuelType: 'gasoline', aspiration: 'na' }],
    ['V5 2T', { id: 'c-v5-2t', type: 'v', cylinders: 5, bankAngleDeg: 60, isTwoStroke: true, boreMm: 66, strokeMm: 64, rodLengthMm: 112, fuelType: 'gasoline', aspiration: 'na' }],
    ['V10 2T', { id: 'c-v10-2t', type: 'v', cylinders: 10, bankAngleDeg: 72, isTwoStroke: true, boreMm: 66, strokeMm: 64, rodLengthMm: 112, fuelType: 'gasoline', aspiration: 'na' }],
    ['W12 2T', { id: 'c-w12-2t', type: 'v', isWEngine: true, cylinders: 12, bankAngleDeg: 72, isTwoStroke: true, boreMm: 66, strokeMm: 64, rodLengthMm: 112, fuelType: 'gasoline', aspiration: 'na' }],
    ['Boxer-6 2T', { id: 'c-b6-2t', type: 'boxer', cylinders: 6, bankAngleDeg: 180, isTwoStroke: true, boreMm: 66, strokeMm: 64, rodLengthMm: 112, fuelType: 'gasoline', aspiration: 'na' }]
  ];
  for (const [name, pr] of twoStrokes) {
    const m = new EngineModel(buildCustomEngineModel(pr));
    const filters = m.parts.filter((p) => /^air_filter_\d+$/.test(p.obj.userData.partId));
    const chambers = m.parts.filter((p) => /^expansion_chamber_\d+$/.test(p.obj.userData.partId));
    const silencers = m.parts.filter((p) => /^silencer_\d+$/.test(p.obj.userData.partId));
    assert.equal(pairOverlap(filters, filters), 0, `${name}: rote Luftfilter überlappen sich`);
    for (const ch of chambers) {
      const idx = ch.obj.userData.partId.replace('expansion_chamber_', '');
      const foreign = silencers.filter((s) => s.obj.userData.partId !== `silencer_${idx}`);
      assert.equal(pairOverlap([ch], foreign), 0, `${name}: ${ch.obj.userData.partId} clippt in fremden Schalldämpfer`);
    }
    for (const f of m.exhaustFlames) {
      const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(f.group.quaternion);
      assert.ok(dir.x > 0.5, `${name}: Auspuffflamme zeigt nicht nach +X`);
    }
    m.dispose();
  }

  // 2. Custom Wankel (1-Rotor & 4-Rotor Sauger)
  for (const rotors of [1, 4]) {
    const m = new EngineModel(buildCustomEngineModel({ id: `c-w${rotors}`, type: 'rotary', cylinders: rotors, boreMm: 80, strokeMm: 80, rodLengthMm: 100, fuelType: 'gasoline', aspiration: 'na' }));
    const filt = m.parts.filter((p) => /^air_filter/.test(p.obj.userData.partId));
    const belt = m.parts.filter((p) => /belt|alternator|pulley/.test(p.obj.userData.partId));
    const coils = m.parts.filter((p) => /^ignition_coil/.test(p.obj.userData.partId));
    const exh = m.parts.filter((p) => /^exhaust_manifold/.test(p.obj.userData.partId));
    assert.equal(pairOverlap(filt, belt), 0, `Wankel-${rotors}: Luftfilter clippt mit Lichtmaschine/Riemen`);
    assert.equal(pairOverlap(coils, exh), 0, `Wankel-${rotors}: Zündspulen clippen mit Abgaskrümmer`);
    m.dispose();
  }

  // 3. water_air & wmi_meth auf i4-20-wrc (echte Vertex-Prüfung gegen Abgaskrümmer & Lichtmaschine)
  const wrcPreset = presets.find((e) => e.id === 'i4-20-wrc');
  const wrcStock = stockParts('i4-20-wrc');
  for (const icOpt of ['water_air', 'wmi_meth']) {
    const m = new EngineModel(await load('./assets/models/engines/i4-20-wrc.glb'));
    const res = watch(m);
    res.scan();
    const plan = planTuning('i4-20-wrc', { ...wrcStock, intercooler: icOpt }, wrcStock, wrcPreset);
    m.applyTuning(await loadTuning('i4-20-wrc', plan, load));
    const hp = m.parts.filter((p) => /^charge_pipe_hot/.test(p.obj.userData.partId));
    const em = m.parts.filter((p) => /^exhaust_manifold/.test(p.obj.userData.partId));
    const wmi = m.parts.filter((p) => /intercooler_w2a/.test(p.obj.userData.partId));
    const alt = m.parts.filter((p) => /alternator|accessory_belt/.test(p.obj.userData.partId));
    assert.equal(vertsInsideCount(hp, em), 0, `i4-20-wrc ${icOpt}: charge_pipe_hot durchdringt Abgaskrümmer`);
    assert.equal(vertsInsideCount(wmi, alt), 0, `i4-20-wrc ${icOpt}: intercooler_w2a durchdringt Lichtmaschine/Riemen`);
    res.scan();
    m.dispose();
    assert.equal(res.open.size, 0, `i4-20-wrc ${icOpt}: Ressourcen-Leak nach dispose()`);
  }
});

test('Auspuff-Rohrbogen (Mandrel Bend) ist knickfrei, monoton in Z und gerade im Mittelrohr ohne Leaks', async () => {
  const presets = EngineSim.PRESETS || [];
  const checkIds = ['wankel-13b', 'wankel-20b-3rotor', 'i4-sport', 'v8-crossplane', 'toyota-2jz-gte', 'boxer-4', 'boxer-6'];
  const singleLane = new Set(['wankel-13b', 'wankel-20b-3rotor', 'i4-sport', 'boxer-4']);

  for (const id of checkIds) {
    const preset = presets.find((e) => e.id === id);
    const stock = stockParts(id);
    const tuned = { ...stock, downpipe: 'dp_catless', midpipe: 'mid_straight', muffler: 'muf_titanium' };
    const m = new EngineModel(await load(`./assets/models/engines/${id}.glb`));
    const res = watch(m);
    res.scan();
    m.applyTuning(await loadTuning(id, planTuning(id, tuned, stock, preset), load));
    m.object.updateMatrixWorld(true);

    const midMeshes = [];
    m.object.traverse((o) => {
      if (o.isMesh && /^exhaust_mid/.test(o.userData?.partId || '')) midMeshes.push(o);
    });
    assert.ok(midMeshes.length >= 1, `${id}: exhaust_mid Mesh fehlt`);

    const v = new THREE.Vector3();
    const pts = [];
    for (const mesh of midMeshes) {
      const pos = mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), `${id}: nicht-finite Vertex in exhaust_mid`);
        pts.push({ x: v.x, y: v.y, z: v.z });
      }
    }
    assert.ok(pts.length > 0, `${id}: exhaust_mid hat keine Vertices`);

    if (singleLane.has(id)) {
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const pad = 0.03;
      const bins = 12;
      const step = (maxX - minX - 2 * pad) / bins;
      const avgZ = [];
      for (let b = 0; b < bins; b++) {
        const lo = minX + pad + b * step;
        const hi = lo + step;
        const sel = pts.filter((p) => p.x >= lo && p.x < hi);
        if (sel.length) avgZ.push({ x: (lo + hi) / 2, z: sel.reduce((s, p) => s + p.z, 0) / sel.length });
      }
      assert.ok(avgZ.length >= 3, `${id}: zu wenig besetzte X-Bins (${avgZ.length})`);
      for (let i = 0; i < avgZ.length - 1; i++) {
        assert.ok(
          avgZ[i + 1].z <= avgZ[i].z + 0.004,
          `${id}: Aufwärts-Knick im Rohrbogen bei x=${avgZ[i + 1].x.toFixed(3)} (${avgZ[i].z.toFixed(4)} -> ${avgZ[i + 1].z.toFixed(4)})`
        );
      }
      const flat = avgZ.filter((b) => b.x >= maxX - 0.12);
      if (flat.length >= 2) {
        const flatSpan = Math.max(...flat.map((b) => b.z)) - Math.min(...flat.map((b) => b.z));
        assert.ok(flatSpan < 0.003, `${id}: Mittelrohr nicht gerade (Z-Streuung ${flatSpan.toFixed(4)})`);
      }
    }

    res.scan();
    m.dispose();
    assert.equal(res.open.size, 0, `${id}: Ressourcen-Leak nach dispose()`);
  }
});
