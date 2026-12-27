// Hochdetailliertes prozedurales 3D-Motormodell für Simson M541 (S51 / Schwalbe) und BB130 / MTX
// Exakt im Koordinatensystem & Detailniveau der GLB-Detailmodelle:
//   - root.rotation.x = -Math.PI/2 => lokal Z = oben, X = Kurbelwelle, -Y = Ansaugung/Vergaser, +Y = Auspuff
//   - Saubere Gehäusedeckel ohne Durchdringung (Polrad & Kupplungskorb vollständig umschlossen)
//   - Nahtloser Krümmer-/Reso-Übergang mit Schweißnahtring, Simson-Dämpfungsgummis zwischen Kühlrippen,
//     Fächer-Zylinderkopf, Zündkabel, rundem BVF/PWK-Vergaser & vollständiger Innen-Animation.
import * as THREE from '../vendor/three/three.module.min.js';
import { mergeGeometries } from '../vendor/three/BufferGeometryUtils.js';

function normGeo(g) {
  const out = g.index ? g.toNonIndexed() : g.clone();
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  if (out.getAttribute('uv')) out.deleteAttribute('uv');
  return out;
}

function merge(list) {
  const clean = list.map(normGeo);
  const merged = mergeGeometries(clean, false);
  for (const g of clean) g.dispose();
  return merged;
}

function makeMats() {
  const m = (name, color, metalness, roughness) => {
    const mat = new THREE.MeshStandardMaterial({ color, metalness, roughness });
    mat.name = name;
    return mat;
  };
  return {
    stahl: m('stahl', 0x9aa3ae, 0.88, 0.3),
    stahl_dunkel: m('stahl_dunkel', 0x2c313a, 0.82, 0.44),
    messing: m('messing', 0xcfa042, 0.88, 0.3),
    kolben: m('kolben', 0xc9c5bc, 0.84, 0.3),
    alu_guss: m('alu_guss', 0x9fa6b0, 0.72, 0.48),
    alu_kopf: m('alu_kopf', 0xb2b9c3, 0.76, 0.36),
    alu_glatt: m('alu_glatt', 0xc6cdd6, 0.82, 0.26),
    alu_schwarz: m('alu_schwarz', 0x262a32, 0.62, 0.46),
    chrom: m('chrom', 0xd8dfe8, 0.9, 0.16),
    abgas: m('abgas', 0xb6bec8, 0.84, 0.26),
    schweiss: m('schweiss', 0x7c6a56, 0.78, 0.42),
    dichtung: m('dichtung', 0x6b4220, 0.35, 0.65),
    kupfer: m('kupfer', 0xa8602e, 0.9, 0.34),
    gummi: m('gummi', 0x16181c, 0.04, 0.82),
    kunststoff: m('kunststoff', 0x1d2026, 0.08, 0.46),
    rot_polrad: m('rot_polrad', 0xb91c1c, 0.52, 0.34),
    keramik: m('keramik', 0xeceef2, 0.04, 0.28),
    filter: m('filter', 0x991b1b, 0.06, 0.86),
    zink: m('zinkguss.001', 0x8d939a, 0.84, 0.38)
  };
}

function addPart(root, geo, material, {
  partId,
  label,
  group = 'Block',
  workshopGroup = 'internals',
  housing = false,
  pos = [0, 0, 0],
  rot = [0, 0, 0],
  explode = [0, 0, 0],
  k = null
}) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(...pos);
  if (rot[0] || rot[1] || rot[2]) mesh.rotation.set(...rot);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { partId, label: label || partId, group, workshopGroup, explode };
  if (housing) mesh.userData.housing = 1;
  if (k) mesh.userData.k = k;
  root.add(mesh);
  return mesh;
}

function makeGearGeo(pitchR, thickness, teeth = 20, boreR = 0.006) {
  const shape = new THREE.Shape();
  const outerR = pitchR + 0.0021;
  const rootR = Math.max(boreR + 0.002, pitchR - 0.0019);
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.32;
    const a3 = a0 + step * 0.62;
    const a4 = a0 + step * 0.72;
    const pts = [
      [Math.cos(a0) * rootR, Math.sin(a0) * rootR],
      [Math.cos(a1) * rootR, Math.sin(a1) * rootR],
      [Math.cos(a2) * outerR, Math.sin(a2) * outerR],
      [Math.cos(a3) * outerR, Math.sin(a3) * outerR],
      [Math.cos(a4) * rootR, Math.sin(a4) * rootR]
    ];
    if (i === 0) shape.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts) shape.lineTo(p[0], p[1]);
  }
  shape.closePath();
  if (boreR > 0.001) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, boreR, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0005, bevelSegments: 1 });
  g.translate(0, 0, -thickness / 2);
  g.rotateY(Math.PI / 2);
  return g;
}

function makeBearingBallsGeo(orbitR, ballR, count = 10) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const s = new THREE.SphereGeometry(ballR, 10, 8);
    s.translate(0, Math.cos(a) * orbitR, Math.sin(a) * orbitR);
    parts.push(s);
  }
  return merge(parts);
}

function makeRoundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw, hh);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

// Authentische Simson M541 Kurbel- & Getriebegehäuse-Kontur (YZ-Ebene: +Y vorne, -Y hinten)
function makeSimsonCaseShape() {
  const s = new THREE.Shape();
  s.moveTo(0.055, -0.022);
  s.quadraticCurveTo(0.06, 0.026, 0.044, 0.052);
  s.lineTo(0.032, 0.058);
  s.lineTo(-0.034, 0.058);
  s.quadraticCurveTo(-0.056, 0.052, -0.088, 0.045);
  s.quadraticCurveTo(-0.148, 0.04, -0.158, 0.004);
  s.quadraticCurveTo(-0.16, -0.042, -0.118, -0.053);
  s.lineTo(-0.036, -0.055);
  s.quadraticCurveTo(0.034, -0.056, 0.055, -0.022);
  return s;
}

// Simson Kupplungsdeckel (+X)
function makeClutchCoverShape() {
  const s = new THREE.Shape();
  s.moveTo(0.047, -0.016);
  s.quadraticCurveTo(0.051, 0.03, 0.021, 0.043);
  s.lineTo(-0.042, 0.04);
  s.quadraticCurveTo(-0.132, 0.036, -0.142, -0.004);
  s.quadraticCurveTo(-0.14, -0.046, -0.098, -0.049);
  s.lineTo(0.018, -0.047);
  s.quadraticCurveTo(0.043, -0.042, 0.047, -0.016);
  return s;
}

// Simson Limadeckel (-X) – umschließt Polrad & Kettenritzel komplett
function makeLimaCoverShape() {
  const s = new THREE.Shape();
  s.moveTo(0.053, -0.014);
  s.quadraticCurveTo(0.055, 0.04, 0.012, 0.049);
  s.lineTo(-0.045, 0.041);
  s.quadraticCurveTo(-0.13, 0.034, -0.144, -0.006);
  s.quadraticCurveTo(-0.138, -0.048, -0.092, -0.05);
  s.lineTo(0.022, -0.047);
  s.quadraticCurveTo(0.049, -0.041, 0.053, -0.014);
  return s;
}

function extrudeYZ(shape, depth, xCenter, bevel = 0.003) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3
  });
  g.translate(0, 0, -depth / 2);
  const m = new THREE.Matrix4().set(
    0, 0, 1, xCenter,
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 0, 1
  );
  g.applyMatrix4(m);
  g.computeVertexNormals();
  return g;
}

export function buildSimsonEngineModel(id) {
  const isBB130 = id === 'simson-bb130';
  const isSchwalbe = id === 'simson-schwalbe-kr51';

  const boreMm = isBB130 ? 55.0 : 38.0;
  const strokeMm = isBB130 ? 54.5 : 44.0;
  const rodMm = isBB130 ? 105.0 : 85.0;
  const rMm = strokeMm * 0.5;

  const boreR = (boreMm * 0.001) * 0.5;
  const rM = rMm * 0.001;
  const rodM = rodMm * 0.001;
  const tdcZ = rM + rodM;

  const M = makeMats();
  const scene = new THREE.Group();
  const root = new THREE.Group();
  root.name = id;
  root.rotation.x = -Math.PI / 2;
  root.userData = {
    engine: id,
    label: isBB130 ? '130cc Simson BB130 / MTX' : isSchwalbe ? '50cc Simson Schwalbe KR51/2' : '50cc Simson S51 (M541)',
    meta: {
      cycle: 360,
      cyl: [{ T: 0, b: 0, y0: 0, r: rMm, L: rodMm, fire: 0 }]
    }
  };
  scene.add(root);

  // =========================================================================
  // 1. KURBELWELLE, VOLLWANGEN, HUBZAPFEN & KUGELLAGER (alle animiert!)
  // =========================================================================
  const webR = isBB130 ? 0.043 : 0.038;
  const webT = 0.011;
  const webOffX = 0.013;

  const makeCrankWeb = () => {
    const disc = new THREE.CylinderGeometry(webR, webR, webT, 32).rotateZ(Math.PI / 2);
    const boss = new THREE.CylinderGeometry(0.012, 0.012, webT + 0.002, 16).rotateZ(Math.PI / 2);
    const cw = new THREE.CylinderGeometry(webR * 0.85, webR * 0.85, webT + 0.0014, 20, 1, false, Math.PI * 0.65, Math.PI * 0.7).rotateZ(Math.PI / 2);
    return merge([disc, boss, cw]);
  };
  addPart(root, makeCrankWeb(), M.stahl, {
    partId: 'crank_web_1_1',
    label: 'Kurbelwange links',
    group: 'Kurbeltrieb',
    pos: [-webOffX, 0, 0],
    explode: [-0.02, 0, -0.025],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, makeCrankWeb(), M.stahl, {
    partId: 'crank_web_1_2',
    label: 'Kurbelwange rechts',
    group: 'Kurbeltrieb',
    pos: [webOffX, 0, 0],
    explode: [0.02, 0, -0.025],
    k: { t: 'rot', r: 1 }
  });

  const crankPinGeo = new THREE.CylinderGeometry(0.0085, 0.0085, webOffX * 2 + webT * 0.8, 20).rotateZ(Math.PI / 2);
  crankPinGeo.translate(0, 0, rM);
  addPart(root, crankPinGeo, M.stahl_dunkel, {
    partId: 'crank_pin_1',
    label: 'Hubzapfen',
    group: 'Kurbeltrieb',
    explode: [0, 0, 0.032],
    k: { t: 'rot', r: 1 }
  });

  // Wellenzapfen links (-X Kupplungsseite) und rechts (+X Zündseite)
  const jL = new THREE.CylinderGeometry(0.0085, 0.0085, 0.052, 18).rotateZ(Math.PI / 2);
  jL.translate(-0.038, 0, 0);
  addPart(root, jL, M.stahl, {
    partId: 'crank_journal_1',
    label: 'Kurbelwellenzapfen Kupplungsseite (links)',
    group: 'Kurbeltrieb',
    explode: [-0.03, 0, -0.035],
    k: { t: 'rot', r: 1 }
  });
  const jR = new THREE.CylinderGeometry(0.007, 0.0085, 0.056, 18).rotateZ(Math.PI / 2);
  jR.translate(0.04, 0, 0);
  addPart(root, jR, M.stahl, {
    partId: 'crank_journal_2',
    label: 'Kurbelwellenzapfen Zündseite (rechts)',
    group: 'Kurbeltrieb',
    explode: [0.03, 0, -0.035],
    k: { t: 'rot', r: 1 }
  });

  for (const [idx, bx] of [[1, -0.027], [2, 0.027]]) {
    const outerRing = new THREE.TorusGeometry(0.0205, 0.0036, 10, 24).rotateY(Math.PI / 2);
    const innerRing = new THREE.TorusGeometry(0.0112, 0.0026, 10, 24).rotateY(Math.PI / 2);
    const balls = makeBearingBallsGeo(0.0158, 0.003, 9);
    const ex = [bx < 0 ? -0.04 : 0.04, 0, -0.05];
    addPart(root, outerRing, M.stahl_dunkel, { partId: `main_bearing_outer_${idx}`, label: `Kurbelwellenlager Außenring ${idx}`, group: 'Block', pos: [bx, 0, 0], explode: ex });
    addPart(root, innerRing, M.stahl, { partId: `main_bearing_inner_${idx}`, label: `Kurbelwellenlager Innenring ${idx}`, group: 'Block', pos: [bx, 0, 0], explode: ex, k: { t: 'rot', r: 1 } });
    addPart(root, balls, M.chrom, { partId: `main_bearing_balls_${idx}`, label: `Kurbelwellenlager Kugeln ${idx}`, group: 'Block', pos: [bx, 0, 0], explode: ex, k: { t: 'rot', r: 0.42 } });
  }

  // =========================================================================
  // 2. I-PROFIL-PLEUEL + NADELKÄFIGE (Pivot exakt am Kolbenbolzen z = tdcZ!)
  // =========================================================================
  const makeConrodGeo = () => {
    const smallEnd = new THREE.CylinderGeometry(0.0095, 0.0095, 0.011, 20).rotateZ(Math.PI / 2);
    const bigEnd = new THREE.CylinderGeometry(0.0145, 0.0145, 0.012, 24).rotateZ(Math.PI / 2);
    bigEnd.translate(0, 0, -rodM);
    const web = new THREE.BoxGeometry(0.004, 0.0095, rodM - 0.016);
    web.translate(0, 0, -rodM * 0.5);
    const ribF = new THREE.BoxGeometry(0.0085, 0.0026, rodM - 0.018);
    ribF.translate(0, 0.0052, -rodM * 0.5);
    const ribB = new THREE.BoxGeometry(0.0085, 0.0026, rodM - 0.018);
    ribB.translate(0, -0.0052, -rodM * 0.5);
    return merge([smallEnd, bigEnd, web, ribF, ribB]);
  };
  addPart(root, makeConrodGeo(), M.stahl, {
    partId: 'conrod_1',
    label: 'Geschmiedetes Pleuel (I-Schaft)',
    group: 'Kurbeltrieb',
    pos: [0, 0, tdcZ],
    explode: [0, 0, 0.028],
    k: { t: 'rod', c: 0 }
  });
  const bigBrg = new THREE.TorusGeometry(0.0102, 0.0022, 8, 18).rotateY(Math.PI / 2);
  bigBrg.translate(0, 0, -rodM);
  addPart(root, bigBrg, M.messing, { partId: 'big_end_bearing_1', label: 'Pleuel-Nadellager unten', group: 'Kurbeltrieb', pos: [0, 0, tdcZ], explode: [-0.025, 0, 0.014], k: { t: 'rod', c: 0 } });
  addPart(root, new THREE.TorusGeometry(0.0068, 0.0018, 8, 16).rotateY(Math.PI / 2), M.messing, { partId: 'small_end_bearing_1', label: 'Kolbenbolzen-Nadellager', group: 'Kurbeltrieb', pos: [0, 0, tdcZ], explode: [-0.025, 0, 0.044], k: { t: 'rod', c: 0 } });

  // =========================================================================
  // 3. GEWÖLBTER 2-TAKT-KOLBEN, KOLBENBOLZEN, CLIPS & 2 KOLBENRINGE
  // =========================================================================
  const pisH = boreR * 2.02;
  const pisCrownTop = boreR * 0.9;
  const makePistonGeo = () => {
    const pts = [
      new THREE.Vector2(boreR * 0.82, -pisH * 0.56),
      new THREE.Vector2(boreR * 0.965, -pisH * 0.56),
      new THREE.Vector2(boreR * 0.965, pisCrownTop - 0.0085),
      new THREE.Vector2(boreR * 0.87, pisCrownTop - 0.0085),
      new THREE.Vector2(boreR * 0.87, pisCrownTop - 0.0062),
      new THREE.Vector2(boreR * 0.965, pisCrownTop - 0.0062),
      new THREE.Vector2(boreR * 0.965, pisCrownTop - 0.0044),
      new THREE.Vector2(boreR * 0.87, pisCrownTop - 0.0044),
      new THREE.Vector2(boreR * 0.87, pisCrownTop - 0.0022),
      new THREE.Vector2(boreR * 0.955, pisCrownTop - 0.0022),
      new THREE.Vector2(boreR * 0.94, pisCrownTop),
      new THREE.Vector2(boreR * 0.52, pisCrownTop + 0.0028),
      new THREE.Vector2(0.0, pisCrownTop + 0.0036)
    ];
    const g = new THREE.LatheGeometry(pts, 32);
    g.rotateX(Math.PI / 2);
    return g;
  };
  addPart(root, makePistonGeo(), M.kolben, {
    partId: 'piston_1',
    label: isBB130 ? 'BB130 Schmiedekolben (55 mm)' : 'Simson 2-Takt-Kolben (38 mm)',
    group: 'Kurbeltrieb',
    pos: [0, 0, tdcZ],
    explode: [0, 0, 0.072],
    k: { t: 'pis', c: 0 }
  });
  addPart(root, new THREE.CylinderGeometry(0.0056, 0.0056, boreR * 1.65, 16).rotateZ(Math.PI / 2), M.chrom, {
    partId: 'piston_pin_1',
    label: 'Kolbenbolzen',
    group: 'Kurbeltrieb',
    pos: [0, 0, tdcZ],
    explode: [0.04, 0, 0.06],
    k: { t: 'pis', c: 0 }
  });
  const clipL = new THREE.TorusGeometry(0.0056, 0.0009, 6, 14).rotateY(Math.PI / 2);
  clipL.translate(-boreR * 0.86, 0, 0);
  const clipR = new THREE.TorusGeometry(0.0056, 0.0009, 6, 14).rotateY(Math.PI / 2);
  clipR.translate(boreR * 0.86, 0, 0);
  addPart(root, merge([clipL, clipR]), M.stahl_dunkel, {
    partId: 'piston_pin_clips_1',
    label: 'Bolzensicherungsclips',
    group: 'Kurbeltrieb',
    pos: [0, 0, tdcZ],
    explode: [0.056, 0, 0.06],
    k: { t: 'pis', c: 0 }
  });
  for (const [ri, rz] of [[1, tdcZ + pisCrownTop - 0.0033], [2, tdcZ + pisCrownTop - 0.0073]]) {
    addPart(root, new THREE.TorusGeometry(boreR * 0.96, 0.0011, 8, 32), M.stahl_dunkel, {
      partId: `piston_ring_${ri}_1`,
      label: `Kolbenring ${ri}`,
      group: 'Kurbeltrieb',
      pos: [0, 0, rz],
      explode: [0, 0, 0.088 + (2 - ri) * 0.012],
      k: { t: 'pis', c: 0 }
    });
  }

  // =========================================================================
  // 4. SIMSON M541 GEHÄUSEHÄLFTEN, KUPPLUNGSDECKEL & LIMADECKEL (sauber umschließend!)
  // =========================================================================
  const caseShape = makeSimsonCaseShape();
  const makeCaseHalf = (xCenter) => {
    const main = extrudeYZ(caseShape, 0.04, xCenter, 0.0028);
    // 2 hintere Motoraufhängungs-Augen (oben & unten)
    const lug1 = new THREE.CylinderGeometry(0.011, 0.011, 0.044, 14).rotateZ(Math.PI / 2);
    lug1.translate(xCenter, -0.145, 0.026);
    const lug2 = new THREE.CylinderGeometry(0.011, 0.011, 0.044, 14).rotateZ(Math.PI / 2);
    lug2.translate(xCenter, -0.132, -0.044);
    return merge([main, lug1, lug2]);
  };
  addPart(root, makeCaseHalf(-0.021), M.alu_guss, {
    partId: 'crankcase_left',
    label: 'M541 Motorgehäusehälfte links (Kupplungsseite)',
    group: 'Block',
    housing: true,
    explode: [-0.085, 0, -0.015]
  });
  addPart(root, makeCaseHalf(0.021), M.alu_guss, {
    partId: 'crankcase_right',
    label: 'M541 Motorgehäusehälfte rechts (Zündseite)',
    group: 'Block',
    housing: true,
    explode: [0.085, 0, -0.015]
  });

  // Kupplungsdeckel LINKS (-X in Fahrtrichtung links!) – umschließt Primärritzel & Kupplungskorb komplett
  const makeClutchCoverGeo = () => {
    const base = extrudeYZ(makeClutchCoverShape(), 0.036, -0.061, 0.0045);
    const dome = new THREE.CylinderGeometry(0.036, 0.042, 0.016, 26).rotateZ(Math.PI / 2);
    dome.translate(-0.082, -0.056, -0.004);
    const plaque = new THREE.BoxGeometry(0.004, 0.044, 0.016);
    plaque.translate(-0.084, -0.004, 0.004);
    const bolts = [];
    for (const [by, bz] of [[0.036, 0.022], [0.033, -0.035], [-0.035, 0.033], [-0.122, 0.022], [-0.124, -0.032], [-0.046, -0.041]]) {
      const b = new THREE.CylinderGeometry(0.0038, 0.0038, 0.007, 6).rotateZ(Math.PI / 2);
      b.translate(-0.082, by, bz);
      bolts.push(b);
    }
    return merge([base, dome, plaque, ...bolts]);
  };
  addPart(root, makeClutchCoverGeo(), M.alu_glatt, {
    partId: 'clutch_cover',
    label: 'Simson Kupplungsdeckel links (4-Gang)',
    group: 'Block',
    workshopGroup: 'drivetrain',
    housing: true,
    explode: [-0.165, 0, 0]
  });
  addPart(root, new THREE.CylinderGeometry(0.009, 0.009, 0.009, 6).rotateZ(Math.PI / 2), M.rot_polrad, {
    partId: 'oil_fill_cap',
    label: 'Öleinfüllschraube (rot, links)',
    group: 'Block',
    pos: [-0.088, -0.032, 0.02],
    explode: [-0.195, 0, 0]
  });
  addPart(root, new THREE.CylinderGeometry(0.0065, 0.0065, 0.007, 6).rotateZ(Math.PI / 2), M.stahl_dunkel, {
    partId: 'oil_check_screw',
    label: 'Ölkontrollschraube',
    group: 'Block',
    pos: [-0.091, -0.056, -0.004],
    explode: [-0.195, 0, 0]
  });

  // Limadeckel RECHTS (+X in Fahrtrichtung rechts!) – umschließt Stator (+0.044) & Polrad (+0.056..+0.068) komplett!
  const makeLimaCoverGeo = () => {
    const base = extrudeYZ(makeLimaCoverShape(), 0.038, 0.062, 0.0045);
    const dome = new THREE.CylinderGeometry(0.047, 0.042, 0.018, 28).rotateZ(Math.PI / 2);
    dome.translate(0.082, 0, 0);
    const badge = new THREE.CylinderGeometry(0.024, 0.022, 0.004, 24).rotateZ(Math.PI / 2);
    badge.scale(1, 1.3, 0.65);
    badge.translate(0.092, 0, 0);
    const bolts = [];
    for (const [by, bz] of [[0.04, 0.024], [0.038, -0.032], [-0.044, 0.032], [-0.125, 0.018], [-0.122, -0.034]]) {
      const b = new THREE.CylinderGeometry(0.0038, 0.0038, 0.007, 6).rotateZ(Math.PI / 2);
      b.translate(0.082, by, bz);
      bolts.push(b);
    }
    return merge([base, dome, badge, ...bolts]);
  };
  addPart(root, makeLimaCoverGeo(), M.alu_glatt, {
    partId: 'alternator_cover',
    label: 'Simson Limadeckel rechts (Zündungsdeckel)',
    group: 'Block',
    workshopGroup: 'ignition',
    housing: true,
    explode: [0.165, 0, 0]
  });

  // =========================================================================
  // 5. ZÜNDUNG RECHTS (+X: Stator + Polrad + Kettenritzel) & KUPPLUNG LINKS (-X)
  // =========================================================================
  const makeStatorGeo = () => {
    const plate = new THREE.CylinderGeometry(0.034, 0.034, 0.004, 24).rotateZ(Math.PI / 2);
    const coils = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      const c = new THREE.BoxGeometry(0.009, 0.013, 0.016);
      c.rotateX(a);
      c.translate(0.005, Math.cos(a) * 0.021, Math.sin(a) * 0.021);
      coils.push(c);
    }
    return merge([plate, ...coils]);
  };
  addPart(root, makeStatorGeo(), M.kupfer, {
    partId: 'stator',
    label: 'Stator / Grundplatte mit Zündspulen (rechts)',
    group: 'Zündung',
    workshopGroup: 'ignition',
    pos: [0.044, 0, 0],
    explode: [0.095, 0, 0]
  });

  // Rotes Simson/VAPE-Polrad RECHTS (+X, sauber im Limadeckel!)
  const makePolradGeo = () => {
    const cup = new THREE.CylinderGeometry(0.037, 0.037, 0.017, 28, 1, true).rotateZ(Math.PI / 2);
    const face = new THREE.CylinderGeometry(0.037, 0.037, 0.0035, 28).rotateZ(Math.PI / 2);
    face.translate(0.0085, 0, 0);
    const ring = new THREE.TorusGeometry(0.033, 0.004, 8, 28).rotateY(Math.PI / 2);
    ring.translate(0.007, 0, 0);
    const fins = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const fin = new THREE.BoxGeometry(0.0035, 0.0032, 0.022);
      fin.rotateX(a);
      fin.translate(0.01, Math.cos(a) * 0.019, Math.sin(a) * 0.019);
      fins.push(fin);
    }
    return merge([cup, face, ring, ...fins]);
  };
  addPart(root, makePolradGeo(), M.rot_polrad, {
    partId: 'magneto_rotor',
    label: 'Simson / VAPE Polrad (rechts)',
    group: 'Zündung',
    workshopGroup: 'ignition',
    pos: [0.056, 0, 0],
    explode: [0.125, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, new THREE.CylinderGeometry(0.0075, 0.0075, 0.006, 6).rotateZ(Math.PI / 2), M.chrom, {
    partId: 'magneto_nut',
    label: 'Polradmutter',
    group: 'Zündung',
    workshopGroup: 'ignition',
    pos: [0.068, 0, 0],
    explode: [0.15, 0, 0],
    k: { t: 'rot', r: 1 }
  });

  // Primärritzel + gegenläufiger Kupplungskorb LINKS (-X, im Kupplungsdeckel!)
  addPart(root, makeGearGeo(0.014, 0.01, 16, 0.006), M.messing, {
    partId: 'primary_gear',
    label: 'Primärritzel (links)',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [-0.051, 0, 0],
    explode: [-0.095, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  const makeClutchBasketGeo = () => {
    const gear = makeGearGeo(0.034, 0.01, 32, 0.009);
    const drum = new THREE.CylinderGeometry(0.03, 0.03, 0.014, 24).rotateZ(Math.PI / 2);
    drum.translate(-0.008, 0, 0);
    const bolts = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const b = new THREE.CylinderGeometry(0.0038, 0.0038, 0.006, 8).rotateZ(Math.PI / 2);
      b.translate(-0.015, Math.cos(a) * 0.016, Math.sin(a) * 0.016);
      bolts.push(b);
    }
    return merge([gear, drum, ...bolts]);
  };
  addPart(root, makeClutchBasketGeo(), M.stahl, {
    partId: 'clutch_drum',
    label: 'Simson Kupplungskorb & Lamellenpaket (links)',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [-0.051, -0.051, -0.004],
    explode: [-0.125, 0, 0],
    k: { t: 'rot', r: -0.5 }
  });

  // Kettenritzel RECHTS (+X) auf der Abtriebswelle im Limadeckel!
  addPart(root, makeGearGeo(0.022, 0.006, 15, 0.007), M.stahl_dunkel, {
    partId: 'drive_sprocket',
    label: 'Kettenritzel rechts (15 Zähne)',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [0.052, -0.106, -0.006],
    explode: [0.11, 0, 0],
    k: { t: 'rot', r: -0.26 }
  });

  // Kickstarter (mit Gummitritt) & Schalthebel LINKS (-X Seite, original Simson!)
  const kickCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.088, -0.112, -0.008),
    new THREE.Vector3(-0.112, -0.118, -0.008),
    new THREE.Vector3(-0.116, -0.156, 0.036),
    new THREE.Vector3(-0.136, -0.162, 0.042)
  ]);
  addPart(root, new THREE.TubeGeometry(kickCurve, 18, 0.0046, 10, false), M.chrom, {
    partId: 'kickstarter_arm',
    label: 'Simson Kickstarterhebel (links)',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    explode: [-0.21, -0.03, 0]
  });
  addPart(root, new THREE.CylinderGeometry(0.008, 0.008, 0.028, 12).rotateZ(Math.PI / 2), M.gummi, {
    partId: 'kickstarter_rubber',
    label: 'Kickstarter-Gummi',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [-0.144, -0.164, 0.044],
    explode: [-0.22, -0.03, 0]
  });
  const shiftCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.088, -0.095, -0.012),
    new THREE.Vector3(-0.109, -0.088, -0.022),
    new THREE.Vector3(-0.11, -0.018, -0.036),
    new THREE.Vector3(-0.132, -0.018, -0.036)
  ]);
  addPart(root, new THREE.TubeGeometry(shiftCurve, 14, 0.004, 10, false), M.chrom, {
    partId: 'shift_lever',
    label: 'Fußschalthebel (links)',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    explode: [-0.21, 0.02, -0.02]
  });

  // =========================================================================
  // 6. SIMSON KÜHLRIPPEN-ZYLINDER + 4 DÄMPFUNGSGUMMIS & FÄCHERKOPF
  // =========================================================================
  const cylBaseZ = 0.058;
  const cylTopZ = tdcZ + pisCrownTop + 0.006;
  const cylH = Math.max(0.068, cylTopZ - cylBaseZ);
  const finW = isBB130 ? 0.11 : 0.094;
  const finD = isBB130 ? 0.112 : 0.098;
  const cylMat = isBB130 ? M.alu_schwarz : M.alu_guss;

  // Fußdichtung & Kopfdichtung (bündig, dezent)
  const gasketShape = makeRoundedRectShape(boreR * 2 + 0.024, boreR * 2 + 0.024, 0.007);
  const gHole = new THREE.Path();
  gHole.absarc(0, 0, boreR + 0.001, 0, Math.PI * 2, true);
  gasketShape.holes.push(gHole);
  const gasketGeo = new THREE.ExtrudeGeometry(gasketShape, { depth: 0.0014, bevelEnabled: false });
  addPart(root, gasketGeo, M.dichtung, { partId: 'base_gasket_1', label: 'Zylinderfußdichtung', group: 'Block', pos: [0, 0, cylBaseZ], explode: [0, 0, 0.05] });
  addPart(root, gasketGeo.clone(), M.kupfer, { partId: 'head_gasket_1', label: 'Zylinderkopfdichtung', group: 'Zylinderkopf', pos: [0, 0, cylBaseZ + cylH], explode: [0, 0, 0.15] });

  // Simson-Zylinder mit glatten, abgerundeten Kühlrippen & integrierten Überströmkanälen
  const makeCylinderGeo = () => {
    const parts = [];
    const outerBarrel = new THREE.CylinderGeometry(boreR + 0.008, boreR + 0.008, cylH, 28, 1, true).rotateX(Math.PI / 2);
    outerBarrel.translate(0, 0, cylBaseZ + cylH * 0.5);
    parts.push(outerBarrel);
    // Runde Überströmkanal-Blasen links & rechts (organisch, nicht eckig!)
    for (const sx of [-1, 1]) {
      const transfer = new THREE.CylinderGeometry(0.011, 0.014, cylH * 0.65, 14).rotateX(Math.PI / 2);
      transfer.translate(sx * (boreR + 0.006), 0, cylBaseZ + cylH * 0.36);
      parts.push(transfer);
    }
    const nFins = isBB130 ? 8 : 7;
    for (let i = 0; i < nFins; i++) {
      const t = i / (nFins - 1);
      const fz = cylBaseZ + 0.006 + t * (cylH - 0.012);
      const scale = 0.86 + 0.14 * Math.sin(t * Math.PI * 0.8 + 0.2);
      const fShape = makeRoundedRectShape(finW * scale, finD * scale, 0.018);
      const fHole = new THREE.Path();
      fHole.absarc(0, 0, boreR + 0.0025, 0, Math.PI * 2, true);
      fShape.holes.push(fHole);
      const fg = new THREE.ExtrudeGeometry(fShape, { depth: 0.0028, bevelEnabled: true, bevelThickness: 0.0005, bevelSize: 0.0005, bevelSegments: 1 });
      fg.translate(0, 0, fz);
      parts.push(fg);
    }
    const inStub = new THREE.CylinderGeometry(0.0125, 0.0135, 0.032, 16);
    inStub.translate(0, -(finD * 0.5 - 0.010), cylBaseZ + cylH * 0.38);
    parts.push(inStub);
    const outStub = new THREE.CylinderGeometry(0.015, 0.016, 0.036, 16);
    outStub.translate(0, finD * 0.5 - 0.004, cylBaseZ + cylH * 0.44);
    parts.push(outStub);
    return merge(parts);
  };
  addPart(root, makeCylinderGeo(), cylMat, {
    partId: 'cylinder_1',
    label: isBB130 ? 'Simson BB130 Big-Bore Zylinder' : 'Simson M541 Kühlrippen-Zylinder',
    group: 'Block',
    workshopGroup: 'internals',
    housing: true,
    explode: [0, 0, 0.11]
  });

  // Charakteristische 4 schwarze Simson-Dämpfungsgummis zwischen den Kühlrippen!
  const dampParts = [];
  for (const dx of [-1, 1]) {
    for (const dy of [-1, 1]) {
      const d = new THREE.CylinderGeometry(0.0032, 0.0032, cylH * 0.78, 8).rotateX(Math.PI / 2);
      d.translate(dx * (finW * 0.36), dy * (finD * 0.36), cylBaseZ + cylH * 0.5);
      dampParts.push(d);
    }
  }
  addPart(root, merge(dampParts), M.gummi, {
    partId: 'cylinder_dampers_1',
    label: 'Simson Zylinder-Dämpfungsgummis (4×)',
    group: 'Block',
    explode: [0, 0, 0.11]
  });

  // Authentischer Simson-Zylinderkopf (abgestufte Kühlrippen + Fächerrippen, sauber satiniertes Alu!)
  const headBaseZ = cylBaseZ + cylH + 0.0015;
  const makeSimsonHeadGeo = () => {
    const parts = [];
    const core = new THREE.CylinderGeometry(boreR + 0.009, boreR + 0.016, 0.028, 24).rotateX(Math.PI / 2);
    core.translate(0, 0, headBaseZ + 0.014);
    parts.push(core);
    // 3 gestufte umlaufende Kühlrippen (breit -> schmaler nach oben)
    for (let i = 0; i < 3; i++) {
      const s = 1.04 - i * 0.07;
      const fShape = makeRoundedRectShape(finW * s, finD * (s + 0.03), 0.018);
      const fg = new THREE.ExtrudeGeometry(fShape, { depth: 0.0028, bevelEnabled: true, bevelThickness: 0.0005, bevelSize: 0.0005, bevelSegments: 1 });
      fg.translate(0, 0, headBaseZ + 0.0025 + i * 0.0075);
      parts.push(fg);
    }
    // 7 markante Simson-Fächerrippen oben (Kuppelform!)
    for (let i = -3; i <= 3; i++) {
      const xOff = i * (finW * 0.135);
      const arch = 1 - (Math.abs(i) / 3.8) ** 2;
      const hRib = 0.014 + arch * 0.014;
      const rib = new THREE.BoxGeometry(0.003, finD * (0.98 - Math.abs(i) * 0.05), hRib);
      rib.translate(xOff, 0, headBaseZ + 0.019 + hRib * 0.42);
      parts.push(rib);
    }
    return merge(parts);
  };
  addPart(root, makeSimsonHeadGeo(), M.alu_kopf, {
    partId: 'cylinder_head_1',
    label: isBB130 ? 'Racing-Zylinderkopf (Fächerrippen)' : 'Simson Zylinderkopf (Fächerrippen)',
    group: 'Zylinderkopf',
    workshopGroup: 'internals',
    housing: true,
    explode: [0, 0, 0.18]
  });

  // 4× Stehbolzen-Hutmuttern
  const nutPts = [];
  const sOff = boreR + 0.013;
  for (const sx of [-sOff, sOff]) {
    for (const sy of [-sOff, sOff]) {
      const nut = new THREE.CylinderGeometry(0.0052, 0.0052, 0.008, 6).rotateX(Math.PI / 2);
      nut.translate(sx, sy, headBaseZ + 0.031);
      nutPts.push(nut);
    }
  }
  addPart(root, merge(nutPts), M.chrom, { partId: 'head_bolts_1', label: 'Zylinderkopf-Hutmuttern (4×)', group: 'Zylinderkopf', workshopGroup: 'internals', explode: [0, 0, 0.23] });

  // Zündkerze + gewinkelter Kerzenstecker + Zündkabel zum Limadeckel!
  const plugPos = new THREE.Vector3(0, -0.004, headBaseZ + 0.03);
  const plugEuler = new THREE.Euler(-0.2, 0, 0);
  const plugBase = new THREE.CylinderGeometry(0.007, 0.007, 0.01, 6).rotateX(Math.PI / 2);
  plugBase.translate(0, 0, 0.005);
  const plugIns = new THREE.CylinderGeometry(0.0048, 0.0054, 0.02, 14).rotateX(Math.PI / 2);
  plugIns.translate(0, 0, 0.019);
  addPart(root, merge([plugBase, plugIns]), M.keramik, {
    partId: 'spark_plug_1',
    label: 'Isolator Spezial Zündkerze (M14-260)',
    group: 'Zündung',
    workshopGroup: 'ignition',
    pos: [plugPos.x, plugPos.y, plugPos.z],
    rot: [plugEuler.x, plugEuler.y, plugEuler.z],
    explode: [0, 0, 0.27]
  });
  const boot1 = new THREE.CylinderGeometry(0.0076, 0.007, 0.022, 12).rotateX(Math.PI / 2);
  boot1.translate(0, 0, 0.032);
  const bootElbow = new THREE.CylinderGeometry(0.0062, 0.0062, 0.018, 10).rotateZ(Math.PI / 2);
  bootElbow.translate(0.009, 0, 0.041);
  addPart(root, merge([boot1, bootElbow]), M.gummi, {
    partId: 'spark_plug_cap_1',
    label: 'NGK Kerzenstecker',
    group: 'Zündung',
    workshopGroup: 'ignition',
    pos: [plugPos.x, plugPos.y, plugPos.z],
    rot: [plugEuler.x, plugEuler.y, plugEuler.z],
    explode: [0, 0, 0.31]
  });
  const wireStart = new THREE.Vector3(0.016, 0, 0.041).applyEuler(plugEuler).add(plugPos);
  const wireExit = new THREE.Vector3(0.034, 0, 0.041).applyEuler(plugEuler).add(plugPos);
  const wireCurve = new THREE.CatmullRomCurve3([
    wireStart,
    wireExit,
    new THREE.Vector3(0.064, -0.018, headBaseZ + 0.048),
    new THREE.Vector3(0.076, -0.042, cylBaseZ + 0.02),
    new THREE.Vector3(0.076, -0.036, 0.026)
  ]);
  addPart(root, new THREE.TubeGeometry(wireCurve, 22, 0.0028, 8, false), M.gummi, {
    partId: 'ignition_wire_1',
    label: 'Hochspannungs-Zündkabel',
    group: 'Zündung',
    workshopGroup: 'ignition',
    explode: [0.06, 0, 0.08]
  });

  // =========================================================================
  // 7. MEMBRANKASTEN, ANSAUGGUMMI & BVF 16N1 / PWK VERGASER
  // =========================================================================
  const carbZ = cylBaseZ + cylH * 0.38;
  const reedStartY = -(finD * 0.5 + 0.001);
  const reedDepth = isBB130 ? 0.017 : 0.011;
  const reedW = isBB130 ? 0.044 : 0.034;
  const reedH = isBB130 ? 0.036 : 0.026;
  const reedCenterY = reedStartY - reedDepth * 0.5;
  const reedEndY = reedStartY - reedDepth;

  const makeReedCageGeo = () => {
    const bodyShape = makeRoundedRectShape(reedW, reedH, 0.004);
    const body = new THREE.ExtrudeGeometry(bodyShape, { depth: reedDepth, bevelEnabled: false });
    body.translate(0, 0, -reedDepth * 0.5);
    body.rotateX(Math.PI / 2);
    const parts = [body];
    const boltXs = isBB130 ? [-reedW * 0.36, reedW * 0.36] : [-reedW * 0.38, reedW * 0.38];
    const boltZs = isBB130 ? [-reedH * 0.34, reedH * 0.34] : [0];
    for (const bx of boltXs) {
      for (const bz of boltZs) {
        const bolt = new THREE.CylinderGeometry(0.0028, 0.0028, 0.004, 6);
        bolt.translate(bx, -reedDepth * 0.5 - 0.0015, bz);
        parts.push(bolt);
      }
    }
    return merge(parts);
  };
  addPart(root, makeReedCageGeo(), isBB130 ? M.alu_glatt : M.alu_guss, {
    partId: 'reed_cage_1',
    label: isBB130 ? 'BB130 Membrankasten (V-Force Aufnahme)' : 'Einlass-Membranblock',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [0, reedCenterY, carbZ],
    explode: [0, -0.055, 0]
  });

  const makeReedPetalsGeo = () => {
    const topLeaf = new THREE.BoxGeometry(reedW * 0.64, reedDepth * 0.85, 0.0016);
    topLeaf.rotateX(0.32);
    topLeaf.translate(0, 0.001, reedH * 0.15);
    const botLeaf = new THREE.BoxGeometry(reedW * 0.64, reedDepth * 0.85, 0.0016);
    botLeaf.rotateX(-0.32);
    botLeaf.translate(0, 0.001, -reedH * 0.15);
    const rimShape = makeRoundedRectShape(reedW + 0.0022, reedH + 0.0022, 0.0045);
    const rimHole = new THREE.Path();
    rimHole.absarc(0, 0, 0.0105, 0, Math.PI * 2, true);
    rimShape.holes.push(rimHole);
    const rim = new THREE.ExtrudeGeometry(rimShape, { depth: 0.0016, bevelEnabled: false });
    rim.translate(0, 0, -0.0008);
    rim.rotateX(Math.PI / 2);
    rim.translate(0, -reedDepth * 0.5 - 0.0008, 0);
    return merge([topLeaf, botLeaf, rim]);
  };
  addPart(root, makeReedPetalsGeo(), M.stahl, {
    partId: 'reed_petals_1',
    label: 'Einlass-Membranzungen',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [0, reedCenterY, carbZ],
    explode: [0, -0.032, 0]
  });

  const rubberLen = 0.012;
  const rubberY = reedEndY - 0.0016 - rubberLen * 0.5;
  const makeIntakeRubberGeo = () => {
    const flShape = makeRoundedRectShape(reedW * 0.96, reedH * 0.88, 0.0045);
    const fl = new THREE.ExtrudeGeometry(flShape, { depth: 0.004, bevelEnabled: false });
    fl.translate(0, 0, -0.002);
    fl.rotateX(Math.PI / 2);
    fl.translate(0, rubberLen * 0.5 - 0.002, 0);
    const sleeve = new THREE.CylinderGeometry(0.0155, 0.015, rubberLen, 20);
    const rib = new THREE.TorusGeometry(0.016, 0.0016, 8, 20).rotateX(Math.PI / 2);
    rib.translate(0, -0.001, 0);
    return merge([fl, sleeve, rib]);
  };
  addPart(root, makeIntakeRubberGeo(), M.gummi, {
    partId: 'intake_rubber_1',
    label: 'Ansauggummi / Vergaserflansch',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [0, rubberY, carbZ],
    explode: [0, -0.082, 0]
  });

  const carbY = reedEndY - 0.0016 - rubberLen - 0.0185;

  const makeCarbBodyGeo = () => {
    const venturi = new THREE.CylinderGeometry(0.0135, 0.0135, 0.038, 18);
    const tower = new THREE.CylinderGeometry(0.012, 0.013, 0.036, 18).rotateX(Math.PI / 2);
    tower.translate(0, 0, 0.014);
    const flange = makeRoundedRectShape(0.04, 0.026, 0.006);
    const flGeo = new THREE.ExtrudeGeometry(flange, { depth: 0.005, bevelEnabled: false });
    flGeo.rotateX(Math.PI / 2);
    flGeo.translate(0, 0.02, 0);
    return merge([venturi, tower, flGeo]);
  };
  addPart(root, makeCarbBodyGeo(), M.zink, {
    partId: 'carb_body_1',
    label: isBB130 ? 'PWK 30 mm Flachschieber-Vergaser' : 'BVF 16N1-11 Vergaser',
    group: 'Kraftstoff',
    workshopGroup: 'fuel',
    housing: true,
    pos: [0, carbY, carbZ],
    explode: [0, -0.11, 0]
  });

  // Abgerundete Schwimmerkammer (statt Klotz!) + Ablassschraube
  const bowlShape = makeRoundedRectShape(0.03, 0.032, 0.009);
  const bowlGeo = new THREE.ExtrudeGeometry(bowlShape, { depth: 0.024, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.0025, bevelSegments: 3 });
  bowlGeo.translate(0, 0, -0.034);
  const drainPlug = new THREE.CylinderGeometry(0.0045, 0.0045, 0.005, 6).rotateX(Math.PI / 2);
  drainPlug.translate(0, 0, -0.038);
  addPart(root, merge([bowlGeo, drainPlug]), M.alu_glatt, {
    partId: 'carb_float_bowl_1',
    label: 'Vergaser-Schwimmerkammer',
    group: 'Kraftstoff',
    workshopGroup: 'fuel',
    pos: [0, carbY, carbZ],
    explode: [0, -0.11, -0.06]
  });
  // Messing-Leerlaufschraube & Kraftstoffstutzen
  addPart(root, new THREE.CylinderGeometry(0.0035, 0.0035, 0.012, 10).rotateZ(Math.PI / 2), M.messing, {
    partId: 'carb_idle_screw_1',
    label: 'Leerlauf- & Gemischschraube',
    group: 'Kraftstoff',
    workshopGroup: 'fuel',
    pos: [-0.016, carbY, carbZ - 0.004],
    explode: [-0.04, -0.11, 0]
  });

  // Animierter Gasschieber + Düsennadel (hebt sich bei Gas [W]!)
  addPart(root, new THREE.CylinderGeometry(0.009, 0.009, 0.024, 16).rotateX(Math.PI / 2), M.messing, {
    partId: 'carb_slide_1',
    label: 'Vergaser-Gasschieber',
    group: 'Kraftstoff',
    workshopGroup: 'fuel',
    pos: [0, carbY, carbZ + 0.013],
    explode: [0, -0.11, 0.08],
    k: { t: 'sl', l: 0.014 }
  });
  addPart(root, new THREE.CylinderGeometry(0.0012, 0.0005, 0.032, 8).rotateX(Math.PI / 2), M.chrom, {
    partId: 'carb_needle_1',
    label: 'Teillastnadel',
    group: 'Kraftstoff',
    workshopGroup: 'fuel',
    pos: [0, carbY, carbZ - 0.002],
    explode: [0, -0.11, 0.11],
    k: { t: 'sl', l: 0.014 }
  });
  const cap = new THREE.CylinderGeometry(0.013, 0.013, 0.007, 16).rotateX(Math.PI / 2);
  cap.translate(0, 0, 0.035);
  const adj = new THREE.CylinderGeometry(0.0032, 0.0032, 0.013, 8).rotateX(Math.PI / 2);
  adj.translate(0, 0, 0.043);
  addPart(root, merge([cap, adj]), M.chrom, {
    partId: 'carb_slide_cap_1',
    label: 'Schieberdeckel & Gaszug-Stellschraube',
    group: 'Kraftstoff',
    workshopGroup: 'fuel',
    pos: [0, carbY, carbZ],
    explode: [0, -0.11, 0.14]
  });

  // Sport-Luftfilter mit Gummimuffe & Schlauchschelle
  const fltY = carbY - 0.034;
  addPart(root, new THREE.CylinderGeometry(0.0145, 0.0155, 0.018, 16), M.gummi, {
    partId: 'air_filter_base_1',
    label: 'Ansauggummi / Filterflansch',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [0, fltY + 0.01, carbZ],
    explode: [0, -0.17, 0]
  });
  addPart(root, new THREE.CylinderGeometry(0.025, 0.02, 0.04, 24), M.filter, {
    partId: 'air_filter_1',
    label: 'Sport-Luftfilter',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [0, fltY - 0.018, carbZ],
    explode: [0, -0.22, 0]
  });
  addPart(root, new THREE.CylinderGeometry(0.021, 0.021, 0.005, 24), M.chrom, {
    partId: 'air_filter_cap_1',
    label: 'Luftfilter-Chromkappe',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [0, fltY - 0.039, carbZ],
    explode: [0, -0.25, 0]
  });

  // =========================================================================
  // 8. SIMSON KRÜMMERMUTTER & NAHTLOSER KRÜMMER + RESO-AUSPUFF (ohne schwarzen Spalt!)
  // =========================================================================
  const exhZ = cylBaseZ + cylH * 0.44;
  const exhY = finD * 0.5 + 0.011;

  addPart(root, makeGearGeo(0.0195, 0.013, 12, 0.013).rotateZ(Math.PI / 2), M.chrom, {
    partId: 'exhaust_flange_nut',
    label: 'Simson Krümmermutter',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    pos: [0, exhY, exhZ],
    explode: [0, 0.08, 0]
  });

  // Krümmer führt VOR dem Gehäuse nach unten und komplett AUSSERHALB rechts (+X) am Limadeckel vorbei!
  // Limadeckel-Außenkante liegt bei x <= +0.092; Reso-Achse bei pipeX = +0.140 (S51, R=0.032 -> minX=+0.108)
  // bzw. +0.156 (BB130, R=0.043 -> minX=+0.113) => garantiert freier Luftspalt ohne jegliches Clipping!
  const pipeX = isBB130 ? 0.156 : 0.14;
  const pipeZ = -0.062;
  const headerR = isBB130 ? 0.015 : 0.0125;
  const headerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, exhY, exhZ),
    new THREE.Vector3(0, exhY + 0.048, exhZ - 0.008),
    new THREE.Vector3(0.026, exhY + 0.062, 0.016),
    new THREE.Vector3(0.082, exhY + 0.044, -0.044),
    new THREE.Vector3(pipeX * 0.92, 0.045, pipeZ),
    new THREE.Vector3(pipeX, 0.0, pipeZ),
    new THREE.Vector3(pipeX, -0.032, pipeZ) // tangential entlang -Y in den Konus!
  ]);
  const headerTube = new THREE.TubeGeometry(headerCurve, 44, headerR, 16, false);

  // Schweißnaht-/Steckmuffenring exakt am Übergang Krümmer -> Reso
  const weldRing = new THREE.TorusGeometry(headerR + 0.0012, 0.0022, 8, 18).rotateX(Math.PI / 2);
  weldRing.translate(pipeX, -0.016, pipeZ);

  const resoProfile = isBB130
    ? [
        new THREE.Vector2(headerR, 0.0),
        new THREE.Vector2(0.028, 0.048),
        new THREE.Vector2(0.043, 0.11),
        new THREE.Vector2(0.043, 0.152),
        new THREE.Vector2(0.014, 0.222)
      ]
    : [
        new THREE.Vector2(headerR, 0.0),
        new THREE.Vector2(0.026, 0.058),
        new THREE.Vector2(0.032, 0.098),
        new THREE.Vector2(0.032, 0.188),
        new THREE.Vector2(0.014, 0.228)
      ];
  const resoGeo = new THREE.LatheGeometry(resoProfile, 28);
  resoGeo.rotateZ(Math.PI);
  resoGeo.translate(pipeX, -0.016, pipeZ);

  addPart(root, merge([headerTube, weldRing, resoGeo]), isBB130 ? M.abgas : M.chrom, {
    partId: 'expansion_chamber_1',
    label: isBB130 ? 'MTX / BB130 Resonanzauspuff (rechts)' : 'Simson AOA-Auspuff & Krümmer (rechts)',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    explode: [0.09, 0.06, -0.07]
  });

  const esdGeo = new THREE.CylinderGeometry(isBB130 ? 0.023 : 0.028, isBB130 ? 0.023 : 0.026, 0.092, 22);
  const esdFlange = new THREE.CylinderGeometry(isBB130 ? 0.026 : 0.03, isBB130 ? 0.026 : 0.03, 0.007, 22);
  esdFlange.translate(0, 0.044, 0);
  const tailpipe = new THREE.CylinderGeometry(0.0082, 0.0082, 0.026, 12);
  tailpipe.translate(0, -0.056, 0);
  addPart(root, merge([esdGeo, esdFlange, tailpipe]), isBB130 ? M.alu_glatt : M.chrom, {
    partId: 'silencer_1',
    label: isBB130 ? 'CNC-Alu Endschalldämpfer' : 'Simson Endtüte / Schalldämpfer',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    pos: [pipeX, isBB130 ? -0.272 : -0.278, pipeZ],
    explode: [0.09, -0.08, -0.07]
  });

  return { scene };
}
