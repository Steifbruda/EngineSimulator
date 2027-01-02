// Kühlsystem (Wasserkühler, E-Wasserpumpe, Motorrad-Kühler, Sternmotor-Haube), Diesel-Hochdruckpumpen und
// Düsen, Wankel-Peripheralport.
import {
  THREE, UP, X, boxOf, centerOf, sizeOf, bySuffix, find, has, engineFrame, frame, basis, lathe, cyl, hex,
  torus, box, roundBox, Assembly, addTag, optName, obstacles, overlapVolume, radiatorCore, fanMeshes, clamp
} from './bolt-on-core.js?v=20270102e';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

const COOLING = {
  cool_stock: { t: 0.034, tank: 'kunststoff', hose: 'gummi', ewp: false, tag: '' },
  cool_alu: { t: 0.048, tank: 'alu', hose: 'silikon_blau', ewp: false, tag: 'ALU RACE' },
  cool_ewp: { t: 0.04, tank: 'kunststoff', hose: 'silikon_blau', ewp: true, tag: 'EWP' },
  cool_endurance: { t: 0.066, tank: 'alu', hose: 'silikon_rot', ewp: true, swirl: true, dual: true, tag: 'DUAL PASS' }
};

// Elektrische Wasserpumpe (Motor + Pumpenkopf) mit Anschlüssen in Achsrichtung
function ewp(asm, at, dir, k) {
  asm.add(cyl(0.024 * k, 0.024 * k, 0.07 * k, 24), 'dunkel', frame(at, dir));
  asm.add(cyl(0.03 * k, 0.03 * k, 0.026 * k, 24), 'aluguss', frame(at.clone().addScaledVector(dir, 0.07 * k), dir));
  asm.add(box(0.018 * k, 0.016 * k, 0.02 * k), 'kunststoff', frame(at.clone().addScaledVector(dir, 0.02 * k).add(V(0, 0, 0.028 * k)), UP));
  return { inlet: at.clone().addScaledVector(dir, 0.096 * k), outlet: at.clone().add(V(0, 0, 0.0)).addScaledVector(dir, 0.083 * k).add(V(0, 0.032 * k, 0)) };
}

function hose(asm, a, b, r, mat, bulge = 0) {
  const d = b.clone().sub(a);
  const lead = Math.min(0.028, Math.max(0.006, Math.abs(d.x) * 0.22)) * (Math.sign(d.x) || 1);
  const clampOff = Math.min(0.012, Math.abs(lead) * 0.6) * Math.sign(lead);
  const m1 = a.clone().addScaledVector(d, 0.3).add(V(0, 0, bulge));
  const m2 = a.clone().addScaledVector(d, 0.7).add(V(0, 0, bulge));
  asm.tube([a, a.clone().add(V(lead, 0, 0)), m1, m2, b.clone().add(V(-lead, 0, 0)), b], r, mat, 12);
  clamp(asm, a.clone().add(V(clampOff, 0, 0)), X, r);
  clamp(asm, b.clone().add(V(-clampOff, 0, 0)), X, r);
}

function carRadiator(model, option) {
  const st = COOLING[option] || COOLING.cool_stock;
  const fr = engineFrame(model);
  const k = THREE.MathUtils.clamp(fr.k, 0.75, 1.25);
  const label = optName('coolingSystem', option, 'Kühlsystem');
  const asm = new Assembly(model, 'radiator', label, 'coolingOil', 'Kühlung', V(-0.3, 0, 0), false, { housing: true });
  const hoses = new Assembly(model, 'radiator_hoses', label, 'coolingOil', 'Kühlung', V(-0.15, 0, 0));
  const size = sizeOf(fr.all);
  const w = THREE.MathUtils.clamp(size.y * 0.92, 0.34, 0.75);
  const h = THREE.MathUtils.clamp(size.z * 0.62, 0.24, 0.5);
  const t = st.t * k;
  const cz = Math.max(fr.bottom + h / 2 + 0.01, fr.crankZ + 0.04);
  const core = model.parts.filter((p) => !/^(intercooler|charge_pipe|oil_cooler|air_filter|intake_hose|filter_|turbo_filter|nitrous|exhaust_mid|muffler)/.test(p.obj.userData.partId));
  const engineFront = boxOf(core).min.x;
  const obs = obstacles(model);
  const depth = t + 0.07;
  const ewpBack = st.ewp ? Math.max(t / 2 + 0.03, 0.08 * k) : t / 2 + 0.02;
  const yPad = st.ewp ? 0.1 * k + 0.05 : 0.05;
  let x = engineFront - 0.05 - ewpBack;
  let best = null;
  for (let i = 0; i < 30; i++) {
    const b = new THREE.Box3(
      V(x - depth + t / 2, fr.crankY - w / 2 - yPad, cz - h / 2),
      V(x + ewpBack, fr.crankY + w / 2 + yPad, cz + h / 2)
    );
    const ov = overlapVolume(b, obs);
    if (!best || ov < best.ov - 1e-7) best = { ov, x };
    if (ov < 1e-6) break;
    x -= 0.02;
  }
  x = best.x;
  const c = V(x, fr.crankY, cz);
  radiatorCore(asm, c, X.clone().negate(), V(0, 1, 0), w, h, t);
  // Seitenkästen
  const tankY = [-1, 1].map((s) => c.clone().add(V(0, s * (w / 2 + 0.024), 0)));
  for (const tc of tankY) asm.add(roundBox(t * 1.15, h * 1.06, 0.048, 0.01), st.tank, basis(tc, X, UP));
  // Kühlerdeckel
  asm.add(cyl(0.012, 0.012, 0.02), st.tank, frame(tankY[1].clone().add(V(0, 0, h * 0.53)), UP));
  asm.add(cyl(0.02, 0.02, 0.008), 'stahl', frame(tankY[1].clone().add(V(0, 0, h * 0.53 + 0.02)), UP));
  // Drückerlüfter vorne (animiert!)
  const extraMeshes = [];
  const fans = w > 0.46 ? [-w / 4, w / 4] : [0];
  const R = Math.min(h * 0.42, w / (fans.length * 2) - 0.012);
  fans.forEach((dy, fi) => {
    const fc = c.clone().add(V(-t / 2 - 0.03, dy, 0));
    extraMeshes.push(...fanMeshes(model, {
      asm,
      partId: fans.length > 1 ? `radiator_fan_${fi + 1}` : 'radiator_fan',
      label: `Kühlerlüfter (${label})`,
      workshopGroup: 'coolingOil',
      dims: 'Kühlung',
      explode: V(-0.34, 0, 0),
      at: fc,
      dir: X.clone().negate(),
      R
    }));
    asm.add(cyl(R * 0.3, R * 0.3, 0.025, 20), 'dunkel', frame(fc.clone().add(V(0.0, 0, 0)), X));
    for (const s of [-1, 1]) asm.add(box(0.025, 0.006, 0.01), 'dunkel', frame(fc.clone().add(V(0.012, s * R * 0.75, 0)), UP));
  });
  // Anschlüsse: Vorlauf oben, Rücklauf unten (Zweipass: beide am selben Kasten)
  const inTank = tankY[1];
  const outTank = st.dual ? tankY[1] : tankY[0];
  const inlet = inTank.clone().add(V(t / 2 + 0.02, 0, h * 0.34));
  const outlet = outTank.clone().add(V(t / 2 + 0.02, 0, -h * 0.34));
  for (const p of [inlet, outlet]) asm.add(cyl(0.017 * k, 0.017 * k, 0.03, 20), st.tank, frame(p.clone().add(V(-0.03, 0, 0)), X));
  // Thermostat am Kopf, Wasserpumpe am Block
  const wp = find(model, /^water_pump_housing$/);
  const heads = find(model, /^(cylinder_head|rotor_housing)(_\d+)?$/);
  const hb = heads.length ? boxOf(heads) : fr.core;
  const thermoY = heads.length > 1 ? boxOf([heads[0]]).getCenter(new THREE.Vector3()).y : (hb.min.y + hb.max.y) / 2;
  const thermo = V(hb.min.x - 0.01, thermoY, Math.min(hb.max.z - 0.03, fr.core.max.z + 0.04));
  const pump = wp.length ? (() => { const b = boxOf(wp); const pc = centerOf(b); return V(b.min.x - 0.004, pc.y, pc.z); })() : V(fr.core.min.x - 0.01, fr.crankY, fr.crankZ + 0.05);
  asm.add(cyl(0.022 * k, 0.018 * k, 0.03, 20), 'aluguss', frame(thermo.clone().add(V(0.012, 0, 0)), X.clone().negate()));
  const r = 0.016 * k;
  hose(hoses, inlet, thermo.clone().add(V(-0.018, 0, 0)), r, st.hose, 0.04);
  if (st.ewp) {
    const outSign = st.dual ? 1 : -1;
    const pp = V(outlet.x + 0.045 * k, outTank.y + outSign * (0.045 + 0.014 * k), outlet.z);
    const e = ewp(asm, pp, X, k);
    hose(hoses, outlet, pp.clone().add(V(-0.004, 0, 0)), r, st.hose, -0.01);
    hose(hoses, e.inlet, pump, r, st.hose, -0.02);
    asm.add(box(0.014 * k, 0.045 * k, 0.012 * k), 'alu', frame(pp.clone().add(V(0, -outSign * 0.026 * k, 0)), UP));
    asm.add(roundBox(0.04, 0.04, 0.02, 0.006), 'kunststoff', basis(tankY[0].clone().add(V(0, -0.035, h * 0.2)), X, UP));
  } else {
    hose(hoses, outlet, pump, r, st.hose, -0.03);
  }
  if (st.swirl) {
    const radBox = new THREE.Box3(
      V(x - depth + t / 2, fr.crankY - w / 2 - yPad, cz - h / 2 - 0.02),
      V(x + ewpBack + 0.02, fr.crankY + w / 2 + yPad, cz + h / 2 + 0.04)
    );
    const swirlObs = [...obs, radBox];
    const swirlHalf = V(0.034 * k, 0.034 * k, 0.062 * k);
    const cands = [];
    for (const dx of [-0.07, -0.04, 0.0, -0.11]) {
      for (const dy of [0.09, -0.09, 0.15, -0.15, 0.22, -0.22]) {
        for (const dz of [0.04, 0.09, 0.14]) {
          cands.push(thermo.clone().add(V(dx * k, dy * k, dz * k)));
        }
      }
    }
    for (const s of [1, -1]) {
      cands.push(V(x, fr.crankY + s * (w / 2 + 0.1 * k), cz + h * 0.35));
    }
    let bestSp = null;
    for (const cand of cands) {
      const sb = new THREE.Box3(cand.clone().sub(swirlHalf), cand.clone().add(swirlHalf));
      const ov = overlapVolume(sb, swirlObs);
      const score = ov * 1e6 + cand.distanceTo(thermo);
      if (!bestSp || score < bestSp.score) bestSp = { score, ov, p: cand };
      if (ov < 1e-8 && cand.distanceTo(thermo) < 0.22 * k) break;
    }
    const sp = bestSp.p;
    asm.add(cyl(0.03 * k, 0.03 * k, 0.1 * k, 24), 'alu', frame(sp.clone().add(V(0, 0, -0.05 * k)), UP));
    asm.add(cyl(0.018, 0.018, 0.012), 'rot', frame(sp.clone().add(V(0, 0, 0.05 * k)), UP));
    hoses.tube([sp.clone().add(V(0, 0, 0.03)), sp.clone().lerp(thermo, 0.5).add(V(0, 0, 0.04)), thermo.clone().add(V(-0.01, 0, 0.012))], 0.006, 'geflecht');
  }
  if (st.tag) addTag(asm, st.tag, tankY[0].clone().add(V(-t * 0.58, 0, h * 0.25)), X.clone().negate(), UP, 0.05);
  return { meshes: [...asm.meshes(), ...hoses.meshes(), ...extraMeshes] };
}

function bikeRadiator(model, option) {
  const st = COOLING[option] || COOLING.cool_stock;
  const fr = engineFrame(model);
  const k = THREE.MathUtils.clamp(fr.k, 0.5, 1.1);
  const cylParts = find(model, /^(cylinder|cylinder_head)(_\d+)?$/);
  if (!cylParts.length) return null;
  const cb = boxOf(cylParts);
  const back = find(model, /^(silencer|carb_body|air_filter|expansion_chamber)(_\d+)?$/);
  const rearSign = back.length ? Math.sign(centerOf(boxOf(back)).y - centerOf(cb).y) || -1 : -1;
  const exch = find(model, /^expansion_chamber(_\d+)?$/);
  const frontEdge = Math.max(rearSign < 0 ? cb.max.y : -cb.min.y, exch.length ? (rearSign < 0 ? boxOf(exch).max.y : -boxOf(exch).min.y) : -Infinity);
  const y = rearSign < 0 ? frontEdge + 0.06 : -(frontEdge + 0.06);
  if ((model.isCustomProcedural || model.info?.isCustomProcedural) && has(model, /^magneto_rotor$/)) return carRadiator(model, option);
  const w = Math.max(0.14, sizeOf(cb).x * 1.18);
  const h = Math.max(0.12, sizeOf(cb).z * 1.15);
  const c = V(centerOf(cb).x, y, centerOf(cb).z + h * 0.1);
  const label = optName('coolingSystem', option, 'Kühlsystem');
  const asm = new Assembly(model, 'radiator', label, 'coolingOil', 'Kühlung', V(0, -rearSign * 0.15, 0), false, { housing: true });
  const n = V(0, -rearSign, 0);
  radiatorCore(asm, c, n, X, w, h, st.t * k * 0.8);
  for (const s of [-1, 1]) asm.add(roundBox(st.t * k * 0.9, h * 1.04, 0.03, 0.006), st.tank, basis(c.clone().add(V(s * (w / 2 + 0.016), 0, 0)), V(0, 1, 0), UP));
  const top = V(c.x + w / 2, y + rearSign * 0.02, c.z + h * 0.35);
  const bottom = V(c.x - w / 2, y + rearSign * 0.02, c.z - h * 0.35);
  const head = V(centerOf(cb).x, rearSign < 0 ? cb.max.y : cb.min.y, cb.max.z - 0.02);
  const base = V(centerOf(cb).x, rearSign < 0 ? cb.max.y : cb.min.y, cb.min.z + 0.02);
  const r = 0.01 * k;
  asm.tube([top, top.clone().add(V(0, rearSign * 0.03, 0.02)), head.clone().add(V(0, -rearSign * 0.03, 0.02)), head], r, st.hose);
  if (st.ewp) {
    const pp = bottom.clone().add(V(0, rearSign * 0.05, -0.02));
    ewp(asm, pp, V(0, rearSign, 0), k * 0.7);
    asm.tube([bottom, pp], r, st.hose);
    asm.tube([pp.clone().add(V(0, rearSign * 0.07 * k, 0)), base.clone().add(V(0, -rearSign * 0.02, 0)), base], r, st.hose);
  } else {
    asm.tube([bottom, bottom.clone().add(V(0, rearSign * 0.03, -0.02)), base.clone().add(V(0, -rearSign * 0.03, -0.01)), base], r, st.hose);
  }
  return { meshes: asm.meshes() };
}

function radialCooling(model, option) {
  const fr = engineFrame(model);
  const heads = bySuffix(model.parts, 'cylinder_head');
  const cyls = bySuffix(model.parts, 'cylinder');
  if (!heads.length) return null;
  let R = 0;
  let hx0 = Infinity;
  let hx1 = -Infinity;
  for (const [, parts] of heads) {
    const b = boxOf(parts);
    const c = centerOf(b);
    R = Math.max(R, Math.hypot(c.y - fr.crankY, c.z - fr.crankZ) + Math.max(sizeOf(b).y, sizeOf(b).z) * 0.35);
    hx0 = Math.min(hx0, b.min.x);
    hx1 = Math.max(hx1, b.max.x);
  }
  const label = optName('coolingSystem', option, 'Kühlluftführung');
  const asm = new Assembly(model, 'cowling', label, 'coolingOil', 'Kühlung', V(-0.2, 0, 0));
  const mat = option === 'cool_stock' ? 'aluguss' : option === 'cool_endurance' ? 'dunkel' : 'edelstahl';
  const L = (hx1 - hx0) * 0.45 + 0.04;
  // NACA-Haube als kurzer offener Ring mit Lippe vorne (Zylinderköpfe bleiben sichtbar)
  asm.add(lathe([[R + 0.012, 0], [R + 0.03, 0.02], [R + 0.036, L * 0.6], [R + 0.032, L]], 72), mat, frame(V(hx0 - 0.03, fr.crankY, fr.crankZ), X));
  asm.add(torus(R + 0.013, 0.007, 72), mat, frame(V(hx0 - 0.03, fr.crankY, fr.crankZ), X));
  // Leitbleche hinter jedem Zylinder
  for (const [, parts] of cyls) {
    const b = boxOf(parts);
    const c = centerOf(b);
    const u = V(0, c.y - fr.crankY, c.z - fr.crankZ).normalize();
    const len = Math.max(sizeOf(b).y, sizeOf(b).z);
    asm.add(box(0.003, len * 0.95, Math.max(0.05, Math.min(sizeOf(b).y, sizeOf(b).z, sizeOf(b).x) * 0.9)), 'aluguss', basis(V(b.max.x + 0.006, c.y, c.z), X, u));
  }
  const rearParts = find(model, /^(exhaust_collector_ring|intake_pipe(_\d+)?)$/);
  const ringMaxX = rearParts.length ? boxOf(rearParts).max.x : hx1;
  const rearX = Math.max(hx1 + 0.08, ringMaxX + 0.045);
  const extraMeshes = [];
  if (option === 'cool_ewp' || option === 'cool_endurance') {
    // Elektrisches Kühlgebläse hinter dem Abgas-Sammelring (animiert!)
    const fc = V(rearX, fr.crankY + R * 0.55, fr.crankZ - R * 0.55);
    extraMeshes.push(...fanMeshes(model, {
      asm,
      partId: 'cowling_fan',
      label: 'Elektrisches Kühlgebläse',
      workshopGroup: 'coolingOil',
      dims: 'Kühlung',
      explode: V(-0.24, 0, 0),
      at: fc,
      dir: X,
      R: 0.07
    }));
    asm.add(cyl(0.075, 0.075, 0.04, 32), 'dunkel', frame(fc.clone().add(V(-0.02, 0, 0)), X));
  }
  if (option === 'cool_endurance') {
    const oc = V(rearX, fr.crankY - R * 0.6, fr.crankZ - R * 0.5);
    radiatorCore(asm, oc, X, V(0, 1, 0), 0.16, 0.1, 0.04);
  }
  return { meshes: [...asm.meshes(), ...extraMeshes] };
}

function coolingSystem(model, option) {
  if (has(model, /^nose_case$/)) return radialCooling(model, option);
  if (!has(model, /^water_pump_housing$/) && has(model, /^(crankcase_left|expansion_chamber|crankcase)(_\d+)?$/)) return bikeRadiator(model, option);
  return carRadiator(model, option);
}

// ---------- Diesel-Hochdruckpumpen und Düsen ----------

function cp3(asm, at, k, small) {
  const r = (small ? 0.032 : 0.038) * k;
  const len = (small ? 0.085 : 0.1) * k;
  asm.add(cyl(r, r, len, 28), small ? 'dunkel' : 'aluguss', frame(at, X));
  asm.add(cyl(r * 1.3, r * 1.3, 0.02 * k, 28), 'aluguss', frame(at.clone().add(V(-0.02 * k, 0, 0)), X));
  asm.add(cyl(0.012 * k, 0.012 * k, 0.03 * k), 'kunststoff', frame(at.clone().add(V(len * 0.6, 0, r * 0.9)), UP));
  asm.add(box(0.014 * k, 0.012 * k, 0.012 * k), 'kunststoff', frame(at.clone().add(V(len * 0.6, 0, r * 0.9 + 0.032 * k)), UP));
  const out = at.clone().add(V(len * 0.25, 0, r));
  asm.add(hex(0.008 * k, 0.012 * k), 'stahl', frame(out, UP));
  return out.clone().add(V(0, 0, 0.012 * k));
}

function dieselPump(model, option) {
  const fr = engineFrame(model);
  const k = THREE.MathUtils.clamp(fr.k, 0.8, 1.4);
  const label = optName('dieselPump', option, 'Einspritzpumpe');
  const asm = new Assembly(model, 'injection_pump', label, 'fuel', 'Kraftstoff', V(0, 0, 0.1));
  const lines = new Assembly(model, 'injection_pump_lines', label, 'fuel', 'Kraftstoff', V(0, 0, 0.08));
  const rails = find(model, /^common_rail(_\d+)?$/);
  const injectors = bySuffix(model.parts, 'fuel_injector');
  const manifold = find(model, /^(intake_manifold|common_rail)(_\d+)?$/);
  const side = manifold.length ? Math.sign(centerOf(boxOf(manifold)).y - fr.crankY) || -1 : -1;
  const core = fr.core;
  const hide = [];

  if (['dpump_bosio_r520', 'dpump_firad80', 'dpump_firad120'].includes(option)) {
    // Größere Düsen bzw. Pumpe-Düse-Elemente: Farbring und Kappe an jedem Injektor
    const color = option === 'dpump_bosio_r520' ? 'blau' : 'rot';
    for (const [, parts] of injectors) {
      const b = boxOf(parts);
      const c = centerOf(b);
      const r = Math.max(0.006, Math.min(sizeOf(b).x, sizeOf(b).y) * 0.6);
      asm.add(torus(r * 1.05, 0.0025), color, frame(V(c.x, c.y, b.max.z - 0.012), UP));
      asm.add(cyl(r * 0.9, r * 0.9, 0.008), color, frame(V(c.x, c.y, b.max.z), UP));
    }
    if (option === 'dpump_firad120') {
      const heads = find(model, /^cylinder_head(_\d+)?$/);
      const hb = heads.length ? boxOf(heads) : core;
      const at = V(hb.max.x + 0.03 * k, centerOf(hb).y, hb.max.z - 0.03 * k);
      asm.add(roundBox(0.05 * k, 0.07 * k, 0.06 * k, 0.008), 'alu', basis(at, X, UP));
      for (const s of [-1, 1]) asm.add(hex(0.008, 0.012), 'blau', frame(at.clone().add(V(0.012, s * 0.02 * k, 0.035 * k)), UP));
      addTag(asm, 'FIRAD +120%', at.clone().add(V(0.0251 * k, 0, 0)), X, UP, 0.06 * k);
    } else {
      const ref = injectors.length ? boxOf(injectors[0][1]) : core;
      addTag(asm, option === 'dpump_bosio_r520' ? 'BOSIO 520' : 'FIRAD +80%', V(ref.min.x - 0.03, centerOf(ref).y, ref.max.z + 0.002), UP, X.clone().negate(), 0.05);
    }
    if (!asm.geos.size) return null;
    return { meshes: asm.meshes() };
  }

  const railEnd = rails.length ? (() => { const b = boxOf(rails); return V(b.min.x, centerOf(b).y, centerOf(b).z); })() : V(core.min.x + 0.05, fr.crankY + side * sizeOf(core).y * 0.5, core.max.z);
  const obs = obstacles(model, /^(common_rail|injection_line)(_\d+)*$/);
  const pick = (cands, bx) => {
    let best = null;
    for (const c of cands) {
      const b = new THREE.Box3(c.clone().sub(bx), c.clone().add(bx));
      const ov = overlapVolume(b, obs);
      if (!best || ov < best.ov) best = { ov, c };
    }
    return best.c;
  };
  const sy = sizeOf(core).y / 2;
  if (option === 'dpump_p_pump') {
    const n = Math.max(4, injectors.length || 6);
    const len = Math.min(sizeOf(core).x * 0.85, n * 0.05 * k);
    const base = pick([
      V(core.min.x + 0.02, fr.crankY + side * (sy + 0.05 * k), fr.crankZ + 0.02),
      V(core.min.x + 0.02, fr.crankY + side * (sy + 0.09 * k), fr.crankZ - 0.04),
      V(core.min.x + 0.02, fr.crankY - side * (sy + 0.06 * k), fr.crankZ)
    ].map((c) => c.add(V(len / 2, 0, 0))), V(len / 2, 0.05 * k, 0.06 * k)).sub(V(len / 2, 0, 0));
    asm.add(box(len, 0.1 * k, 0.07 * k), 'aluguss', basis(base.clone().add(V(len / 2, 0, 0)), X, UP));
    asm.add(cyl(0.05 * k, 0.05 * k, 0.08 * k, 28), 'aluguss', frame(base.clone().add(V(len, 0, 0)), X));
    asm.add(cyl(0.025 * k, 0.025 * k, 0.04 * k, 20), 'dunkel', frame(base.clone().add(V(len + 0.04 * k, 0, 0.05 * k)), UP));
    asm.add(cyl(0.045 * k, 0.045 * k, 0.025 * k, 28), 'stahl', frame(base.clone().add(V(-0.025 * k, 0, 0)), X));
    const sorted = injectors.map(([, p]) => centerOf(boxOf(p))).sort((a, b) => a.x - b.x);
    for (let i = 0; i < n; i++) {
      const at = base.clone().add(V((len * (i + 0.5)) / n, 0, 0.05 * k));
      asm.add(hex(0.008 * k, 0.014 * k), 'stahl', frame(at, UP));
      const target = sorted[i];
      if (target) lines.tube([at.clone().add(V(0, 0, 0.014 * k)), at.clone().add(V(0, 0, 0.06 * k)), target.clone().lerp(at, 0.4).add(V(0, 0, 0.09 * k)), target.clone().add(V(0, 0, 0.03))], 0.0028, 'stahl', 8);
    }
    const outSign = Math.sign(base.y - fr.crankY) || side;
    addTag(asm, 'P7100', base.clone().add(V(len / 2, outSign * 0.0351 * k, 0)), V(0, outSign, 0), UP, 0.06 * k);
    hide.push(/^(common_rail|injection_line)(_\d+)*$/);
    return { meshes: [...asm.meshes(), ...lines.meshes()], hide: (id) => hide.some((re) => re.test(id)) };
  }
  const small = option === 'dpump_stock';
  const count = option === 'dpump_dual' ? 2 : 1;
  const bx = V(0.07 * k, 0.05 * k, 0.05 * k);
  const first = pick([
    V(core.min.x + 0.06 * k, fr.crankY + side * (sy + 0.045 * k), fr.crankZ + sizeOf(core).z * 0.15),
    V(core.min.x + 0.06 * k, fr.crankY + side * (sy + 0.08 * k), fr.crankZ - 0.02),
    V(core.min.x + 0.06 * k, fr.crankY - side * (sy + 0.05 * k), fr.crankZ + 0.05),
    V(core.min.x - 0.02, fr.crankY + side * sy * 0.6, fr.crankZ + sizeOf(core).z * 0.3)
  ], bx);
  for (let i = 0; i < count; i++) {
    const at = first.clone().add(V(i * 0.13 * k, 0, 0));
    const out = cp3(asm, at, k, small);
    lines.tube([out, out.clone().add(V(0, 0, 0.04)), out.clone().lerp(railEnd, 0.5).add(V(0, 0, 0.06)), railEnd.clone().add(V(-0.02, 0, 0)), railEnd], 0.0035, 'stahl', 8);
  }
  if (!small) addTag(asm, count === 2 ? 'DUAL CP3' : 'CP3', first.clone().add(V(0.05 * k, 0, 0.043 * k)), UP, X.clone().negate(), 0.045 * k);
  return { meshes: [...asm.meshes(), ...lines.meshes()] };
}

// ---------- Wankel: Peripheralport mit Einlasstrichtern im Läufergehäuse ----------

function rotaryPeripheral(model, option) {
  if (option !== 'rport_peripheral') return null;
  const housings = bySuffix(model.parts, 'rotor_housing');
  if (!housings.length) return null;
  const fr = engineFrame(model);
  const manifold = find(model, /^intake_manifold(_\d+)?$/);
  const side = manifold.length ? Math.sign(centerOf(boxOf(manifold)).y - fr.crankY) || -1 : -1;
  const asm = new Assembly(model, 'peripheral_port', optName('rotaryPorting', option, 'Peripheralport'), 'internals', 'Ansaugung', V(0, side * 0.12, 0.08));
  for (const [, parts] of housings) {
    const b = boxOf(parts);
    const c = centerOf(b);
    const p0 = V(c.x, fr.crankY, b.max.z - 0.002);
    const r = Math.min(0.022, sizeOf(b).x * 0.32);
    asm.add(roundBox(sizeOf(b).x * 0.9, sizeOf(b).x * 0.9, 0.012, 0.006), 'aluguss', basis(p0.clone().add(V(0, 0, 0.006)), X, V(0, 1, 0)));
    const p1 = p0.clone().add(V(0, side * 0.03, 0.05));
    const p2 = p0.clone().add(V(0, side * 0.06, 0.1));
    asm.tube([p0, p0.clone().add(V(0, 0, 0.03)), p1, p2], r, 'alu');
    asm.add(lathe([[r, 0], [r * 1.05, 0.02], [r * 1.6, 0.04], [r * 1.65, 0.042]], 28), 'alu', frame(p2, p2.clone().sub(p1).normalize()));
  }
  return { meshes: asm.meshes() };
}

export const MISC_BUILDERS = {
  coolingSystem,
  dieselPump,
  rotaryPorting: rotaryPeripheral
};
