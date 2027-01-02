// Zylinderkopf-Bauart (Ventildeckel/Nockenkasten) und variable Ventilsteuerung.
// Die neuen Deckel werden auf der Grundfläche der vorhandenen Ventildeckel gebaut (bei Sternmotoren
// auf den Zylinderköpfen), Zündspulen behalten ihre Durchbrüche.
import {
  THREE, UP, X, boxOf, centerOf, sizeOf, surface, bySuffix, find, has, engineFrame, basis, frame,
  lathe, cyl, hex, torus, box, roundBox, Assembly, animatedPart, addTag, optName
} from './bolt-on-core.js?v=20270102e';

// Bauart -> Aussehen des Deckels
const STYLE = {
  ohv_2v: { humps: 0, base: 'dunkel', top: 'dunkel', tag: 'OHV', low: 0.72, ribs: 2 },
  sohc_2v: { humps: 1, base: 'aluguss', top: 'aluguss', tag: 'SOHC' },
  sohc_3v: { humps: 1, base: 'alu', top: 'aluguss', tag: 'SOHC 3V', cross: true },
  dohc_4v: { humps: 2, base: 'alu', top: 'rot', tag: 'DOHC 16V' },
  dohc_5v: { humps: 2, base: 'alu', top: 'dunkel', tag: 'DOHC 5V', fins: true },
  desmo_4v: { humps: 2, base: 'rot', top: 'rot', tag: 'DESMO', cross: true },
  freevalve: { humps: 0, base: 'dunkel', top: 'alu', tag: 'FREEVALVE', actuators: true, low: 0.6 }
};

// Nockenwellen und Steuertrieb, die beim nockenlosen Freevalve-Kopf entfallen
const CAMTRAIN = /^((intake|exhaust)_(camshaft|cam_cap|cam_sprocket|cam_gear)|timing_chain|chain_guide|chain_tensioner|camshaft|cam_sprocket|cam_hub|cam_ring_(intake|exhaust))(_\d+)*$/;
// Stoßstangen-Ventiltrieb (OHV V8/V10 & Sternmotor), der bei obenliegender Nockenwelle oder Freevalve entfällt
const PUSHRODS = /^((intake|exhaust)_(rocker|rocker_box|rocker_shaft|pushrod|pushrod_tube|lifter)|rocker_shaft)(_\d+)*$|^(intake|exhaust)_tappet(_\d+)?$/;

// Jeder Zylinderkopf mit eigenem Achsenkreuz: a entlang der Kurbelwelle, u vom Kurbeltrieb weg, s quer dazu.
// Ausdehnung des Deckels (oder Kopfes) in diesen Richtungen.
export function headFrames(model) {
  const fr = engineFrame(model);
  let groups = bySuffix(model.parts, 'valve_cover');
  let kind = 'cover';
  if (!groups.length) {
    const map = new Map();
    for (const part of model.parts) {
      const m = /^head_cover((?:_\d+)*)_[a-z]+(?:_\d+)?$/.exec(part.obj.userData.partId);
      if (m) map.set(m[1] || '', [...(map.get(m[1] || '') || []), part]);
    }
    groups = [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
    kind = 'cover';
  }
  if (!groups.length) {
    groups = bySuffix(model.parts, 'cylinder_head');
    kind = 'head';
  }
  return groups.map(([suffix, parts]) => {
    const b = boxOf(parts);
    const c = centerOf(b);
    const u = new THREE.Vector3(0, c.y - fr.crankY, c.z - fr.crankZ);
    if (u.lengthSq() < 4e-4) u.copy(UP);
    u.normalize();
    const a = X.clone();
    const s = new THREE.Vector3().crossVectors(a, u).normalize();
    const pts = parts.flatMap((p) => surface(p, 2500).map((q) => q.p));
    const range = (dir) => {
      let lo = Infinity;
      let hi = -Infinity;
      for (const p of pts) {
        const d = p.dot(dir);
        if (d < lo) lo = d;
        if (d > hi) hi = d;
      }
      return [lo, hi];
    };
    const [a0, a1] = range(a);
    const [u0, u1] = range(u);
    const [s0, s1] = range(s);
    const toWorld = (pa, pu, ps) => a.clone().multiplyScalar(pa).addScaledVector(u, pu).addScaledVector(s, ps);
    return { suffix, parts, kind, a, u, s, a0, a1, u0, u1, s0, s1, box: b, center: c, toWorld, fr };
  });
}

// Teile innerhalb der Grundfläche eines Kopfes (Spulen, Ventile), in Kopfkoordinaten.
// through: nur Teile, die durch den Deckel nach außen ragen (Zündspulen), nicht Kerzen seitlich unter dem Deckel
function inside(h, parts, through = false) {
  const out = [];
  for (const p of parts) {
    const pb = boxOf([p]);
    const c = centerOf(pb);
    const pa = c.dot(h.a);
    const ps = c.dot(h.s);
    const pu = c.dot(h.u);
    if (pa < h.a0 - 0.005 || pa > h.a1 + 0.005 || ps < h.s0 - 0.005 || ps > h.s1 + 0.005) continue;
    if (pu < h.u0 - 0.25) continue;
    if (through) {
      let top = -Infinity;
      for (const x of [pb.min.x, pb.max.x]) for (const y of [pb.min.y, pb.max.y]) for (const z of [pb.min.z, pb.max.z]) top = Math.max(top, new THREE.Vector3(x, y, z).dot(h.u));
      if (top < h.u0 + (h.u1 - h.u0) * 0.6) continue;
    }
    const sz = sizeOf(pb);
    out.push({ pa, ps, pu, r: Math.max(0.006, Math.min(sz.x, Math.max(sz.y, sz.z)) * 0.5) });
  }
  return out;
}

// Strecke [lo, hi] ohne die Bereiche um die Hindernisse
function segments(lo, hi, blocks) {
  let segs = [[lo, hi]];
  for (const [b0, b1] of blocks) {
    const next = [];
    for (const [s0, s1] of segs) {
      if (b1 <= s0 || b0 >= s1) next.push([s0, s1]);
      else {
        if (b0 - s0 > 0.008) next.push([s0, b0]);
        if (s1 - b1 > 0.008) next.push([b1, s1]);
      }
    }
    segs = next;
  }
  return segs;
}

// Nockenbuckel als obere Halbschale entlang lokaler X (ragt nicht nach unten in den Zylinderkopf)
function hump(len, rh, rv) {
  const r = Math.min(rh, len / 2);
  const g = lathe([[0, 0], [r * 0.62, 0], [r * 0.92, r * 0.28], [r, r * 0.62], [r, len - r * 0.62], [r * 0.92, len - r * 0.28], [r * 0.62, len], [0, len]], 28);
  g.rotateZ(-Math.PI / 2);
  g.translate(-len / 2, 0, 0);
  g.scale(1, rv / r, rh / r);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < 0) pos.setY(i, 0);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

function buildCover(model, h, option, style, asm) {
  const k = h.fr.k;
  const L = h.a1 - h.a0;
  const W = h.s1 - h.s0;
  const oldH = Math.max(0.02, h.u1 - h.u0);
  const onHead = h.kind === 'head';
  const base0 = onHead ? h.u1 : h.u0;
  const Hn = onHead ? Math.max(0.035, 0.055 * k) * (style.low || 1) : oldH * (style.low || 1);
  const amid = (h.a0 + h.a1) / 2;
  const smid = (h.s0 + h.s1) / 2;
  const M = basis(h.toWorld(amid, base0, smid), h.a, h.u);
  const put = (geo, mat, local) => asm.add(geo, mat, local ? M.clone().multiply(local) : M.clone());
  const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);

  // Zündspulen und Ventile in Kopfkoordinaten relativ zur Deckelmitte
  const coils = inside(h, find(model, /^(ignition_coil|ignition_coil_leading|ignition_coil_trailing|spark_plug_body|spark_plug)(_\d+)*$/), true).map((c) => ({
    x: c.pa - amid,
    z: c.ps - smid,
    r: Math.min(0.022, c.r + 0.004)
  }));
  const hb = Math.min(Hn * 0.42, 0.02 * k + 0.004);

  // Dichtfläche und Grundplatte
  const plate = roundBox(L, W, hb, Math.min(0.012, W * 0.12));
  plate.rotateX(Math.PI / 2);
  put(plate, style.base, T(0, hb / 2, 0));
  // Umlaufender Flansch mit Schrauben
  const bolts = Math.max(4, Math.round(L / 0.07) * 2);
  for (let i = 0; i < bolts; i++) {
    const row = i % 2 ? 1 : -1;
    const t = (Math.floor(i / 2) + 0.5) / Math.ceil(bolts / 2);
    put(hex(0.0045, 0.006), 'stahl', T(-L / 2 + L * t, hb, row * (W / 2 - 0.007)));
  }

  const topY = Hn;
  if (style.humps) {
    const lanes = style.humps === 2 ? [-W * 0.25, W * 0.25] : [0];
    const rh = style.humps === 2 ? Math.min(W * 0.2, 0.05 * k) : Math.min(W * 0.26, 0.06 * k);
    const rv = Math.max(0.006, topY - hb * 0.5);
    for (const z of lanes) {
      // Nur Spulen, die direkt auf der Buckellinie stehen, unterbrechen den Buckel; Spulen im Tal bekommen einen Schacht
      const blocks = coils.filter((c) => Math.abs(c.z - z) < rh * 0.55).map((c) => [c.x - c.r - 0.005, c.x + c.r + 0.005]);
      for (const [x0, x1] of segments(-L / 2 + 0.006, L / 2 - 0.006, blocks)) {
        const len = x1 - x0;
        if (len < 0.012) continue;
        put(hump(len, rh, rv), style.top, T((x0 + x1) / 2, hb * 0.5, z));
        if (style.fins) {
          for (const f of [-0.5, 0, 0.5]) put(box(len * 0.92, 0.003, 0.0025), 'alu', T((x0 + x1) / 2, hb * 0.5 + rv * 0.97, z + f * rh * 0.6));
        }
      }
    }
    if (style.cross) {
      const n = Math.max(3, Math.round(L / 0.045));
      for (let i = 1; i < n; i++) {
        const x = -L / 2 + (L * i) / n;
        if (coils.some((c) => Math.abs(c.x - x) < c.r + 0.006 && Math.abs(c.z) < W * 0.4)) continue;
        put(box(0.004, (topY - hb) * 0.7, W * 0.86), style.base === 'rot' ? 'alu' : style.top, T(x, hb + (topY - hb) * 0.35, 0));
      }
    }
  } else {
    // Flacher Deckel (OHV gepresst bzw. Freevalve gefräst)
    const lid = roundBox(L * 0.97, W * 0.9, topY - hb, Math.min(0.01, W * 0.1));
    lid.rotateX(Math.PI / 2);
    put(lid, style.top === 'alu' && style.actuators ? 'dunkel' : style.top, T(0, hb + (topY - hb) / 2, 0));
    for (let i = 0; i < (style.ribs || 0); i++) {
      const z = (i - ((style.ribs || 1) - 1) / 2) * W * 0.3;
      const blocks = coils.filter((c) => Math.abs(c.z - z) < c.r + 0.006).map((c) => [c.x - c.r - 0.004, c.x + c.r + 0.004]);
      for (const [x0, x1] of segments(-L * 0.44, L * 0.44, blocks)) put(box(x1 - x0, 0.004, 0.008), 'dunkel', T((x0 + x1) / 2, topY + 0.002, z));
    }
  }

  // Spulenschächte als Ringe (auf tatsächlicher Deckelhöhe: hb im Tal, topY auf Buckel)
  const rhLane = style.humps === 2 ? Math.min(W * 0.2, 0.05 * k) : Math.min(W * 0.26, 0.06 * k);
  const lanesList = style.humps === 2 ? [-W * 0.25, W * 0.25] : style.humps === 1 ? [0] : [];
  for (const c of coils) {
    const onHump = !style.humps || lanesList.some((z) => Math.abs(c.z - z) < rhLane * 0.65);
    const ringY = onHump ? topY - 0.001 : hb + 0.001;
    put(torus(c.r, 0.0025), 'dunkel', T(c.x, ringY, c.z));
  }

  // Öleinfülldeckel bzw. Entlüftung in einer Lücke zwischen den Spulen (bündig auf Buckel bzw. Platte)
  if (!style.actuators) {
    const xs = coils.map((c) => c.x).sort((p, q) => p - q);
    let fx = L * 0.3;
    let gap = 0;
    const cand = [-L / 2 + 0.03, ...xs, L / 2 - 0.03];
    for (let i = 1; i < cand.length; i++) {
      if (cand[i] - cand[i - 1] > gap) {
        gap = cand[i] - cand[i - 1];
        fx = (cand[i] + cand[i - 1]) / 2;
      }
    }
    const fz = style.humps === 2 ? W * 0.25 : style.humps === 1 ? W * 0.3 : 0;
    const fy = style.humps === 1 ? hb : topY;
    put(cyl(0.017 * k, 0.017 * k, 0.006), 'dunkel', T(fx, fy, fz));
    put(cyl(0.014 * k, 0.012 * k, 0.012), style.humps === 2 ? 'dunkel' : 'alu', T(fx, fy + 0.006, fz));
  }

  // Freevalve: ein pneumatischer Aktuator je Ventil, Druckleitungen längs auf beiden Seiten
  if (style.actuators) {
    let valves = inside(h, find(model, /^(intake|exhaust)_valve(_\d+)*$/)).map((v) => ({ x: v.pa - amid, z: v.ps - smid }));
    if (!valves.length) {
      const n = Math.max(2, Math.round(L / 0.045));
      valves = [];
      for (let i = 0; i < n; i++) for (const z of [-W * 0.25, W * 0.25]) valves.push({ x: -L / 2 + (L * (i + 0.5)) / n, z });
    }
    const ra = Math.min(0.012 * k, W * 0.09);
    const ha = topY * 0.75 + 0.012;
    for (const v of valves) {
      if (coils.some((c) => Math.hypot(c.x - v.x, c.z - v.z) < c.r + ra)) continue;
      put(cyl(ra, ra, ha, 18), 'alu', T(v.x, topY - 0.002, v.z));
      put(cyl(ra * 1.05, ra * 1.05, 0.006, 18), 'blau', T(v.x, topY - 0.002 + ha, v.z));
    }
    for (const side of [-1, 1]) {
      const z = side * (W / 2 - 0.012);
      const g = cyl(0.0055, 0.0055, L * 0.94, 16);
      g.rotateZ(-Math.PI / 2);
      g.translate(-L * 0.47, 0, 0);
      put(g, 'geflecht', T(0, topY * 0.7, z));
      put(hex(0.008, 0.012), 'blau', new THREE.Matrix4().makeRotationZ(Math.PI / 2).premultiply(T(-L * 0.47, topY * 0.7, z)));
    }
  }

  // Typenschild auf der Stirnseite
  const front = h.toWorld(h.a0 - 0.0005, base0 + Math.max(hb * 0.5, Math.min(topY * 0.5, topY - 0.012)), smid);
  const tw = Math.min(0.07 * k, W * 0.5, Math.max(0.03, topY * 2.1));
  addTag(asm, style.tag, front, h.a.clone().negate(), h.u, tw);
  return { M, Hn, base0 };
}

function headValvetrain(model, option) {
  const style = STYLE[option];
  if (!style) return null;
  const heads = headFrames(model);
  if (!heads.length) return null;
  const label = optName('headValvetrain', option, 'Zylinderkopf');
  const meshes = [];
  const hide = [];
  heads.forEach((h, i) => {
    const asm = new Assembly(model, `head_cover${h.suffix || `_${i + 1}`}`, label, 'internals', 'Zylinderkopf', h.u.clone().multiplyScalar(0.11), false, { housing: true });
    const { base0 } = buildCover(model, h, option, style, asm);
    // Sternmotor mit obenliegender Nockenwelle: Königswelle vom Kurbelgehäuse zum Kopf (nicht bei nockenlosem Freevalve)
    if (h.kind === 'head' && option !== 'ohv_2v' && option !== 'freevalve') {
      const r0 = Math.max(0.12, sizeOf(h.fr.core).y * 0.45);
      const ax = h.a1 - 0.008;
      const sz = (h.s0 + h.s1) / 2;
      asm.rod(h.toWorld(ax, r0, sz), h.toWorld(ax, base0 + 0.01, sz), 0.008 * h.fr.k, 'alu');
      asm.add(cyl(0.013 * h.fr.k, 0.013 * h.fr.k, 0.02), 'aluguss', frame(h.toWorld(ax, base0 - 0.01, sz), h.u));
    }
    meshes.push(...asm.meshes());
  });
  if (heads[0].kind === 'cover') hide.push(/^(valve_cover|valve_cover_bolts|oil_filler_cap)(_\d+)?$/);
  if (option !== 'ohv_2v') hide.push(PUSHRODS);
  if (option === 'freevalve') hide.push(CAMTRAIN);
  return { meshes, hide: hide.length ? (id) => hide.some((re) => re.test(id)) : null };
}

// ---------- Variable Ventilsteuerung ----------

function phaser(model, parts, k, ring, idx, label) {
  const b = boxOf(parts);
  const c = centerOf(b);
  const sz = sizeOf(b);
  const r = Math.max(0.018, Math.max(sz.y, sz.z) / 2);
  const front = new THREE.Vector3(b.min.x, c.y, c.z);
  const dir = X.clone().negate();
  const meshes = animatedPart(model, {
    partId: `vvt_phaser_${idx}`,
    label: `Nockenwellenversteller (${label})`,
    workshopGroup: 'internals',
    dims: 'Ventiltrieb',
    explode: new THREE.Vector3(-0.12, 0, 0.04),
    pos: front,
    k: { t: 'rot', r: 0.5 },
    exactId: false
  }, (pAsm) => {
    pAsm.add(cyl(r * 0.6, r * 0.6, 0.016 * k + 0.004, 32), 'stahl', frame(new THREE.Vector3(0, 0, 0), dir));
    pAsm.add(cyl(r * 0.5, r * 0.44, 0.008, 32), 'dunkel', frame(dir.clone().multiplyScalar(0.016 * k + 0.004), dir));
    pAsm.add(torus(r * 0.6, 0.002), ring, frame(dir.clone().multiplyScalar(0.004), dir));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const at = dir.clone().multiplyScalar(0.016 * k + 0.012).add(new THREE.Vector3(0, Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32));
      pAsm.add(hex(0.0042, 0.004), 'stahl', frame(at, dir));
    }
  });
  return { front, r, c, meshes };
}

// Ölsteuerventil (Magnetventil mit Stecker) unterhalb des Verstellers
function controlValve(asm, at, k) {
  const dir = X.clone().negate();
  asm.add(cyl(0.011 * k, 0.011 * k, 0.03 * k), 'dunkel', frame(at, dir));
  asm.add(box(0.014 * k, 0.012 * k, 0.016 * k), 'kunststoff', frame(at.clone().addScaledVector(dir, 0.034 * k), dir));
  asm.add(hex(0.013 * k, 0.006), 'stahl', frame(at.clone().addScaledVector(dir, -0.006), dir));
}

function vvlSystem(model, option, ctx) {
  if (!['vvt_intake', 'vvt_dual', 'vtec_2stage', 'valvelift_full'].includes(option)) return null;
  const fr = engineFrame(model);
  const k = Math.max(0.7, fr.k);
  const label = optName('vvlSystem', option, 'Variable Ventilsteuerung');
  const asm = new Assembly(model, 'vvt_unit', label, 'internals', 'Ventiltrieb', new THREE.Vector3(-0.12, 0, 0.04));
  const isFreevalve =
    (ctx && ctx.parts && ctx.parts.headValvetrain === 'freevalve') ||
    has(model, /^head_cover(_\d+)?_geflecht$/);
  const extraMeshes = [];
  if (!isFreevalve) {
    const intake = bySuffix(model.parts, 'intake_cam_sprocket');
    const exhaust = bySuffix(model.parts, 'exhaust_cam_sprocket');
    const single = bySuffix(model.parts, 'cam_sprocket');
    const phased = [];
    const wantExhaust = option === 'vvt_dual' || option === 'valvelift_full';
    if (intake.length) phased.push(...intake.map(([, p]) => [p, 'blau']));
    else phased.push(...single.map(([, p]) => [p, 'blau']));
    if (wantExhaust) phased.push(...exhaust.map(([, p]) => [p, 'rot']));
    if (phased.length) {
      phased.forEach(([parts, ring], pi) => {
        const { front, r, c, meshes: pm } = phaser(model, parts, k, ring, pi + 1, label);
        extraMeshes.push(...pm);
        const isBoxerHead = Math.abs(c.y - fr.crankY) > Math.abs(c.z - fr.crankZ);
        const valvePos = isBoxerHead
          ? new THREE.Vector3(front.x - 0.004, c.y - Math.sign(c.y - fr.crankY) * r * 1.35, c.z)
          : new THREE.Vector3(front.x - 0.004, c.y, c.z - r * 1.3);
        controlValve(asm, valvePos, k);
      });
    } else {
      // Untenliegende Nockenwelle: Versteller hinter dem Steuerdeckel, sichtbar als Gehäusebuckel
      const tc = find(model, /^timing_cover$/);
      const head = find(model, /^cylinder_head(_\d+)?$/);
      const ref = tc.length ? boxOf(tc) : head.length ? boxOf(head) : fr.core;
      const at = new THREE.Vector3(ref.min.x, centerOf(ref).y, ref.max.z - Math.min(0.06, sizeOf(ref).z * 0.25));
      asm.add(cyl(0.036 * k, 0.03 * k, 0.018, 32), 'aluguss', frame(at, X.clone().negate()));
      controlValve(asm, at.clone().add(new THREE.Vector3(-0.004, 0, -0.05 * k)), k);
    }
  }

  // Ansaugseite: Seite des Saugrohrs bzw. der Einlassnockenwelle
  const inlet = find(model, /^(intake_manifold|intake_runner|intake_camshaft|throttle_body)(_\d+)*$/);
  const inletC = inlet.length ? centerOf(boxOf(inlet)) : fr.center;
  const heads = headFrames(model);
  heads.forEach((h, i) => {
    const sideSign = Math.sign((inletC.clone().sub(h.center)).dot(h.s)) || 1;
    const sEdge = sideSign > 0 ? h.s1 : h.s0;
    if (option === 'vtec_2stage') {
      // VTEC-Schieberventil mit Öldruckschalter an der Rückseite des Kopfes, Einlassseite
      const at = h.toWorld(h.a1 + 0.014, (h.u0 + h.u1) / 2 - (h.kind === 'cover' ? 0.03 : 0), sEdge - sideSign * 0.03);
      const back = h.a.clone();
      asm.add(box(0.024 * k, 0.05 * k, 0.034 * k), 'aluguss', basis(at, h.a, h.u));
      asm.add(cyl(0.011 * k, 0.011 * k, 0.024 * k), 'dunkel', frame(at.clone().addScaledVector(back, 0.012 * k), back));
      asm.add(box(0.012 * k, 0.014 * k, 0.012 * k), 'kunststoff', frame(at.clone().addScaledVector(back, 0.04 * k), back));
      const side = h.s.clone().multiplyScalar(sideSign);
      asm.add(hex(0.008 * k, 0.008 * k), 'messing', frame(at.clone().addScaledVector(side, 0.017 * k), side));
      asm.add(cyl(0.006 * k, 0.006 * k, 0.016 * k), 'messing', frame(at.clone().addScaledVector(side, 0.025 * k), side));
      const tagName = heads.length > 1 ? `schild_${i + 1}` : 'schild';
      addTag(asm, 'VTEC', at.clone().addScaledVector(h.u, 0.026 * k), h.u, h.a.clone().negate(), 0.04 * k, { bg: '#b91c1c', fg: '#ffffff', name: tagName });
    }
    if (option === 'valvelift_full') {
      // Stellmotor der Exzenterwelle oben auf der Einlassseite
      const at = h.toWorld(h.a1 - 0.06 * k, h.u1 + 0.004, sEdge - sideSign * 0.028 * k);
      const side = h.s.clone().multiplyScalar(sideSign);
      asm.add(box(0.05 * k, 0.026 * k, 0.04 * k), 'aluguss', basis(at.clone().addScaledVector(h.u, 0.013 * k), h.a, h.u));
      asm.add(cyl(0.019 * k, 0.019 * k, 0.07 * k, 24), 'dunkel', frame(at.clone().addScaledVector(h.u, 0.02 * k).addScaledVector(side, 0.012 * k), side));
      asm.add(box(0.016 * k, 0.012 * k, 0.014 * k), 'kunststoff', frame(at.clone().addScaledVector(h.u, 0.02 * k).addScaledVector(side, 0.088 * k), side));
    }
  });
  if (!asm.geos.size && !extraMeshes.length) return null;
  return { meshes: [...asm.meshes(), ...extraMeshes] };
}

export const HEAD_BUILDERS = {
  headValvetrain,
  vvlSystem
};

// Für die Planung: hat das Modell Teile, auf denen ein neuer Kopf sitzen kann?
export const canBuildHead = (model) => has(model, /^(valve_cover|head_cover|cylinder_head)(_\d+)?/);
