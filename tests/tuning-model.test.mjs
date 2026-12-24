import test from 'node:test';
import assert from 'node:assert/strict';
import { EngineSim, fileExists, loadGlb, stockParts } from './helpers.mjs';
import { EngineModel } from '../js/engine3d/engine-models.js';
import { buildSimsonEngineModel } from '../js/engine3d/simson-engine.js';
import { CARB_UNITS, FILTER_UNITS, TUNING_KITS, loadTuning, planTuning } from '../js/engine3d/tuning-kits.js';

const SIMSON_PROCEDURAL_IDS = new Set([
  'simson-s51-m541',
  'simson-schwalbe-kr51',
  'simson-bb130'
]);

const MODEL_FILE_ALIASES = {
  'trabant-601': '2t-500-twin'
};

const load = (path) => loadGlb(path.replace(/^\.\//, ''));
const loadEngine = (id) => (
  SIMSON_PROCEDURAL_IDS.has(id)
    ? Promise.resolve(buildSimsonEngineModel(id))
    : loadGlb(`assets/models/engines/${MODEL_FILE_ALIASES[id] || id}.glb`)
);

async function build(id, changes) {
  const model = new EngineModel(await loadEngine(id));
  const stock = stockParts(id);
  const apply = async (c) => {
    const plan = planTuning(id, { ...stock, ...c }, stock);
    return model.applyTuning(await loadTuning(id, plan, load));
  };
  const added = await apply(changes);
  return { model, apply, added };
}

const ids = (model) => {
  const found = [];
  model.object.traverse((o) => o.isMesh && o.userData.partId && found.push(o.userData.partId));
  return found.sort();
};
const has = (model, re) => ids(model).some((x) => re.test(x));

test('K04 am Saugmotor: Turbo erscheint, Serienkrümmer und Ansaugschlauch weichen', async () => {
  const { model, added } = await build('i4-sport', { turboCharger: 'single_k04', intercooler: 'fmic_street' });
  assert.ok(has(model, /^turbine_housing/));
  assert.ok(has(model, /^compressor_wheel/));
  assert.ok(has(model, /^charge_pipe_cold/));
  assert.ok(has(model, /^intercooler_/));
  assert.ok(has(model, /^alternator_housing/), 'übriger Motor bleibt erhalten');
  assert.equal(new Set(ids(model)).size, ids(model).length, 'jedes Teil nur einmal');
  assert.ok(added.length > 5);
});

test('Rückbau stellt den Serienstand wieder her', async () => {
  const { model, apply } = await build('i4-sport', {});
  const before = ids(model);
  await apply({ turboCharger: 'single_k04', intercooler: 'fmic_street', airFilter: 'open_cone', header: 'hdr_inconel' });
  assert.notDeepEqual(ids(model), before);
  await apply({});
  assert.deepEqual(ids(model), before);
  assert.equal(model.parts.length, before.length);
});

test('Wechsel zwischen Umbauten hinterlässt keine Reste', async () => {
  const { model, apply } = await build('i4-sport', { turboCharger: 'single_k04', intercooler: 'fmic_street' });
  await apply({ superCharger: 'lysholm_16' });
  assert.ok(!has(model, /^turbine_housing/));
  assert.ok(has(model, /^supercharger_rotor_1/));
});

test('Saugumbau entfernt Lader und Ladeluftkühler', async () => {
  const { model } = await build('mitsubishi-4g63t', { turboCharger: 'tc_none' });
  assert.ok(!has(model, /turbine|compressor|intercooler|charge_pipe/));
  assert.ok(has(model, /^air_filter$/));
  assert.ok(has(model, /^exhaust_manifold/));
});

test('Doppelvergaser: einer je zwei Zylinder, Einspritzung entfällt', async () => {
  const { model } = await build('i4-sport', { carbSystem: 'carb_dcoe45' });
  assert.equal(ids(model).filter((x) => /^carb_body_\d+$/.test(x)).length, 2);
  assert.ok(!has(model, /^(fuel_injector|fuel_rail|throttle_body$|intake_manifold$)/));
});

test('Luftfilter wird durch den gewählten ersetzt', async () => {
  const { model } = await build('i4-sport', { airFilter: 'carbon_cai' });
  assert.ok(has(model, /^filter_/));
  assert.ok(!has(model, /^air_filter$/));
});

test('Krümmerausführung ändert nur das Material und ist umkehrbar', async () => {
  const { model, apply } = await build('i4-sport', {});
  const part = model.parts.find((p) => p.obj.userData.partId === 'exhaust_manifold');
  const color = part.obj.material.color.getHex();
  await apply({ header: 'hdr_inconel' });
  assert.notEqual(part.obj.material.color.getHex(), color);
  await apply({});
  assert.equal(part.obj.material.color.getHex(), color);
});

test('Umbauteile haben Bezeichnung und Werkstatt-Kategorie, bewegen sich und lassen sich zerlegen', async () => {
  const categories = new Set(EngineSim.PART_CATEGORIES.map((c) => c.groupId));
  const { model, added } = await build('i4-sport', { turboCharger: 'single_k04', intercooler: 'fmic_street' });
  for (const o of added) {
    assert.ok(o.userData.label, o.name);
    assert.ok(categories.has(o.userData.workshopGroup), `${o.name}: ${o.userData.workshopGroup}`);
  }
  const wheel = added.find((o) => /^compressor_wheel/.test(o.userData.partId));
  model.pose(0, { spin: 0 });
  const at = wheel.position.clone();
  const turn = wheel.quaternion.clone();
  model.pose(90, { spin: 1, explode: 1 });
  assert.ok(wheel.position.distanceTo(at) > 0.05);
  assert.ok(Math.abs(wheel.quaternion.dot(turn)) < 0.99);
  model.setTransparent(true);
  assert.ok(model.parts.some((p) => /^turbine_housing/.test(p.obj.userData.partId) && p.obj.material.transparent));
});

test('ein fehlender Umbausatz lässt das Serienmodell unverändert', async () => {
  const { model } = await build('i4-sport', {});
  const before = ids(model);
  const stock = stockParts('i4-sport');
  const plan = planTuning('i4-sport', { ...stock, turboCharger: 'single_k04', intercooler: 'fmic_street' }, stock);
  await assert.rejects(loadTuning('i4-sport', plan, async () => { throw new Error('404'); }));
  assert.deepEqual(ids(model), before);
});

test('alle Umbausätze sind vorhanden und passen zu ihrem Motor', async (t) => {
  for (const file of [...Object.values(CARB_UNITS), ...Object.values(FILTER_UNITS)]) {
    assert.ok(fileExists(`assets/models/parts/${file}.glb`), file);
  }
  for (const [id, kits] of Object.entries(TUNING_KITS)) {
    await t.test(id, async () => {
      const engine = new EngineModel(await loadEngine(id));
      const stockIds = new Set(ids(engine));
      assert.ok(stockIds.size > 0, `${id}: keine Teile`);
      const naIds = kits.includes('na') ? ids({ object: (await loadGlb(`assets/models/parts/${id}/na.glb`)).scene }) : [];
      for (const kit of kits) {
        const gltf = await loadGlb(`assets/models/parts/${id}/${kit}.glb`);
        let root = null;
        gltf.scene.traverse((o) => { if (o.userData.kit) root = o; });
        assert.ok(root, `${kit}: Wurzel`);
        assert.equal(root.userData.kit, kit);
        // Saugmotor-Sätze dürfen auch Teile aus dem Satz "na" ersetzen
        const known = /^(carb|header|itb|plenum)/.test(kit) ? new Set([...stockIds, ...naIds]) : stockIds;
        for (const h of root.userData.hide) assert.ok(known.has(h), `${kit}: ${h} fehlt im Modell`);
        for (const { userData: { unit } } of root.children) {
          if (unit && !/carb$/.test(unit)) assert.ok(fileExists(`assets/models/parts/units/${unit}.glb`), `${kit}: ${unit}`);
        }
      }
    });
  }
});

// Zählt, welche Geometrien und Materialien noch nicht freigegeben sind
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

const COMBINED = [
  ['mitsubishi-4g63t', { turboCharger: 'tc_none', header: 'hdr_41' }],
  ['mitsubishi-4g63t', { turboCharger: 'tc_none', carbSystem: 'carb_dcoe45' }],
  ['i4-sport', { turboCharger: 'single_k04', intercooler: 'fmic_street', airFilter: 'open_cone', header: 'hdr_inconel' }],
  ['bmw-s54b32', { airFilter: 'open_cone' }]
];

test('kombinierte Umbauten geben beim Rückbau alle Materialien und Geometrien frei', async () => {
  for (const [id, changes] of COMBINED) {
    const { model, apply } = await build(id, {});
    const res = watch(model);
    res.scan();
    const before = res.open.size;
    const lists = () => [model.housingMats.length, model.hotMats.length, model.housing.size, model.hot.size];
    const stock = lists();
    await apply(changes);
    res.scan();
    assert.ok(res.open.size > before, id);
    await apply({});
    assert.deepEqual(lists(), stock, id);
    assert.equal(res.open.size, before, id);
  }
});

test('dispose gibt auch ausgebaute Serienteile und ersetzte Materialien frei', async () => {
  for (const [id, changes] of COMBINED) {
    const { model, apply } = await build(id, {});
    const res = watch(model);
    res.scan();
    await apply(changes);
    res.scan();
    model.dispose();
    assert.equal(res.open.size, 0, id);
  }
});

test('Ladeluftkühler ist nach jedem Turboumbau vorhanden, nach Kompressorumbau nur wenn einer verbaut ist', async () => {
  for (const id of ['i4-sport', 'mitsubishi-4g63t', 'v8-40-biturbo', 'w16-80-quad']) {
    assert.ok(has((await build(id, { turboCharger: 'big_turbo', intercooler: 'fmic_street' })).model, /^intercooler/), id);
    assert.ok(!has((await build(id, { turboCharger: 'tc_none', superCharger: 'supercharger', intercooler: 'none' })).model, /^intercooler/), id);
    assert.ok(has((await build(id, { turboCharger: 'tc_none', superCharger: 'supercharger', intercooler: 'fmic_race' })).model, /^intercooler/), id);
  }
});

test('Einfärbungen wirken nur auf vorhandene Teile, bleiben durchsichtig und sind umkehrbar', async () => {
  const { model, apply } = await build('i4-sport', {});
  const part = (id) => model.parts.find((p) => p.obj.userData.partId === id).obj;
  const color = () => ['valve_cover', 'fuel_rail', 'ignition_coil_1'].map((id) => part(id).material.color.getHex());
  const stock = color();
  const lists = [model.housingMats.length, model.hotMats.length];
  await apply({ camshaft: 'cam_race', injectors: 'inj_1200', ignitionSystem: 'ign_cdi' });
  color().forEach((c, i) => assert.notEqual(c, stock[i]));
  model.setTransparent(true);
  assert.ok(part('valve_cover').material.transparent);
  assert.ok(model.tinted('injectors'));
  await apply({ injectors: 'inj_1200', carbSystem: 'carb_dcoe45' });
  assert.ok(!model.tinted('injectors'), 'mit Vergaser gibt es keine Kraftstoffleiste');
  await apply({});
  assert.deepEqual(color(), stock);
  assert.deepEqual([model.housingMats.length, model.hotMats.length], lists);
});

test('ausgeblendete Serienteile sind nach „Alle Teile“ und Rückbau wieder da', async () => {
  const { model, apply } = await build('i4-sport', {});
  for (const p of model.parts) p.obj.visible = false;
  await apply({ turboCharger: 'single_k04', intercooler: 'fmic_street' });
  model.showAll();
  await apply({});
  assert.ok(model.parts.every((p) => p.obj.visible));
});

test('ohne Ladeluftkühler und ohne Kat verschwinden die Teile und kommen beim Rückbau wieder', async () => {
  const { model, apply } = await build('mitsubishi-4g63t', {});
  const before = ids(model);
  assert.ok(has(model, /^catalyst/) && has(model, /^intercooler_/));
  await apply({ downpipe: 'dp_catless', intercooler: 'none' });
  assert.ok(!has(model, /^(catalyst|intercooler_)/));
  await apply({});
  assert.deepEqual(ids(model), before);
});
