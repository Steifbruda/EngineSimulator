// Antriebsstrang hinter dem Motor: Getriebe je Bauart, Kardanwelle und Differential mit Übersetzungsschild,
// Drehmomentwandler statt Kupplung. Motorräder bekommen Ritzel, Kette und Schalthebel am Kurbelgehäuse,
// Sternmotoren ein Schild für die Propeller-Untersetzung.
import {
  THREE, UP, X, boxOf, centerOf, sizeOf, find, has, engineFrame, frame, lathe, cyl, hex, torus, box, sphere,
  Assembly, animatedPart, addTag, optName, optData
} from './bolt-on-core.js?v=20270102e';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

const GEARBOX = {
  manual_4: { len: 0.24, mat: 'aluguss', kind: 'manual', tag: '4-GANG' },
  manual_5: { len: 0.27, mat: 'aluguss', kind: 'manual', tag: '5-GANG' },
  manual_6: { len: 0.3, mat: 'aluguss', kind: 'manual', tag: '6-GANG' },
  manual_6_dog: { len: 0.27, mat: 'alu', kind: 'manual', tag: '6 DOGLEG' },
  seq_6: { len: 0.25, mat: 'alu', kind: 'seq', tag: 'SEQ 6' },
  seq_7_f1: { len: 0.23, mat: 'dunkel', kind: 'f1', tag: '7 PADDLE' },
  dct_7: { len: 0.32, mat: 'aluguss', kind: 'dct', tag: 'DCT 7' },
  auto_8: { len: 0.42, mat: 'aluguss', kind: 'auto', tag: '8-STUFEN' },
  truck_12: { len: 0.42, mat: 'dunkel', kind: 'truck', tag: '12-GANG' },
  cvt: { len: 0.3, mat: 'aluguss', kind: 'cvt', tag: 'CVT' },
  drag_2: { len: 0.22, mat: 'alu', kind: 'drag', tag: '2-GANG' },
  moto_5: { len: 0.18, mat: 'aluguss', kind: 'manual', tag: '5-GANG' },
  moto_6: { len: 0.2, mat: 'aluguss', kind: 'manual', tag: '6-GANG' }
};
const DIFF_COLOR = { fd_rally: 'rot', fd_short: 'blau', fd_stock: 'dunkel', fd_long: 'alu', fd_drag: 'stahl', fd_topspeed: 'chrom' };

const isCustom2T = (model) => Boolean((model.isCustomProcedural || model.info?.isCustomProcedural) && has(model, /^magneto_rotor$/));
const isBike = (model) => !has(model, /^pressure_plate$/) && !isCustom2T(model) && has(model, /^(crankcase_left|crankcase|clutch_basket|clutch_drum|primary_gear)(_\d+)?$/) && !has(model, /^nose_case$/);
const isRadial = (model) => has(model, /^nose_case$/);

function ratioText(fd) {
  const d = optData('finalDrive', fd);
  return d && d.ratio ? d.ratio.toFixed(2) : '';
}

// ---------- Pkw-Getriebe ----------

function carGearbox(model, opt) {
  const fr = engineFrame(model);
  const fwOnly = find(model, /^(flywheel|pressure_plate|clutch_disc|ring_gear)$/);
  const rear = find(model, /^(flywheel|pressure_plate|clutch_disc|ring_gear|torque_converter_[a-z]+)$/);
  const tcParts = find(model, /^torque_converter_[a-z]+$/);
  const rb = rear.length ? boxOf(rear) : null;
  const bellAnchor = tcParts.length && fwOnly.length ? boxOf(fwOnly) : rb;
  const x0 = (bellAnchor ? bellAnchor.max.x : fr.core.max.x) + 0.004;
  const R = rb ? Math.max(sizeOf(rb).y, sizeOf(rb).z) / 2 + 0.018 : 0.14 * fr.k;
  const kk = THREE.MathUtils.clamp(R / 0.15, 0.7, 1.3);
  const y = fr.crankY;
  const z = fr.crankZ;
  const g = GEARBOX[opt.transmission] || GEARBOX.manual_6;
  const meshes = [];
  const asm = new Assembly(model, 'gearbox', optName('transmission', opt.transmission, 'Getriebe'), 'drivetrain', 'Antrieb', V(0.18, 0, 0), false, { housing: true });
  const tcLen = tcParts.length && rb && bellAnchor ? Math.max(0, rb.max.x - bellAnchor.max.x) : 0;
  const Lb = Math.max((g.kind === 'auto' || g.kind === 'dct' ? 0.14 : 0.11) * kk, tcLen + 0.03);
  const Rc = R * (g.kind === 'truck' ? 0.72 : g.kind === 'f1' ? 0.55 : 0.62);
  const len = g.len * kk;
  const Rt = Rc * 0.42;
  const at = (dx, dy = 0, dz = 0) => V(x0 + dx, y + dy, z + dz);

  // Kupplungsglocke (vorne offen, Kupplung bleibt sichtbar)
  asm.add(lathe([[R, 0], [R, 0.018], [R * 0.93, Lb * 0.45], [Rc * 1.12, Lb * 0.92], [Rc, Lb]], 48), g.mat, frame(at(0), X));
  asm.add(torus(R * 1.01, 0.005, 48), g.mat, frame(at(0.004), X));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    asm.add(hex(0.006, 0.008), 'stahl', frame(at(0.002, Math.cos(a) * R * 1.02, Math.sin(a) * R * 1.02), X.clone().negate()));
  }
  // Getriebegehäuse mit Verstärkungsrippen und Abtriebsflansch
  const xb = Lb;
  const prof = [[Rc, 0], [Rc, len * 0.66], [Rc * 0.82, len * 0.82], [Rt, len * 0.9], [Rt, len]];
  const caseGeo = lathe(prof, 40);
  if (g.kind === 'cvt') caseGeo.scale(1.35, 1, 1);
  asm.add(caseGeo, g.mat, frame(at(xb), X, V(0, 1, 0)));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rib = box(len * 0.62, 0.008, 0.012);
    asm.add(rib, g.mat, frame(at(xb + len * 0.33, Math.cos(a) * Rc * (g.kind === 'cvt' ? 1.33 : 1), Math.sin(a) * Rc), V(0, Math.cos(a), Math.sin(a)), X));
  }
  const xe = xb + len;
  meshes.push(...animatedPart(model, {
    partId: 'driveshaft_rot',
    label: 'Getriebe-Abtriebsflansch & Kardanwelle',
    workshopGroup: 'drivetrain',
    dims: 'Antrieb',
    explode: V(0.22, 0, 0),
    pos: at(xe),
    k: { t: 'drive', r: 1 }
  }, (sAsm) => {
    sAsm.add(cyl(Rt * 1.25, Rt * 1.25, 0.012, 32), 'stahl', frame(V(0, 0, 0), X));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      sAsm.add(hex(0.005, 0.008), 'stahl', frame(V(0.012, Math.cos(a) * Rt * 0.9, Math.sin(a) * Rt * 0.9), X));
    }
    if (opt.showDiff) {
      const shaft = 0.1 * kk;
      sAsm.rod(V(0.012, 0, 0), V(shaft, 0, 0), 0.02 * kk, 'dunkel');
      for (const t of [0.012, shaft]) sAsm.add(sphere(0.026 * kk), 'stahl', new THREE.Matrix4().makeTranslation(t, 0, 0));
    }
  }));

  // Bauartmerkmale
  const top = z + Rc;
  if (g.kind === 'manual') {
    const sx = xb + len * 0.42;
    asm.add(cyl(0.03 * kk, 0.026 * kk, 0.05 * kk, 24), g.mat, frame(at(sx, 0, Rc - 0.005), UP));
    asm.add(lathe([[0.026 * kk, 0], [0.018 * kk, 0.025 * kk], [0.008 * kk, 0.045 * kk]], 20), 'gummi', frame(at(sx, 0, Rc + 0.045 * kk), UP));
    asm.rod(at(sx, 0, Rc + 0.06 * kk), at(sx + 0.01, 0, Rc + 0.13 * kk), 0.006, 'stahl');
    asm.add(sphere(0.016 * kk), 'dunkel', new THREE.Matrix4().makeTranslation(x0 + sx + 0.01, y, z + Rc + 0.14 * kk));
  } else if (g.kind === 'seq' || g.kind === 'f1') {
    const sx = xb + len * 0.5;
    asm.add(cyl(0.032 * kk, 0.032 * kk, 0.03 * kk, 24), g.kind === 'f1' ? 'rot' : 'blau', frame(at(sx, Rc - 0.004, 0), V(0, 1, 0)));
    if (g.kind === 'f1') {
      asm.add(cyl(0.017 * kk, 0.017 * kk, len * 0.5, 20), 'alu', frame(at(sx - len * 0.25, Rc + 0.045 * kk, 0.02 * kk), X));
      asm.rod(at(sx - len * 0.25, Rc + 0.045 * kk, 0.02 * kk), at(sx - len * 0.25 - 0.05 * kk, Rc + 0.01, Rc * 0.6), 0.004, 'geflecht');
    } else {
      asm.add(box(0.012, 0.06 * kk, 0.012), 'alu', frame(at(sx, Rc + 0.03 * kk, 0.03 * kk), UP));
      asm.rod(at(sx, Rc + 0.03 * kk, 0.06 * kk), at(sx - 0.2 * kk, Rc + 0.03 * kk, 0.08 * kk), 0.004, 'stahl');
    }
  } else if (g.kind === 'dct') {
    asm.add(box(len * 0.55, 0.05 * kk, Rc * 1.2), 'dunkel', frame(at(xb + len * 0.35, Rc + 0.02 * kk, -0.01), V(0, 1, 0), X));
    asm.add(box(0.03 * kk, 0.02 * kk, 0.02 * kk), 'kunststoff', frame(at(xb + len * 0.35, Rc + 0.055 * kk, Rc * 0.4), V(0, 1, 0)));
  } else if (g.kind === 'auto' || g.kind === 'truck') {
    asm.add(box(len * 0.6, 0.03 * kk, Rc * 1.3), 'aluguss', frame(at(xb + len * 0.38, 0, -Rc - 0.012 * kk), UP, X));
    for (const s of [-1, 1]) asm.tube([at(xb + len * 0.2, s * Rc * 0.7, -Rc * 0.5), at(xb + len * 0.1, s * Rc * 1.2, -Rc * 0.2), at(-0.02, s * R * 1.15, -R * 0.3)], 0.005, 'geflecht');
    if (g.kind === 'truck') {
      const splitStart = xe - len * 0.28;
      const splitLen = Math.min(len * 0.26, xe - 0.008 - splitStart);
      asm.add(lathe([[Rc * 0.9, 0], [Rc * 0.9, splitLen * 0.78], [Rt, splitLen]], 32), g.mat, frame(at(splitStart), X));
      asm.add(box(0.05 * kk, 0.04 * kk, 0.05 * kk), 'dunkel', frame(at(xb + len * 0.7, Rc + 0.01, 0), V(0, 1, 0)));
    }
  } else if (g.kind === 'drag') {
    asm.add(cyl(0.016 * kk, 0.016 * kk, 0.06 * kk), 'rot', frame(at(xb + len * 0.4, Rc - 0.003, Rc * 0.3), V(0, 1, 0)));
    asm.add(box(0.03 * kk, 0.02 * kk, 0.02 * kk), 'kunststoff', frame(at(xb + len * 0.4, Rc + 0.06 * kk, Rc * 0.3), V(0, 1, 0)));
  } else if (g.kind === 'cvt') {
    for (const s of [-1, 1]) asm.tube([at(xb + len * 0.3, s * Rc * 1.3, -Rc * 0.4), at(xb, s * R * 1.1, -R * 0.4), at(-0.02, s * R * 1.12, -R * 0.35)], 0.005, 'geflecht');
  }
  addTag(asm, g.tag, at(xb + len * 0.35, -(Rc * (g.kind === 'cvt' ? 1.35 : 1) + 0.002), Rc * 0.35), V(0, -1, 0), UP, 0.07 * kk, { bg: '#e5e7eb', fg: '#0f172a' });
  meshes.push(...asm.meshes());

  if (opt.showDiff) {
    const d = new Assembly(model, 'differential', optName('finalDrive', opt.finalDrive, 'Achsübersetzung'), 'drivetrain', 'Antrieb', V(0.26, 0, 0));
    const shaft = 0.1 * kk;
    const Rd = 0.085 * kk;
    const dc = at(xe + shaft + Rd);
    d.add(new THREE.SphereGeometry(1, 28, 16).scale(Rd, Rd * 1.05, Rd * 0.95), 'aluguss', new THREE.Matrix4().makeTranslation(dc.x, dc.y, dc.z));
    d.add(cyl(Rd * 0.86, Rd * 0.8, 0.018, 36), DIFF_COLOR[opt.finalDrive] || 'dunkel', frame(dc.clone().add(V(Rd * 0.72, 0, 0)), X));
    if (opt.finalDrive === 'fd_drag') for (let i = 0; i < 5; i++) d.add(box(0.006, Rd * 1.3, 0.006), 'stahl', frame(dc.clone().add(V(Rd * 0.72 + 0.02, 0, (i - 2) * Rd * 0.3)), V(0, 1, 0), X));
    for (const s of [-1, 1]) {
      d.rod(dc.clone().add(V(0, s * Rd * 0.8, 0)), dc.clone().add(V(0, s * (Rd + 0.16 * kk), 0)), 0.028 * kk, 'dunkel');
      d.add(cyl(0.045 * kk, 0.045 * kk, 0.01, 28), 'stahl', frame(dc.clone().add(V(0, s * (Rd + 0.16 * kk), 0)), V(0, s, 0)));
    }
    addTag(d, ratioText(opt.finalDrive), dc.clone().add(V(Rd * 0.72 + 0.0185, 0, 0)), X, UP, Rd * 1.1, { bg: '#f8fafc', fg: '#0f172a' });
    meshes.push(...d.meshes());
  }
  return { meshes };
}

// ---------- Motorrad: Ritzel, Kette, Schalthebel ----------

function bikeDrive(model, opt) {
  const fr = engineFrame(model);
  const cases = find(model, /^(crankcase_left|crankcase_right|crankcase|engine_block)(_\d+)?$/);
  const cb = cases.length ? boxOf(cases) : fr.core;
  const cc = centerOf(cb);
  const cs = sizeOf(cb);
  const covers = find(model, /^(crankcase_left|crankcase_right|crankcase|engine_block|clutch_cover|alternator_cover|stator_cover)(_\d+)?$/);
  const hull = covers.length ? boxOf(covers) : cb;
  // Fahrtrichtung: Auspuff/Vergaser zeigen nach hinten
  const back = find(model, /^(silencer|carb_body|air_filter|expansion_chamber)(_\d+)?$/);
  const rearSign = back.length ? Math.sign(centerOf(boxOf(back)).y - cc.y) || -1 : -1;
  // Ritzel- & Schalthebelseite erkennen (z. B. Simson: Ritzel +X, Kupplungsdeckel & Schalthebel -X)
  const existingSprocket = find(model, /^drive_sprocket(_\d+)?$/);
  const existingShift = find(model, /^shift_lever(_\d+)?$/);
  const clutchCover = find(model, /^clutch_cover(_\d+)?$/);
  let spSign = -1;
  if (existingSprocket.length) spSign = centerOf(boxOf(existingSprocket)).x >= cc.x ? 1 : -1;
  else if (clutchCover.length && centerOf(boxOf(clutchCover)).x < cc.x) spSign = 1;
  const shSign = existingShift.length ? (centerOf(boxOf(existingShift)).x >= cc.x ? 1 : -1) : spSign;
  const spX = spSign > 0 ? hull.max.x + 0.004 : hull.min.x - 0.004;
  const shX = shSign > 0 ? hull.max.x + 0.004 : hull.min.x - 0.004;
  const spOut = X.clone().multiplyScalar(spSign);
  const shOut = X.clone().multiplyScalar(shSign);
  const k = Math.max(0.6, fr.k);
  const asm = new Assembly(model, 'gearbox', optName('transmission', opt.transmission, 'Motorradgetriebe'), 'drivetrain', 'Antrieb', V(spSign * 0.08, 0, 0));
  // Ritzel hinten unten am Gehäuse bzw. auf der vorhandenen Abtriebswelle, außerhalb der Seitendeckel
  const esC = existingSprocket.length ? centerOf(boxOf(existingSprocket)) : null;
  const sp = esC
    ? V(spX, esC.y, esC.z)
    : V(spX, cc.y + rearSign * (cs.y / 2 + 0.02), cb.min.z + 0.03);
  const ratio = (optData('finalDrive', opt.finalDrive) || { ratio: 3.73 }).ratio;
  const teeth = Math.round(THREE.MathUtils.clamp((15 * 3.73) / ratio, 11, 19));
  const R = 0.022 * k * (teeth / 15);
  const spBaseX = spSign > 0 ? cb.max.x : cb.min.x;
  if (Math.abs(spX - spBaseX) > 0.008) asm.rod(V(spBaseX, sp.y, sp.z), sp, 0.007, 'stahl', 16);
  const spMeshes = animatedPart(model, {
    partId: 'drive_sprocket_rot',
    label: 'Antriebsritzel (animiert)',
    workshopGroup: 'drivetrain',
    dims: 'Antrieb',
    explode: V(spSign * 0.08, 0, 0),
    pos: sp.clone(),
    k: { t: 'drive', r: 0.45 }
  }, (rAsm) => {
    rAsm.add(cyl(R, R, 0.008, 32), 'stahl', frame(V(0, 0, 0), spOut));
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      rAsm.add(box(0.004, 0.008, 0.005), 'stahl', frame(V(spSign * 0.004, Math.cos(a) * R, Math.sin(a) * R), spOut, V(0, Math.cos(a), Math.sin(a))));
    }
    rAsm.add(hex(0.008, 0.006), 'stahl', frame(V(spSign * 0.008, 0, 0), spOut));
  });
  // Kette zum Hinterrad (angedeutet)
  for (const s of [-1, 1]) {
    asm.rod(sp.clone().add(V(spSign * 0.004, 0, s * R)), sp.clone().add(V(spSign * 0.004, rearSign * 0.16 * k, s * R * 1.25)), 0.0035, 'dunkel', 8);
  }
  // Schalthebel unten am Gehäuse (bei vorhandenem Schalthebel dessen Position verwenden)
  const eshC = existingShift.length ? centerOf(boxOf(existingShift)) : null;
  const pivot = eshC
    ? V(shX + shSign * 0.006, eshC.y, eshC.z)
    : V(shX + shSign * 0.006, cc.y - rearSign * (cs.y / 2 - 0.012), cb.min.z + 0.015);
  const shBaseX = shSign > 0 ? cb.max.x : cb.min.x;
  if (Math.abs(pivot.x - shBaseX) > 0.01) asm.rod(V(shBaseX, pivot.y, pivot.z), pivot, 0.0055, 'stahl', 14);
  asm.add(cyl(0.006, 0.006, 0.012), 'stahl', frame(pivot, shOut));
  asm.add(box(0.008, 0.07 * k, 0.012), 'alu', frame(pivot.clone().add(V(shSign * 0.012, -rearSign * 0.03 * k, -0.012)), V(0, -rearSign, -0.4).normalize(), shOut));
  asm.add(cyl(0.006, 0.006, 0.03), 'gummi', frame(pivot.clone().add(V(shSign * 0.012, -rearSign * 0.065 * k, -0.026)), shOut));
  const tagN = V(0, rearSign, 0);
  addTag(asm, `${(GEARBOX[opt.transmission] || {}).tag || (opt.transmission === 'moto_5' ? '5-GANG' : '6-GANG')} Z${teeth}`, V(cc.x, cc.y + rearSign * (cs.y / 2 + 0.001), cb.min.z + 0.03), tagN, UP, Math.min(0.06 * k, cs.x * 0.8));
  return { meshes: [...asm.meshes(), ...spMeshes], hide: /^(drive_sprocket|shift_lever)(_\d+)?$/ };
}

// ---------- Sternmotor: Propeller-Untersetzung ----------

function radialReduction(model, opt) {
  const nose = find(model, /^nose_case$/);
  if (!nose.length) return null;
  const b = boxOf(nose);
  const c = centerOf(b);
  const R = Math.max(sizeOf(b).y, sizeOf(b).z) / 2;
  const asm = new Assembly(model, 'reduction_gear', optName('finalDrive', opt.finalDrive, 'Propeller-Untersetzung'), 'drivetrain', 'Antrieb', V(-0.1, 0, 0));
  asm.add(torus(R * 1.0, 0.006, 48), DIFF_COLOR[opt.finalDrive] || 'dunkel', frame(V(b.min.x + 0.015, c.y, c.z), X));
  asm.add(torus(R * 0.98, 0.004, 48), DIFF_COLOR[opt.finalDrive] || 'dunkel', frame(V(b.max.x - 0.015, c.y, c.z), X));
  addTag(asm, `i = ${ratioText(opt.finalDrive)}`, V(c.x, c.y, b.max.z + 0.001), UP, X.clone().negate(), R * 0.9);
  return { meshes: asm.meshes() };
}

function drivetrain(model, opt) {
  if (isRadial(model)) return radialReduction(model, opt);
  if (isBike(model)) return bikeDrive(model, opt);
  return carGearbox(model, opt);
}

// ---------- Drehmomentwandler ----------

function torqueConverter(model) {
  const fr = engineFrame(model);
  const fly = find(model, /^(flywheel|magneto_rotor)$/);
  const clutchParts = find(model, /^(pressure_plate|clutch_disc|clutch_basket|clutch_drum|clutch_shoes|clutch_plate(_\d+)?)$/);
  const nose = find(model, /^nose_case$/);
  const hub = find(model, /^propeller_hub$/);
  let c;
  let R;
  let x0;
  let dirSign = 1;
  let T = null;
  let snout = 0.04;
  let boltOff = -0.008;
  if (has(model, /^pressure_plate$/) || (!clutchParts.length && fly.length)) {
    const fb = boxOf(fly.length ? fly : clutchParts);
    c = centerOf(fb);
    R = Math.max(sizeOf(fb).y, sizeOf(fb).z) / 2 * 0.9;
    x0 = fb.max.x + 0.004;
  } else if (clutchParts.length) {
    const cb = boxOf(clutchParts);
    c = centerOf(cb);
    R = Math.max(sizeOf(cb).y, sizeOf(cb).z) / 2;
    if (c.x < centerOf(fr.core).x) {
      dirSign = -1;
      x0 = cb.max.x;
    } else {
      x0 = cb.min.x;
    }
    const maxT = Math.min(0.036, sizeOf(cb).x + 0.008);
    T = Math.min(Math.max(0.018, R * 0.62), maxT);
    snout = Math.min(0.01, T * 0.35);
    boltOff = 0.001;
  } else if (nose.length || hub.length) {
    const nb = nose.length ? boxOf(nose) : null;
    const hb = hub.length ? boxOf(hub) : null;
    c = centerOf(nb || hb);
    R = hb ? Math.max(sizeOf(hb).y, sizeOf(hb).z) * 0.62 : Math.max(sizeOf(nb).y, sizeOf(nb).z) * 0.45;
    if (nb && hb) {
      // Kompakt vor dem Nasengehäuse sitzen lassen, ohne die Propellernabe zu schneiden
      const gap = Math.abs(nb.min.x - hb.max.x);
      T = Math.max(0.012, gap * 0.85);
      x0 = hb.max.x + 0.001;
      dirSign = 1;
      snout = 0;
      boltOff = 0.002;
    } else {
      x0 = nb ? nb.min.x - 0.004 : hb.max.x;
      dirSign = -1;
      snout = 0;
      boltOff = 0.002;
    }
  } else {
    c = V(fr.core.max.x, fr.crankY, fr.crankZ);
    R = 0.12 * fr.k;
    x0 = fr.core.max.x + 0.004;
  }
  const dir = dirSign > 0 ? X : X.clone().negate();
  if (T === null) T = Math.max(0.04, R * 0.62);
  const at = V(x0, c.y, c.z);
  const tcMeshes = animatedPart(model, {
    partId: 'torque_converter',
    label: optName('clutch', 'cl_converter', 'Drehmomentwandler'),
    workshopGroup: 'drivetrain',
    dims: 'Antrieb',
    explode: V(dirSign * 0.12, 0, 0),
    pos: at,
    k: { t: 'rot', r: 1 },
    exactId: false
  }, (tAsm) => {
    tAsm.add(lathe([[R * 0.18, 0], [R * 0.86, 0], [R, T * 0.18], [R, T * 0.55], [R * 0.84, T * 0.92], [R * 0.3, T], [R * 0.18, T]], 48), 'stahl', frame(V(0, 0, 0), dir));
    tAsm.add(torus(R * 0.995, 0.003, 48), 'stahl', frame(dir.clone().multiplyScalar(T * 0.36), dir));
    const boltH = boltOff < 0 ? 0.01 : Math.min(0.006, T * 0.4);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      tAsm.add(hex(0.007, boltH), 'stahl', frame(dir.clone().multiplyScalar(boltOff).add(V(0, Math.cos(a) * R * 0.7, Math.sin(a) * R * 0.7)), dir));
    }
    if (snout > 0.001) tAsm.add(cyl(R * 0.17, R * 0.17, snout, 24), 'stahl', frame(dir.clone().multiplyScalar(T), dir));
  });
  const tagAsm = new Assembly(model, 'torque_converter_tag', optName('clutch', 'cl_converter', 'Drehmomentwandler'), 'drivetrain', 'Antrieb', V(dirSign * 0.12, 0, 0));
  const tagW = Math.min(0.07, R * 0.8, T * 2.2);
  addTag(tagAsm, 'HIGH-STALL', at.clone().addScaledVector(dir, T * 0.5).add(V(0, 0, R + 0.001)), UP, dir, tagW);
  return { meshes: [...tcMeshes, ...tagAsm.meshes()], hide: /^(pressure_plate|clutch_disc|clutch_basket|clutch_drum|clutch_shoes|clutch_plate(_\d+)?)$/ };
}

// Kupplungspaket für Motoren ohne eigene Kupplung im Modell (Sternmotor: Rutschkupplung in der Propellernabe)
function clutchPack(model, option) {
  const fr = engineFrame(model);
  const nose = find(model, /^nose_case$/);
  const hub = find(model, /^propeller_hub$/);
  const onNose = nose.length && hub.length;
  let at;
  let R;
  if (onNose) {
    const nb = boxOf(nose);
    const hb = boxOf(hub);
    at = V((nb.min.x + hb.max.x) / 2 - 0.012, centerOf(nb).y, centerOf(nb).z);
    R = Math.max(sizeOf(hb).y, sizeOf(hb).z) * 0.62;
  } else {
    at = V(Math.max(fr.core.max.x + 0.01, fr.rear + 0.004), fr.crankY, fr.crankZ);
    R = 0.11 * fr.k;
  }
  const colors = { cl_stock: ['dunkel', 'kupfer'], cl_sport: ['orange', 'kupfer'], cl_twin: ['dunkel', 'gelb'], cl_triple: ['stahl', 'carbon'] }[option] || ['dunkel', 'kupfer'];
  const plates = option === 'cl_triple' ? 3 : option === 'cl_twin' ? 2 : 1;
  const meshes = animatedPart(model, {
    partId: 'clutch_pack',
    label: optName('clutch', option, 'Kupplung'),
    workshopGroup: 'drivetrain',
    dims: 'Antrieb',
    explode: V(onNose ? -0.08 : 0.1, 0, 0),
    pos: at,
    k: { t: 'rot', r: 1 },
    exactId: false
  }, (cAsm) => {
    for (let i = 0; i < plates; i++) cAsm.add(cyl(R * 0.82, R * 0.82, 0.004, 40), colors[1], frame(V(i * 0.008, 0, 0), X));
    cAsm.add(cyl(R, R, 0.01, 40), colors[0], frame(V(plates * 0.008, 0, 0), X));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      cAsm.add(hex(0.005, 0.006), 'stahl', frame(V(plates * 0.008 + 0.01, Math.cos(a) * R * 0.85, Math.sin(a) * R * 0.85), X));
    }
  });
  return { meshes };
}

export const DRIVE_BUILDERS = {
  drivetrain,
  torqueConverter,
  clutchPack
};
