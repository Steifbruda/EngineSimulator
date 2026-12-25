import test from 'node:test';
import assert from 'node:assert/strict';
import { EngineSim, offered, preset, stockParts } from './helpers.mjs';
import { cameraFacing, focusPart, isStockPlan, planTuning } from '../js/engine3d/tuning-kits.js';

const plan = (id, changes = {}) => {
  const stock = stockParts(id);
  return planTuning(id, { ...stock, ...changes }, stock);
};
const isStock = (p) =>
  isStockPlan(p) &&
  !p.carb &&
  p.missing.length === 0 &&
  p.approx.length === 0 &&
  (!p.units || p.units.length === 0);

const STOCK_ITB = ['bmw-s54b32', 'i6-32-na-itb', 'v10-30-f1', 'v12-35-f1', 'bmw-s65b40', 'i4-1000-superbike', 'v2-90-ltwin'];

test('Serienmotoren brauchen keine Umbauteile', () => {
  for (const p of EngineSim.PRESETS) assert.ok(isStock(plan(p.id)), p.id);
});

test('eigene Motoren ohne Detailmodell liefern einen leeren Plan', () => {
  const stock = stockParts('i4-sport');
  assert.ok(isStock(planTuning('mein-motor', { ...stock, turboCharger: 'single_k04', camshaft: 'cam_race' }, stock)));
});

test('Turbolader: Größe und Anzahl bestimmen den Umbausatz', () => {
  assert.deepEqual(plan('i4-sport', { turboCharger: 'single_k04' }).kits, ['turbo-s']);
  assert.deepEqual(plan('i4-sport', { turboCharger: 'big_turbo' }).kits, ['turbo-l']);
  assert.deepEqual(plan('bmw-s65b40', { turboCharger: 'twin_turbo' }).kits, ['turbo-twin']);
});

test('Ausbau der Aufladung führt zur Sauger-Anlage', () => {
  assert.deepEqual(plan('mitsubishi-4g63t', { turboCharger: 'tc_none' }).kits, ['na']);
  assert.deepEqual(plan('v8-62-supercharged', { superCharger: 'sc_none' }).kits, ['na']);
});

test('Kompressor: Schrauben- und Radialverdichter sind verschiedene Sätze', () => {
  assert.deepEqual(plan('i4-sport', { superCharger: 'lysholm_16' }).kits, ['sc-screw']);
  assert.deepEqual(plan('i4-sport', { superCharger: 'centrifugal_sc' }).kits, ['sc-centri']);
});

test('Turbolader und Kompressor zusammen ergeben den Twincharger-Satz', () => {
  assert.deepEqual(plan('i4-sport', { turboCharger: 'single_k04', superCharger: 'supercharger' }).kits, ['twincharged']);
  assert.deepEqual(plan('mitsubishi-4g63t', { superCharger: 'supercharger' }).kits, ['twincharged']);
});

test('automatisch verbauter Ladeluftkühler gilt als dargestellt, ein ausgebauter wird durch ein direktes Ladeluftrohr ersetzt', () => {
  assert.deepEqual(plan('i4-sport', { turboCharger: 'single_k04', intercooler: 'fmic_street' }).missing, []);
  for (const p of [plan('i4-sport', { turboCharger: 'single_k04', intercooler: 'none' }), plan('mitsubishi-4g63t', { intercooler: 'none' })]) {
    assert.deepEqual([p.missing, p.approx], [[], []]);
    assert.deepEqual(p.boltOns.map((b) => [b.slot, b.option]), [['intercooler', 'none']]);
  }
});

test('Vergaser: Bauart bestimmt Brücke und Vergasermodell', () => {
  const dcoe = plan('i4-sport', { carbSystem: 'carb_dcoe45' });
  assert.deepEqual(dcoe.kits, ['carb-side']);
  assert.equal(dcoe.carb, 'dcoe45');
  assert.deepEqual(plan('v8-crossplane', { carbSystem: 'carb_ida48' }).kits, ['carb-down']);
  assert.deepEqual(plan('v8-crossplane', { carbSystem: 'carb_4bbl_holley' }).kits, ['carb-plenum']);
  assert.deepEqual(plan('i4-sport', { carbSystem: 'carb_quad_itb' }).kits, ['itb']);
});

test('Vergaser am aufgeladenen Motor wird als Blow-Through-Anlage gebaut', () => {
  const p = plan('i4-sport', { turboCharger: 'single_k04', intercooler: 'fmic_street', carbSystem: 'carb_dcoe45' });
  assert.deepEqual(p.kits, ['turbo-s']);
  assert.equal(p.carb, null);
  assert.deepEqual(p.missing, []);
  const carb = p.boltOns.find((b) => b.slot === 'carbSystem');
  assert.ok(carb && carb.ctx.boosted);
});

test('Turbomotor als Sauger mit Vergaser: beide Sätze in Einbaureihenfolge', () => {
  assert.deepEqual(plan('mitsubishi-4g63t', { turboCharger: 'tc_none', carbSystem: 'carb_dcoe40' }).kits, ['na', 'carb-side']);
});

test('Luftfilter und Krümmer', () => {
  assert.equal(plan('i4-sport', { airFilter: 'open_cone' }).filter, 'open_cone');
  assert.deepEqual(plan('i4-sport', { airFilter: 'itb' }).kits, ['itb']);
  assert.deepEqual(plan('i4-sport', { header: 'hdr_41' }).kits, ['header-long']);
  const inconel = plan('i4-sport', { header: 'hdr_inconel' });
  assert.deepEqual(inconel.kits, []);
  assert.equal(inconel.finish, 'inconel');
});

test('Werkstoff-Umbauten werden eingefärbt, Kraftstoff nie als fehlend gemeldet, unkombinierbare Optionen schon', () => {
  const fw = plan('i4-sport', { flywheel: 'fw_ultralight', fuelType: 'e85' });
  assert.deepEqual(fw.tints, ['flywheel']);
  assert.deepEqual(fw.missing, []);
  const conflict = plan('i4-sport', { turboCharger: 'single_k04', carbSystem: 'carb_dcoe45', airFilter: 'itb', fuelType: 'e85' });
  assert.deepEqual(conflict.missing, ['airFilter']);
  assert.ok(!conflict.kits.includes('itb'));
  assert.ok(!conflict.boltOns.some((b) => b.builder === 'itbPlenum'));
});

test('jede angebotene Option ist sichtbar oder wird gemeldet', () => {
  for (const { id } of EngineSim.PRESETS) {
    const stock = stockParts(id);
    for (const slot of ['turboCharger', 'superCharger', 'carbSystem', 'airFilter', 'header']) {
      for (const option of offered(id, slot)) {
        if (option === stock[slot]) continue;
        const p = plan(id, { [slot]: option });
        // Serienmäßige Einzeldrosselklappen: das Modell entspricht der Option schon
        if (!p.missing.length && STOCK_ITB.includes(id) && ['itb', 'carb_quad_itb', 'mfi_kugelfischer'].includes(option)) continue;
        const shown = p.kits.length > 0 || Boolean(p.carb || p.filter || p.finish) || p.hide.includes(slot) || p.boltOns.some((b) => b.slots.includes(slot));
        assert.notEqual(shown, p.missing.includes(slot), `${id}: ${slot}=${option}`);
      }
    }
  }
});

test('Turbolader, Kompressor, Vergaser und Krümmer sind an Viertakt-Automotoren vollständig dargestellt', () => {
  const cars = EngineSim.PRESETS.filter((p) => !p.isTwoStroke && ['inline', 'v', 'boxer'].includes(p.type) && p.cylinders > 1);
  assert.ok(cars.length > 40);
  for (const { id } of cars) {
    const stock = stockParts(id);
    for (const slot of ['turboCharger', 'superCharger', 'carbSystem', 'header']) {
      for (const option of offered(id, slot)) {
        const change = { [slot]: option };
        // Vergaser setzen einen Saugmotor voraus
        if (slot === 'carbSystem') Object.assign(change, { turboCharger: 'tc_none', superCharger: 'sc_none' });
        if (option === stock[slot] || option === 'carb_blowthrough') continue;
        assert.ok(!plan(id, change).missing.includes(slot), `${id}: ${slot}=${option}`);
      }
    }
  }
});

test('Kamera schwenkt nur, wenn das neue Teil auf der abgewandten Seite liegt', () => {
  const target = { x: 0, y: 1, z: 0 };
  const from = { x: -5, y: 4, z: 6 };
  assert.equal(cameraFacing(from, target, { x: -1, y: 1, z: 2 }), null);
  assert.equal(cameraFacing(from, target, { x: 0.01, y: 3, z: -0.01 }), null, 'Teil in der Mitte');
  const to = cameraFacing(from, target, { x: 1, y: 1, z: -2 });
  assert.ok(to.x * 1 + to.z * -2 > 0, 'Kamera steht auf der Seite des Teils');
  assert.equal(to.y, from.y);
  const dist = (p) => Math.hypot(p.x - target.x, p.z - target.z);
  assert.ok(Math.abs(dist(to) - dist(from)) < 1e-9, 'Abstand bleibt gleich');
});

test('Modell gilt trotz Umbau als passend, bei geänderter Geometrie nicht', async () => {
  globalThis.window = { EngineSim };
  const { modelMatches } = await import('../js/engine3d/engine-models.js');
  const physics = new EngineSim.EnginePhysics(preset('i4-sport'));
  physics.equipPart('turboCharger', 'single_k04');
  assert.ok(modelMatches('i4-sport', physics));
  physics.preset = { ...physics.preset, boreMm: 90 };
  assert.ok(!modelMatches('i4-sport', physics));
});

test('nur sinngemäß dargestellte Umbauten werden eigens genannt', () => {
  assert.deepEqual(plan('i4-diesel', { turboCharger: 'triple_diesel_pro' }).approx, ['turboCharger']);
  assert.deepEqual(plan('i4-sport', { superCharger: 'g_lader' }).approx, ['superCharger']);
  assert.deepEqual(plan('i4-sport', { superCharger: 'lysholm_16' }).approx, []);
  // Twincharger-Satz hat nur einen Turbolader
  assert.deepEqual(plan('v8-crossplane', { turboCharger: 'twin_turbo', superCharger: 'supercharger', intercooler: 'fmic_street' }).approx, ['turboCharger']);
});

test('offene Einzeldrosseln ab Werk bleiben offen, ein zusätzlicher Filter wird gemeldet', () => {
  const p = plan('bmw-s54b32', { carbSystem: 'carb_quad_itb', airFilter: 'open_cone' });
  assert.deepEqual(p.kits, []);
  assert.equal(p.filter, null);
  assert.deepEqual(p.missing, ['airFilter']);
});

test('Ladeluftkühler: gemeldet wird, was das Modell nach dem Umbau wirklich zeigt', () => {
  const race = plan('mitsubishi-4g63t', { intercooler: 'fmic_race' });
  assert.deepEqual([race.missing, race.approx], [[], []]);
  assert.deepEqual(race.boltOns.map((b) => b.slot), ['intercooler']);
  // Kompressor-Satz ohne Kühler, verbauter Kühler wird als Frontkühler gebaut
  const sc = plan('mitsubishi-4g63t', { turboCharger: 'tc_none', superCharger: 'supercharger' });
  assert.deepEqual(sc.missing, []);
  assert.deepEqual(sc.boltOns.map((b) => b.slot), ['intercooler']);
  assert.deepEqual(plan('mitsubishi-4g63t', { turboCharger: 'tc_none' }).missing, []);
});

test('Mehrfachaufladung mit Kompressor zeigt nur einen Lader und gilt als vereinfacht', () => {
  for (const id of ['v8-40-biturbo', 'w16-80-quad']) {
    assert.deepEqual(plan(id, { superCharger: 'supercharger' }).approx, ['turboCharger'], id);
  }
  assert.deepEqual(plan('w16-80-quad', { superCharger: 'supercharger', turboCharger: 'twin_turbo' }).approx, ['turboCharger']);
});

test('die Kamera richtet sich nach dem gerade geänderten Slot', () => {
  const parts = ['exhaust_manifold', 'turbine_housing', 'carb_body_1', 'filter_cone'];
  assert.equal(focusPart(['airFilter'], parts), 'filter_cone');
  assert.equal(focusPart(['carbSystem'], parts), 'carb_body_1');
  assert.equal(focusPart(['header'], parts), 'exhaust_manifold');
  assert.equal(focusPart(['turboCharger', 'intercooler'], parts), 'turbine_housing');
  assert.equal(focusPart(['turboCharger'], ['exhaust_manifold']), 'exhaust_manifold');
  assert.equal(focusPart(['camshaft'], parts), null);
});

test('Einspritzdüsen, Zündung und Nockenwellen werden eingefärbt statt als fehlend gemeldet', () => {
  const p = plan('i4-sport', { injectors: 'inj_1200', ignitionSystem: 'ign_cdi', camshaft: 'cam_race' });
  assert.deepEqual(p.tints, ['injectors', 'ignitionSystem', 'camshaft']);
  assert.deepEqual(p.missing, []);
  assert.deepEqual(plan('i4-sport', { camshaft: 'cam_street' }).missing, []);
});

test('Abrüsten auf Serienteile wird ebenfalls gezeigt', () => {
  const p = plan('mitsubishi-4g63t', { ignitionSystem: 'ign_stock', injectors: 'inj_330' });
  assert.deepEqual(p.tints, ['injectors', 'ignitionSystem']);
  assert.deepEqual(p.missing, []);
});

test('mit Vergaser werden ungenutzte Einspritzteile nicht gemeldet', () => {
  const p = plan('i4-sport', { carbSystem: 'carb_dcoe45', injectors: 'inj_1200', fuelRegulator: 'reg_40' });
  assert.deepEqual([p.tints, p.missing], [[], []]);
});

test('Einzeldrosseln über Vergaser- und Filter-Slot zugleich gelten als dargestellt', () => {
  for (const id of ['i4-sport', 'bmw-s54b32']) {
    const stock = stockParts(id);
    if (stock.airFilter === 'itb') stock.airFilter = 'stock';
    assert.deepEqual(planTuning(id, { ...stock, carbSystem: 'carb_quad_itb', airFilter: 'itb' }, stock).missing, [], id);
  }
  // Vergaser mit offenen Trichtern entsprechen schon Einzeldrosseln
  assert.deepEqual(plan('i4-sport', { carbSystem: 'carb_dcoe45', airFilter: 'itb' }).missing, []);
});

test('nur die Ausführung ohne Kat lässt den Katalysator entfallen', () => {
  // Ohne Kat baut bolt-ons.js ein Testrohr an Stelle von Kat-Gehäuse und Monolith
  const catless = plan('mitsubishi-4g63t', { downpipe: 'dp_catless' });
  assert.deepEqual([catless.boltOns.map((b) => ({ slot: b.slot, option: b.option })), catless.missing], [[{ slot: 'downpipe', option: 'dp_catless' }], []]);
  // Sport-Kats bleiben im Modell und ändern nur die Oberfläche
  const sport = plan('mitsubishi-4g63t', { downpipe: 'dp_100cell' });
  assert.deepEqual([sport.tints, sport.boltOns, sport.missing], [['downpipe'], [], []]);
});

test('V-Tal-Kompressor mit Einzeldrosseln überspringt itb.glb und nutzt itbPlenum', () => {
  for (const id of ['v8-crossplane', 'v10-supercar', 'w12-60-tt', 'v8-62-supercharged']) {
    const p = plan(id, { turboCharger: 'tc_none', superCharger: 'lysholm_16', airFilter: 'itb' });
    assert.ok(!p.kits.includes('itb'), `${id}: kein itb-Satz mitten durch den Kompressor`);
    assert.ok(p.boltOns.some((b) => b.builder === 'itbPlenum'), `${id}: itbPlenum eingeplant`);
    assert.deepEqual(p.missing, [], id);
  }
});

test('prozeduraler Nachrüst-Turbo (single-450) mit EFI und ITB plant itbPlenum', () => {
  const p = plan('single-450', { turboCharger: 'single_k04', carbSystem: 'efi', airFilter: 'itb' });
  assert.ok(p.boltOns.some((b) => b.builder === 'turboCharger'));
  assert.ok(p.boltOns.some((b) => b.builder === 'itbPlenum'));
  assert.deepEqual(p.missing, []);
});

test('FOCUS deckt Zweitakt-, Wankel- und Sternmotorteile ab', () => {
  assert.equal(focusPart(['twoStrokePorting'], ['cylinder_1']), 'cylinder_1');
  assert.equal(focusPart(['clutch'], ['clutch_drum']), 'clutch_drum');
  assert.equal(focusPart(['clutch'], ['clutch_basket']), 'clutch_basket');
  assert.equal(focusPart(['flywheel'], ['magneto_rotor']), 'magneto_rotor');
  assert.equal(focusPart(['flywheel'], ['propeller_hub']), 'propeller_hub');
  assert.equal(focusPart(['blockMaterial'], ['crankcase_left']), 'crankcase_left');
  assert.equal(focusPart(['blockMaterial'], ['rotor_housing_1']), 'rotor_housing_1');
  assert.equal(focusPart(['pistonsRods'], ['rotor_1']), 'rotor_1');
  assert.equal(focusPart(['camshaft'], ['cam_ring_intake']), 'cam_ring_intake');
});
