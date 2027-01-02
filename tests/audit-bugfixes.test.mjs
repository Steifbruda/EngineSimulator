import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from '../js/vendor/three/three.module.min.js';
import { EngineSim, ROOT, loadGlb, preset, stockParts } from './helpers.mjs';
import { EngineModel } from '../js/engine3d/engine-models.js';
import { Engine3DView } from '../js/engine3d/engine3d-view.js';
import { buildCustomEngineModel } from '../js/engine3d/custom-engine.js';
import { buildSimsonEngineModel } from '../js/engine3d/simson-engine.js';
import { loadTuning, planCustomTuning, planTuning } from '../js/engine3d/tuning-kits.js';
import { CarModel } from '../js/drive3d/car-model.js';
import { Drive3DView } from '../js/drive3d/drive3d-view.js';
import { buildProceduralVehicle } from '../js/drive3d/procedural-vehicles.js';
import { getVehicleById } from '../js/drive3d/vehicle-catalog.js';

globalThis.window = { EngineSim };
const loadRel = (p) => loadGlb(p.replace(/^\.\//, ''));
const ROOT_DIR = fileURLToPath(ROOT);

function loadAudioDSP() {
  const src = readFileSync(new URL('../js/audio-dsp.js', import.meta.url), 'utf8');
  const ctx = { Math, Float32Array, Uint8Array, Array, Number, Boolean, Object, console, globalThis: {} };
  ctx.globalThis = ctx;
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'js/audio-dsp.js' });
  return ctx.EngineAudioDSP;
}

test('Engine3D: Bolt-ons auf veredelten Motoren erben weder vertexColors noch grain normalMap', async () => {
  for (const id of ['toyota-2jz-gte', 'i4-sport']) {
    const model = new EngineModel(await loadGlb(`assets/models/engines/${id}.glb`));
    try {
      const stock = stockParts(id);
      const changed = {
        ...stock,
        transmission: 'dct_7',
        finalDrive: 'fd_short',
        coolingSystem: 'cool_dualpass',
        oilSystem: 'oil_drysump',
        headType: 'ohv_2v'
      };
      const plan = planTuning(id, changed, stock);
      model.applyTuning(await loadTuning(id, plan, loadRel));
      const bad = [];
      model.object.traverse((o) => {
        if (!o.isMesh || !o.material || !o.geometry) return;
        for (const m of [o.material].flat()) {
          if (m.vertexColors && !o.geometry.attributes.color) {
            bad.push(`${id}:${o.userData.partId || o.name} (${m.name})`);
          }
        }
      });
      assert.deepEqual(bad, [], `Schwarze Meshes ohne color-Attribut: ${bad.join(', ')}`);
    } finally {
      model.dispose();
    }
  }
});

test('Engine3D: Gespiegelte Custom-Turbolader-Gehäuse haben korrekte Außen-Wicklung', () => {
  const customV8 = {
    ...preset('v8-40-biturbo'),
    id: 'custom-v8-tt-winding',
    isCustom: true
  };
  const gltf = buildCustomEngineModel(customV8, stockParts('v8-40-biturbo'));
  const model = new EngineModel(gltf);
  try {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const cross = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (const partId of ['compressor_housing_1', 'turbine_housing_1']) {
      const entry = model.parts.find((p) => p.obj.userData.partId === partId);
      assert.ok(entry, `${partId} fehlt`);
      const pos = entry.obj.geometry.attributes.position;
      const norm = entry.obj.geometry.attributes.normal;
      let inverted = 0;
      for (let i = 0; i + 2 < pos.count; i += 3) {
        a.fromBufferAttribute(pos, i);
        b.fromBufferAttribute(pos, i + 1);
        c.fromBufferAttribute(pos, i + 2);
        ab.subVectors(b, a);
        ac.subVectors(c, a);
        cross.crossVectors(ab, ac);
        n.fromBufferAttribute(norm, i);
        if (cross.lengthSq() > 1e-14 && cross.dot(n) < 0) inverted++;
      }
      assert.equal(inverted, 0, `${partId} hat ${inverted} invertierte Dreiecke`);
    }
  } finally {
    model.dispose();
  }
});

test('Engine3D: Simson nutzt bikeDrive & bikeRadiator, Custom-2T nutzt PKW-Getriebe & -Kühler', async () => {
  const simson = new EngineModel(buildSimsonEngineModel('simson-s51-m541'));
  try {
    const stock = stockParts('simson-s51-m541');
    const plan = planTuning('simson-s51-m541', { ...stock, transmission: 'moto_5', finalDrive: 'fd_short', coolingSystem: 'cool_alu' }, stock);
    simson.applyTuning(await loadTuning('simson-s51-m541', plan, loadRel));
    const ids = simson.parts.map((p) => p.obj.userData.partId);
    assert.ok(ids.some((id) => id === 'drive_sprocket_rot'), 'Simson sollte Motorrad-Antriebsritzel nutzen');
    assert.ok(!ids.some((id) => /^differential/.test(id)), 'Simson darf kein PKW-Differential bekommen');
  } finally {
    simson.dispose();
  }

  const custom2t = {
    ...preset('2t-750-triple'),
    id: 'custom-2t-6cyl',
    cylinders: 6,
    firingOffsetsDeg: [0, 60, 120, 180, 240, 300],
    crankThrowsDeg: [0, 60, 120, 180, 240, 300],
    isCustom: true
  };
  const customParts = EngineSim.getDefaultPartsForPreset(custom2t);
  const cModel = new EngineModel(buildCustomEngineModel(custom2t, customParts));
  try {
    const plan = planCustomTuning(custom2t, { ...customParts, transmission: 'dct_7', finalDrive: 'fd_short' }, customParts);
    cModel.applyTuning({ plan, kits: [], units: {}, filter: null });
    const ids = cModel.parts.map((p) => p.obj.userData.partId);
    assert.ok(!ids.includes('drive_sprocket_rot'), 'Custom-6-Zyl.-2T darf kein Moped-Ritzel bekommen');
  } finally {
    cModel.dispose();
  }
});

test('Engine3D: turbine_housing glüht auf GLB & Custom auch mit setBlockHealth(100)', async () => {
  const glbModel = new EngineModel(await loadGlb('assets/models/engines/toyota-2jz-gte.glb'));
  try {
    glbModel.glow([], 1.0, false);
    glbModel.setBlockHealth(100);
    const turb = glbModel.parts.find((p) => /^turbine_housing/.test(p.obj.userData.partId));
    assert.ok(turb && turb.obj.material.emissiveIntensity > 1.0, 'GLB turbine_housing muss glühen');
  } finally {
    glbModel.dispose();
  }

  const customTurbo = { ...preset('i4-20-wrc'), id: 'custom-i4-turbo-glow', isCustom: true };
  const cModel = new EngineModel(buildCustomEngineModel(customTurbo, stockParts('i4-20-wrc')));
  try {
    cModel.glow([], 1.0, false);
    cModel.setBlockHealth(100);
    const turb = cModel.parts.find((p) => /^turbine_housing/.test(p.obj.userData.partId));
    assert.ok(turb && turb.obj.material.emissiveIntensity > 1.0, 'Custom turbine_housing muss trotz setBlockHealth(100) glühen');
  } finally {
    cModel.dispose();
  }
});

test('Engine3D: 2JZ-Schnitt hat Normalvektor, abgelöste Teile & Explode-Reclip werden korrekt behandelt', async () => {
  const m2jz = new EngineModel(await loadGlb('assets/models/engines/toyota-2jz-gte.glb'));
  try {
    assert.deepEqual(m2jz.sectionProfile.normal.toArray(), [0, 0, 1]);
  } finally {
    m2jz.dispose();
  }

  const wankel = new EngineModel(await loadGlb('assets/models/engines/wankel-13b.glb'));
  try {
    const root = new THREE.Group();
    root.add(wankel.object);
    const view = Object.assign(Object.create(Engine3DView.prototype), {
      root,
      model: wankel,
      explode: 0,
      transparent: true,
      renderer: {},
      grid: {},
      camera: new THREE.PerspectiveCamera(40, 1.5, 0.1, 100),
      controls: { target: new THREE.Vector3(), update() {} },
      home: { position: new THREE.Vector3(0, 0, 5), target: new THREE.Vector3() },
      onSectionMode() {}
    });
    view.setClipping(true);
    const housing = wankel.section.faces.find(({ obj }) => obj.userData.partId === 'rotor_housing_1');
    const offset0 = housing.offset;
    view.setClipping(false);
    view.explode = 0.7;
    wankel.pose(0, { explode: 0.7 });
    view.setClipping(true);
    assert.notEqual(housing.offset, offset0, 'Re-Clipping muss Schnittfläche an neue Explosion anpassen');

    // Abgelöstes Teil darf von _sectionHome() nicht mehr einbezogen werden
    const removed = wankel.section.faces[0].obj;
    removed.parent.remove(removed);
    for (let i = 1; i < wankel.section.faces.length; i++) wankel.section.faces[i].cap.visible = false;
    assert.equal(view._sectionHome(), null, 'Abgelöste Schnittfläche darf nicht fokussiert werden');
  } finally {
    wankel.dispose();
  }
});

test('Engine3D: Multi-Carb 2T Schieberfedern bleiben am Vergaserdeckel verankert', async () => {
  const model = new EngineModel(await loadGlb('assets/models/engines/2t-750-triple.glb'));
  try {
    const spring = model.parts.find((p) => p.obj.userData.partId === 'carb_slide_spring_1');
    assert.ok(spring);
    model.pose(0, { throttle: 0 });
    model.object.updateMatrixWorld(true);
    const top0 = new THREE.Box3().setFromObject(spring.obj, true).max.y;
    model.pose(0, { throttle: 1 });
    model.object.updateMatrixWorld(true);
    const top1 = new THREE.Box3().setFromObject(spring.obj, true).max.y;
    assert.ok(Math.abs(top1 - top0) < 0.003, `Feder-Oberkante verrutscht: ${top0} -> ${top1}`);
  } finally {
    model.dispose();
  }
});

test('Engine3D: planCustomTuning übergibt moto im Option-Objekt für Motorrad-Auspuff', () => {
  const customMoto = { ...preset('single-450'), id: 'custom-moto-exh', isCustom: true };
  const stock = EngineSim.getDefaultPartsForPreset(customMoto);
  const plan = planCustomTuning(customMoto, { ...stock, transmission: 'moto_6', muffler: 'muf_titanium' }, stock);
  const exh = plan.boltOns.find((b) => b.builder === 'exhaustSystem');
  assert.ok(exh && exh.option.moto === true);
});

test('Drive3D: Monstertruck-Reifen, GLB-emissiveMap, Reifenwulst, Simson-Kotflügel & Rücklicht-Schatten', async () => {
  // 1. Monstertruck-Reifen ohne vertexColors
  const mt = new CarModel(buildProceduralVehicle('monstertruck'));
  try {
    for (const id of ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']) {
      mt.parts.get(id).traverse((o) => {
        if (o.isMesh && o.material && o.material.normalMap?.isDataTexture) {
          assert.equal(o.material.vertexColors, false, `${id} darf ohne color-Attribut kein vertexColors setzen`);
        }
      });
    }
  } finally {
    mt.dispose();
  }

  // 2. GLB-Rückleuchten erhalten emissiveMap
  for (const id of ['supersportwagen', 'limousine']) {
    const car = new CarModel(await loadGlb(getVehicleById(id).file.replace(/^\.\//, '')));
    try {
      assert.ok(car.lights.tail.list.some((m) => m.emissiveMap), `${id}: emissiveMap verloren`);
    } finally {
      car.dispose();
    }
  }

  // 3. Kein Z-Wobble am Reifenwulst (bead) bei zigzag-Reifen
  const moto = new CarModel(await loadGlb(getVehicleById('motorrad').file.replace(/^\.\//, '')));
  try {
    const wheel = moto.parts.get('wheel_rl');
    let tire = null;
    wheel.traverse((m) => { if (m.isMesh && m.material?.normalMap?.isDataTexture) tire = m; });
    assert.ok(tire);
    const pos = tire.geometry.attributes.position;
    const wheelFrame = new THREE.Matrix4().compose(
      wheel.getWorldPosition(new THREE.Vector3()),
      wheel.getWorldQuaternion(new THREE.Quaternion()),
      new THREE.Vector3(1, 1, 1)
    );
    const toWheel = wheelFrame.invert().multiply(tire.matrixWorld);
    const pt = new THREE.Vector3();
    let minR = Infinity;
    const beadZ = [];
    for (let i = 0; i < pos.count; i++) {
      pt.fromBufferAttribute(pos, i).applyMatrix4(toWheel);
      minR = Math.min(minR, Math.hypot(pt.x, pt.y));
    }
    for (let i = 0; i < pos.count; i++) {
      pt.fromBufferAttribute(pos, i).applyMatrix4(toWheel);
      if (Math.hypot(pt.x, pt.y) < minR + 0.002 && pt.z > 0) beadZ.push(pt.z);
    }
    assert.ok(beadZ.length > 10);
    const spread = Math.max(...beadZ) - Math.min(...beadZ);
    assert.ok(spread < 0.0005, `Motorrad-Reifenwulst eiert in Z: ${(spread * 1000).toFixed(2)} mm`);
  } finally {
    moto.dispose();
  }

  // 4. Simson-Vorderkotflügel in caliper_fl erhält veredelten Lack
  for (const id of ['simson-s51', 'simson-schwalbe']) {
    const sim = new CarModel(buildProceduralVehicle(id));
    try {
      const fenderMats = [];
      sim.parts.get('caliper_fl').traverse((m) => {
        if (m.isMesh && m.material && /^Fahrzeuglack/.test(m.material.name)) fenderMats.push(m.material);
      });
      assert.ok(fenderMats.length > 0, `${id}: Vorderkotflügel in caliper_fl ohne veredelten Lack`);
    } finally {
      sim.dispose();
    }
  }

  // 5. Vollständig transparente Rückleuchten-Abdeckungen werfen keinen Schatten
  for (const [id, meshName] of [['coupe', 'body_mesh_12'], ['klassiker', 'body_mesh_8'], ['pickup', 'body_mesh_33']]) {
    const car = new CarModel(await loadGlb(getVehicleById(id).file.replace(/^\.\//, '')));
    try {
      const lens = car.body.getObjectByName(meshName);
      assert.ok(lens && !Array.isArray(lens.material), `${id}/${meshName} sollte Einzelmaterial sein`);
      assert.equal(lens.castShadow, false, `${id}/${meshName} darf als transparentes Glas keinen Schatten werfen`);
    } finally {
      car.dispose();
    }
  }
});

test('Drive3D: Abgebrochener Fahrzeugwechsel lässt Motorraum nicht leer & Fehler-Retry flutet nicht', () => {
  const v = Object.assign(Object.create(Drive3DView.prototype), {
    activeVehicleSpec: getVehicleById('sportwagen'),
    selectedVehicleId: 'sportwagen',
    car: { hasHood: true, hasOpenEngine: false },
    engine: null,
    engineKey: 'keyA',
    carLoadToken: 1,
    engineLoadToken: 1,
    onStatus() {},
    onVehicleChange() {}
  });
  v.setVehicle('sportwagen');
  assert.equal(v.engineKey, '', 'Abgebrochener Wechsel ohne geladenen Motor muss engineKey zurücksetzen');
});

test('Physik & Berechnung: computeEngineAnalysis, hw.fuelType, Dyno vs Launch, Kompressor & Fuel-Cut', () => {
  // 1. computeEngineAnalysis ohne opts.fuelType wirft keinen ReferenceError
  const p0 = preset('i4-sport');
  const a0 = EngineSim.computeEngineAnalysis(p0);
  assert.ok(Number.isFinite(a0.thermalEffPct) && a0.thermalEffPct > 20);
  const aDiesel = EngineSim.computeEngineAnalysis(p0, { fuelType: 'diesel' });
  assert.ok(aDiesel.bsfcGPerKwh < a0.bsfcGPerKwh);

  // 2. hw.fuelType bei Methanol liefert realistischen Wirkungsgrad (~30% statt 13.7%)
  const phys = new EngineSim.EnginePhysics(p0);
  phys.equipPart('fuelType', 'methanol');
  assert.equal(phys.hw.fuelType, 'methanol');
  const aMeth = EngineSim.computeEngineAnalysis(p0, {
    fuelType: phys.hw.fuelType,
    stoichAfr: phys.hw.stoichAfr,
    powerPs: 220
  });
  assert.ok(aMeth.thermalEffPct > 25, `Methanol-Wirkungsgrad unplausibel: ${aMeth.thermalEffPct}%`);

  // 3. Aktive Launch Control blockiert startDynoSweep nicht
  const physDyno = new EngineSim.EnginePhysics(p0);
  physDyno.damageEnabled = false;
  physDyno.ecu.launchControl.activeHold = true;
  physDyno.startDynoSweep();
  assert.equal(physDyno.ecu.launchControl.activeHold, false);
  let steps = 0;
  let peakRpm = 0;
  while (physDyno.dynoSweep.active && steps < 900) {
    physDyno.step(0.02);
    peakRpm = Math.max(peakRpm, physDyno.rpm);
    steps++;
  }
  assert.equal(physDyno.dynoSweep.active, false, 'Dyno-Lauf muss vor Timeout abschließen');
  assert.ok(peakRpm > p0.redlineRpm * 0.9, `Peak-RPM zu niedrig: ${peakRpm}`);

  // 4. Reiner Kompressormotor öffnet kein Wastegate, meldet 0 Turbo-RPM und keinen EGT-Turboschaden
  const sc = new EngineSim.EnginePhysics(preset('v8-62-supercharged'));
  sc.setIgnition(true);
  sc.rpm = 5500;
  sc.omega = (5500 * Math.PI) / 30;
  sc.throttleInput = 1;
  sc.exhaustTempC = 1120;
  const hpBefore = sc.health.turbo;
  for (let i = 0; i < 60; i++) {
    sc.exhaustTempC = 1120;
    sc.step(0.02);
  }
  assert.equal(sc.wastegateOpen, 0);
  assert.equal(sc.turboRpm, 0);
  assert.equal(sc.turboSpool, 0);
  assert.equal(sc.health.turbo, hpBefore);

  // 5. Fuel-Cut-Begrenzer erzeugt keine Backfire-Flammen
  const fc = new EngineSim.EnginePhysics(p0);
  fc.setIgnition(true);
  fc.ecu.revLimiterType = 'fuel';
  fc.rpm = p0.redlineRpm + 200;
  fc.omega = (fc.rpm * Math.PI) / 30;
  fc.throttleInput = 1;
  fc.step(0.02);
  assert.equal(fc.backfirePulse, 0);
  assert.equal(fc.exhaustFlame, 0);

  // 6. single-450 behält seine Auspuff-Offenheit (0.85)
  const s450 = new EngineSim.EnginePhysics(preset('single-450'));
  assert.ok(Math.abs(s450.hw.baseExhaustOpenness - 0.85) < 0.01, `single-450 openness=${s450.hw.baseExhaustOpenness}`);

  // 7. Custom 2-Zyl.-1.0L-2T erhält kompatibles Standard-Getriebe
  const big2t = {
    ...preset('2t-500-twin'),
    id: 'custom-2t-1000-twin',
    boreMm: 86,
    strokeMm: 86,
    redlineRpm: 6500,
    isCustom: true
  };
  const def2t = EngineSim.getDefaultPartsForPreset(big2t);
  const transOpt = EngineSim.findPartOption('transmission', def2t.transmission);
  assert.equal(EngineSim.isOptionCompatible('transmission', transOpt, big2t, def2t), true);
});

test('AudioDSP: Sanfter Turbo-Coast-Down ohne Sprung und kein permanentes NaN-Latching', () => {
  const EngineAudioDSP = loadAudioDSP();
  const dsp = new EngineAudioDSP(48000);
  const outL = new Float32Array(256);
  const outR = new Float32Array(256);

  // Non-finite Eingaben und fehlende Arrays dürfen DSP nicht dauerhaft vergiften
  dsp.updateParams({ rpm: NaN, exhaustResonanceHz: undefined, firingOffsetsDeg: null, bankIndices: null, bankPhaseOffsetMs: null, ignitionOn: true });
  dsp.processBlock(outL, 0.8, outR);
  dsp.updateParams({ rpm: 3200, exhaustResonanceHz: 135, firingOffsetsDeg: [0, 180, 360, 540], ignitionOn: true, throttle: 0.6 });
  dsp.processBlock(outL, 0.8, outR);
  for (let i = 0; i < outL.length; i++) {
    assert.ok(Number.isFinite(outL[i]) && Number.isFinite(outR[i]), `Sample ${i} ist NaN nach Recovery`);
  }

  // Spool-Drop setzt turboCoastPitch zurück, wenn vorheriges Coast-Down abgeklungen war
  dsp.turboCoastEnv = 0.01;
  dsp.turboCoastPitch = 0.55;
  dsp.prevSpool = 0.85;
  dsp.spoolDropRate = -3.0;
  dsp.updateParams({ rpm: 4000, turboSpool: 0.3, turboWhistle: 0.8, hasTurbo: true, ignitionOn: true });
  dsp.processBlock(outL, 0.8, outR);
  assert.ok(dsp.turboCoastPitch > 0.9, `turboCoastPitch klemmt fest: ${dsp.turboCoastPitch}`);
});

test('Builder: Korruptes localStorage blockiert Speichern neuer eigener Motoren nicht dauerhaft', () => {
  let stored = '{kaputtes-json';
  const localStorage = {
    getItem: () => stored,
    setItem: (_k, v) => { stored = v; }
  };
  const win = { localStorage, EngineSim: { PRESETS: [] } };
  win.window = win;
  vm.runInNewContext(readFileSync(new URL('../js/builder.js', import.meta.url), 'utf8'), win);
  const builder = Object.create(win.EngineSim.CustomEngineBuilder.prototype);
  const ok = builder._saveCustomEngine({ id: 'custom-recover', cylinders: 4, boreMm: 86, strokeMm: 86 });
  assert.equal(ok, true);
  assert.equal(win.EngineSim.CustomEngineBuilder.loadSavedEngines().length, 1);
});

test('2D-Renderer: Wankel-Rotor läuft bei 2500 U/min stets vorwärts ohne Rückwärtssprung', () => {
  const win = { console, Math, devicePixelRatio: 1, EngineSim };
  win.window = win;
  vm.runInNewContext(readFileSync(new URL('../js/renderer.js', import.meta.url), 'utf8'), win);
  const noop = () => {};
  const grad = { addColorStop: noop };
  const ctx2d = {
    save: noop, restore: noop, translate: noop, rotate: noop, scale: noop, setTransform: noop,
    clearRect: noop, fillRect: noop, strokeRect: noop, roundRect: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, arc: noop, ellipse: noop, quadraticCurveTo: noop, bezierCurveTo: noop,
    fill: noop, stroke: noop, clip: noop, setLineDash: noop, fillText: noop, strokeText: noop,
    createLinearGradient: () => grad, createRadialGradient: () => grad, measureText: () => ({ width: 20 })
  };
  const canvas = { width: 400, height: 300, getBoundingClientRect: () => ({ width: 400, height: 300 }), getContext: () => ctx2d };
  const renderer = new win.EngineSim.EngineRenderer(canvas);
  const phys = new EngineSim.EnginePhysics(preset('wankel-13b'));
  phys.setIgnition(true);
  phys.crankAngleDeg = 10;
  renderer.render(phys);
  const a0 = renderer._wankelContDeg;
  // +250° Vorwärtsschritt (entspricht ~2500 U/min bei 60 Hz)
  phys.crankAngleDeg = 260;
  renderer.render(phys);
  const a1 = renderer._wankelContDeg;
  assert.equal(a1 - a0, 250, `Wankel sprang rückwärts: ${a0} -> ${a1}`);
});

test('ES-Module: Einheitliche Cache-Buster ohne doppelte Modulinstanzen', () => {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        if (name !== 'vendor') walk(full);
      } else if (/\.js$/.test(name)) {
        files.push(full);
      }
    }
  };
  walk(join(ROOT_DIR, 'js'));
  const importsByTarget = new Map();
  const unversioned = [];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    const dir = dirname(file);
    for (const m of src.matchAll(/(?:from\s+|import\s*\(\s*)['"]([^'"]+)['"]/g)) {
      const spec = m[1];
      if (!spec.startsWith('.')) continue;
      const [clean, query = ''] = spec.split('?');
      const targetRel = relative(ROOT_DIR, resolve(dir, clean)).replace(/\\/g, '/');
      if (targetRel.startsWith('js/vendor/')) continue;
      if (!query) unversioned.push(`${relative(ROOT_DIR, file).replace(/\\/g, '/')} -> ${spec}`);
      if (!importsByTarget.has(targetRel)) importsByTarget.set(targetRel, new Set());
      importsByTarget.get(targetRel).add(query);
    }
  }
  const conflicts = [...importsByTarget.entries()].filter(([, q]) => q.size > 1).map(([t, q]) => `${t}: ${[...q].join(', ')}`);
  assert.deepEqual(conflicts, [], `Doppelte Modul-Instanzen durch abweichende ?v=: ${conflicts.join('; ')}`);
  assert.deepEqual(unversioned, [], `Fehlende ?v= Cache-Buster: ${unversioned.join('; ')}`);
});
