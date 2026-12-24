// Hochdetailliertes prozedurales 3D-Motormodell für Simson M541 (S51 / Schwalbe) und BB130 / MTX
// Exakt im Koordinatensystem & Detailniveau der GLB-Detailmodelle:
//   - root.rotation.x = -Math.PI/2  => lokal Z = oben, X = Kurbelwelle, -Y = Ansaugung/Vergaser, +Y = Auspuff
//   - Vollständige Kinematik: Kurbelwangen, Hubzapfen, Kugellager mit laufenden Kugeln,
//     I-Profil-Pleuel (Pivot exakt am Kolbenbolzen), gewölbter 2-Ring-Kolben + Brennraum-Flamme,
//     Polrad/Stator, Primärritzel + gegenläufiger Kupplungskorb, Kettenritzel & animierter Vergaserschieber.
import * as THREE from '../vendor/three/three.module.min.js';
import { mergeGeometries } from '../vendor/three/BufferGeometryUtils.js';

function normGeo(g) {
  let out = g.index ? g.toNonIndexed() : g.clone();
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  // Remove UV so mergeGeometries never rejects mismatched attributes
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
    stahl: m('stahl', 0xa6aeb8, 0.85, 0.28),
    stahl_dunkel: m('stahl_dunkel', 0x353942, 0.8, 0.42),
    messing: m('messing', 0xd8a948, 0.85, 0.28),
    kolben: m('kolben', 0xd6d2c9, 0.82, 0.28),
    alu_guss: m('alu_guss', 0xb4bac2, 0.72, 0.46),
    alu_glatt: m('alu_glatt', 0xe2e7ee, 0.82, 0.22),
    alu_schwarz: m('alu_schwarz', 0x2e323b, 0.65, 0.42),
    chrom: m('chrom', 0xeef2f7, 0.84, 0.16),
    abgas: m('abgas', 0xc2cad4, 0.82, 0.24),
    dichtung: m('dichtung', 0x7c4a22, 0.45, 0.55),
    kupfer: m('kupfer', 0xb86b35, 0.95, 0.3),
    gummi: m('gummi', 0x181a1e, 0.04, 0.78),
    kunststoff: m('kunststoff', 0x1e2127, 0.08, 0.42),
    rot_polrad: m('rot_polrad', 0xb91c1c, 0.55, 0.32),
    keramik: m('keramik', 0xf3f4f6, 0.04, 0.24),
    filter: m('filter', 0x991b1b, 0.05, 0.85),
    zink: m('zinkguss.001', 0x8a9096, 0.9, 0.36)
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
  const outerR = pitchR + 0.0022;
  const rootR = Math.max(boreR + 0.002, pitchR - 0.002);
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
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelThickness: 0.0007, bevelSize: 0.0006, bevelSegments: 1 });
  g.translate(0, 0, -thickness / 2);
  g.rotateY(Math.PI / 2); // Achse entlang X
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

// Charakteristische Simson-Gehäuse-Silhouette in der YZ-Ebene (Y = vorne/hinten, Z = hoch/tief)
function makeSimsonCaseShape() {
  const s = new THREE.Shape();
  // Start vorne unten (+Y vorne, -Y hinten zum Getriebe)
  s.moveTo(0.056, -0.022);
  s.quadraticCurveTo(0.062, 0.028, 0.044, 0.052);
  s.lineTo(0.032, 0.058); // Zylinderfuß vorne
  s.lineTo(-0.034, 0.058); // Zylinderfuß hinten
  s.quadraticCurveTo(-0.058, 0.052, -0.088, 0.044); // Getriebeoberseite
  s.quadraticCurveTo(-0.148, 0.038, -0.156, 0.002); // Heckbogen (Motoraufhängung)
  s.quadraticCurveTo(-0.158, -0.044, -0.115, -0.052); // Unterseite Getriebe
  s.lineTo(-0.035, -0.054);
  s.quadraticCurveTo(0.035, -0.056, 0.056, -0.022);
  return s;
}

// Gewölbter Simson-Kupplungsdeckel (rechts im eingebauten Zustand / +X im Detailmodell)
function makeClutchCoverShape() {
  const s = new THREE.Shape();
  s.moveTo(0.046, -0.016);
  s.quadraticCurveTo(0.05, 0.03, 0.02, 0.042);
  s.lineTo(-0.042, 0.038);
  s.quadraticCurveTo(-0.128, 0.036, -0.138, -0.004);
  s.quadraticCurveTo(-0.138, -0.045, -0.095, -0.048);
  s.lineTo(0.018, -0.046);
  s.quadraticCurveTo(0.042, -0.042, 0.046, -0.016);
  return s;
}

// Simson Limadeckel (-X Seite) mit Polrad-Kuppel und Kettenschacht
function makeLimaCoverShape() {
  const s = new THREE.Shape();
  s.moveTo(0.052, -0.014);
  s.quadraticCurveTo(0.054, 0.038, 0.012, 0.048);
  s.lineTo(-0.045, 0.04);
  s.quadraticCurveTo(-0.125, 0.032, -0.138, -0.006);
  s.quadraticCurveTo(-0.134, -0.046, -0.088, -0.048);
  s.lineTo(0.022, -0.046);
  s.quadraticCurveTo(0.048, -0.04, 0.052, -0.014);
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
  // Shape XY -> lokal YZ: rotateY(Math.PI/2) mappt Shape-X -> -Z, Shape-Y -> Y.
  // Besser: wir wollen Shape-X -> +Y und Shape-Y -> +Z, Extrusion -> X:
  // Matrix: (sx, sy, sz) -> (sz, sx, sy)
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
  const tdcZ = rM + rodM; // Kolbenbolzen bei deg=0 (OT)

  const M = makeMats();
  const scene = new THREE.Group();
  const root = new THREE.Group();
  root.name = id;
  // Exakt wie 2t-50-moped.glb: lokal Z ist oben, X entlang Kurbelwelle, +Y vorne (Auspuff), -Y hinten (Vergaser)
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
  const webR = isBB130 ? 0.044 : 0.039;
  const webT = 0.011;
  const webOffX = 0.013;

  // Vollwangen-Kurbelwelle mit Auswuchtbohrungen/Fase
  const makeCrankWeb = () => {
    const disc = new THREE.CylinderGeometry(webR, webR, webT, 32).rotateZ(Math.PI / 2);
    const boss = new THREE.CylinderGeometry(0.013, 0.013, webT + 0.002, 16).rotateZ(Math.PI / 2);
    const counterweight = new THREE.CylinderGeometry(webR * 0.86, webR * 0.86, webT + 0.0015, 20, 1, false, Math.PI * 0.65, Math.PI * 0.7).rotateZ(Math.PI / 2);
    return merge([disc, boss, counterweight]);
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

  // Hubzapfen bei z = +rM (exakt bei OT deg=0)
  const crankPinGeo = new THREE.CylinderGeometry(0.0085, 0.0085, webOffX * 2 + webT * 0.8, 20).rotateZ(Math.PI / 2);
  crankPinGeo.translate(0, 0, rM);
  addPart(root, crankPinGeo, M.stahl_dunkel, {
    partId: 'crank_pin_1',
    label: 'Hubzapfen',
    group: 'Kurbeltrieb',
    pos: [0, 0, 0],
    explode: [0, 0, 0.032],
    k: { t: 'rot', r: 1 }
  });

  // Wellenzapfen links (Polrad) und rechts (Primärritzel)
  const jL = new THREE.CylinderGeometry(0.009, 0.0075, 0.064, 18).rotateZ(Math.PI / 2);
  jL.translate(-0.044, 0, 0);
  addPart(root, jL, M.stahl, {
    partId: 'crank_journal_1',
    label: 'Kurbelwellenzapfen Zündseite',
    group: 'Kurbeltrieb',
    explode: [-0.03, 0, -0.035],
    k: { t: 'rot', r: 1 }
  });
  const jR = new THREE.CylinderGeometry(0.009, 0.009, 0.056, 18).rotateZ(Math.PI / 2);
  jR.translate(0.041, 0, 0);
  addPart(root, jR, M.stahl, {
    partId: 'crank_journal_2',
    label: 'Kurbelwellenzapfen Kupplungsseite',
    group: 'Kurbeltrieb',
    explode: [0.03, 0, -0.035],
    k: { t: 'rot', r: 1 }
  });

  // 2× Rillenkugellager 6204 mit laufenden Kugeln!
  for (const [idx, bx] of [[1, -0.028], [2, 0.028]]) {
    const outerRing = new THREE.TorusGeometry(0.021, 0.0038, 10, 24).rotateY(Math.PI / 2);
    const innerRing = new THREE.TorusGeometry(0.0115, 0.0028, 10, 24).rotateY(Math.PI / 2);
    const balls = makeBearingBallsGeo(0.0162, 0.0032, 9);
    const ex = [bx < 0 ? -0.04 : 0.04, 0, -0.05];
    addPart(root, outerRing, M.stahl_dunkel, {
      partId: `main_bearing_outer_${idx}`,
      label: `Kurbelwellenlager Außenring ${idx}`,
      group: 'Block',
      pos: [bx, 0, 0],
      explode: ex
    });
    addPart(root, innerRing, M.stahl, {
      partId: `main_bearing_inner_${idx}`,
      label: `Kurbelwellenlager Innenring ${idx}`,
      group: 'Block',
      pos: [bx, 0, 0],
      explode: ex,
      k: { t: 'rot', r: 1 }
    });
    addPart(root, balls, M.chrom, {
      partId: `main_bearing_balls_${idx}`,
      label: `Kurbelwellenlager Kugeln ${idx}`,
      group: 'Block',
      pos: [bx, 0, 0],
      explode: ex,
      k: { t: 'rot', r: 0.42 }
    });
  }

  // =========================================================================
  // 2. I-PROFIL-PLEUEL + NADELKÄFIGE (Pivot exakt am Kolbenbolzen z = tdcZ!)
  // =========================================================================
  const makeConrodGeo = () => {
    // Lokal: z=0 ist Kolbenbolzen (oben), z=-rodM ist Hubzapfen (unten)
    const smallEnd = new THREE.CylinderGeometry(0.0095, 0.0095, 0.011, 20).rotateZ(Math.PI / 2);
    const bigEnd = new THREE.CylinderGeometry(0.0145, 0.0145, 0.012, 24).rotateZ(Math.PI / 2);
    bigEnd.translate(0, 0, -rodM);
    // Konischer I-Schaft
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
  addPart(root, bigBrg, M.messing, {
    partId: 'big_end_bearing_1',
    label: 'Pleuel-Nadellager unten',
    group: 'Kurbeltrieb',
    pos: [0, 0, tdcZ],
    explode: [-0.025, 0, 0.014],
    k: { t: 'rod', c: 0 }
  });
  const smallBrg = new THREE.TorusGeometry(0.0068, 0.0018, 8, 16).rotateY(Math.PI / 2);
  addPart(root, smallBrg, M.messing, {
    partId: 'small_end_bearing_1',
    label: 'Kolbenbolzen-Nadellager',
    group: 'Kurbeltrieb',
    pos: [0, 0, tdcZ],
    explode: [-0.025, 0, 0.044],
    k: { t: 'rod', c: 0 }
  });

  // =========================================================================
  // 3. GEWÖLBTER 2-TAKT-KOLBEN, KOLBENBOLZEN, CLIPS & 2 KOLBENRINGE
  // =========================================================================
  const pisH = boreR * 2.05;
  const pisCrownTop = boreR * 0.92;
  const makePistonGeo = () => {
    // LatheGeometry (Y-Achse -> rotiert nach Z-Achse) für authentischen gewölbten Kolbenboden + Ringnuten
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
    g.rotateX(Math.PI / 2); // Y -> Z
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
  // 4. SIMSON M541 GEHÄUSEHÄLFTEN, KUPPLUNGSDECKEL & LIMADECKEL (housing: 1)
  // =========================================================================
  const caseShape = makeSimsonCaseShape();
  addPart(root, extrudeYZ(caseShape, 0.044, -0.023, 0.003), M.alu_guss, {
    partId: 'crankcase_left',
    label: 'M541 Motorgehäusehälfte links (Zündseite)',
    group: 'Block',
    housing: true,
    explode: [-0.08, 0, -0.015]
  });
  addPart(root, extrudeYZ(caseShape, 0.044, 0.023, 0.003), M.alu_guss, {
    partId: 'crankcase_right',
    label: 'M541 Motorgehäusehälfte rechts (Kupplungsseite)',
    group: 'Block',
    housing: true,
    explode: [0.08, 0, -0.015]
  });

  // Charakteristischer Simson-Kupplungsdeckel (+X) mit Kupplungsdom, Öleinfüllschraube & Schraubenköpfen
  const makeClutchCoverGeo = () => {
    const base = extrudeYZ(makeClutchCoverShape(), 0.024, 0.058, 0.0045);
    const dome = new THREE.CylinderGeometry(0.036, 0.042, 0.016, 24).rotateZ(Math.PI / 2);
    dome.translate(0.074, -0.068, -0.006);
    const bolts = [];
    for (const [by, bz] of [[0.035, 0.022], [0.032, -0.034], [-0.035, 0.032], [-0.118, 0.022], [-0.122, -0.032], [-0.045, -0.04]]) {
      const b = new THREE.CylinderGeometry(0.004, 0.004, 0.006, 6).rotateZ(Math.PI / 2);
      b.translate(0.072, by, bz);
      bolts.push(b);
    }
    return merge([base, dome, ...bolts]);
  };
  addPart(root, makeClutchCoverGeo(), M.alu_glatt, {
    partId: 'clutch_cover',
    label: 'Simson Kupplungsdeckel (4-Gang)',
    group: 'Block',
    workshopGroup: 'drivetrain',
    housing: true,
    explode: [0.16, 0, 0]
  });
  // Rote/Schwarze Öleinfüllschraube auf Kupplungsdeckel
  addPart(root, new THREE.CylinderGeometry(0.0095, 0.0095, 0.009, 6).rotateZ(Math.PI / 2), M.rot_polrad, {
    partId: 'oil_fill_cap',
    label: 'Öleinfüllschraube (Kupplungsdeckel)',
    group: 'Block',
    pos: [0.083, -0.038, 0.018],
    explode: [0.19, 0, 0]
  });

  // Charakteristischer Simson-Limadeckel (-X) mit rundem Polraddom & Kettenschacht
  const makeLimaCoverGeo = () => {
    const base = extrudeYZ(makeLimaCoverShape(), 0.022, -0.058, 0.004);
    const dome = new THREE.CylinderGeometry(0.043, 0.047, 0.018, 28).rotateZ(Math.PI / 2);
    dome.translate(-0.073, 0, 0);
    return merge([base, dome]);
  };
  addPart(root, makeLimaCoverGeo(), M.alu_glatt, {
    partId: 'alternator_cover',
    label: 'Simson Limadeckel (Zündungsdeckel)',
    group: 'Block',
    workshopGroup: 'ignition',
    housing: true,
    explode: [-0.16, 0, 0]
  });

  // =========================================================================
  // 5. ZÜNDUNG (STATOR + VAPE/SIMSON POLRAD) & PRIMÄRTRIEB / KUPPLUNGSKORB
  // =========================================================================
  // Stator mit 3 Kupfer-Zündspulen (-X)
  const makeStatorGeo = () => {
    const plate = new THREE.CylinderGeometry(0.036, 0.036, 0.005, 24).rotateZ(Math.PI / 2);
    const coils = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      const c = new THREE.BoxGeometry(0.011, 0.015, 0.018);
      c.rotateX(a);
      c.translate(-0.006, Math.cos(a) * 0.023, Math.sin(a) * 0.023);
      coils.push(c);
    }
    return merge([plate, ...coils]);
  };
  addPart(root, makeStatorGeo(), M.kupfer, {
    partId: 'stator',
    label: 'Stator / Grundplatte mit Zündspulen',
    group: 'Zündung',
    workshopGroup: 'ignition',
    pos: [-0.054, 0, 0],
    explode: [-0.1, 0, 0]
  });

  // Rotes Simson/Vape-Polrad mit Nocken, Öffnungen und Flügeln (animiert!)
  const makePolradGeo = () => {
    const rim = new THREE.TorusGeometry(0.037, 0.0055, 10, 28).rotateY(Math.PI / 2);
    const cup = new THREE.CylinderGeometry(0.041, 0.041, 0.021, 28, 1, true).rotateZ(Math.PI / 2);
    const face = new THREE.CylinderGeometry(0.041, 0.041, 0.004, 28).rotateZ(Math.PI / 2);
    face.translate(-0.01, 0, 0);
    const fins = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const fin = new THREE.BoxGeometry(0.005, 0.0035, 0.026);
      fin.rotateX(a);
      fin.translate(-0.012, Math.cos(a) * 0.022, Math.sin(a) * 0.022);
      fins.push(fin);
    }
    return merge([rim, cup, face, ...fins]);
  };
  addPart(root, makePolradGeo(), M.rot_polrad, {
    partId: 'magneto_rotor',
    label: 'Simson / VAPE Polrad (Schwungmagnet)',
    group: 'Zündung',
    workshopGroup: 'ignition',
    pos: [-0.068, 0, 0],
    explode: [-0.13, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, new THREE.CylinderGeometry(0.0085, 0.0085, 0.007, 6).rotateZ(Math.PI / 2), M.chrom, {
    partId: 'magneto_nut',
    label: 'Polradmutter',
    group: 'Zündung',
    workshopGroup: 'ignition',
    pos: [-0.082, 0, 0],
    explode: [-0.155, 0, 0],
    k: { t: 'rot', r: 1 }
  });

  // Primärritzel (20 Zähne) + gegenläufiger Kupplungskorb (65 Zähne-Optik) + Druckplatte (+X)
  addPart(root, makeGearGeo(0.0145, 0.011, 16, 0.006), M.messing, {
    partId: 'primary_gear',
    label: 'Primärritzel (Kurbelwelle)',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [0.056, 0, 0],
    explode: [0.1, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  const makeClutchBasketGeo = () => {
    const gear = makeGearGeo(0.036, 0.011, 32, 0.009);
    const drum = new THREE.CylinderGeometry(0.032, 0.032, 0.016, 24).rotateZ(Math.PI / 2);
    drum.translate(0.009, 0, 0);
    const springs = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const b = new THREE.CylinderGeometry(0.004, 0.004, 0.008, 8).rotateZ(Math.PI / 2);
      b.translate(0.018, Math.cos(a) * 0.017, Math.sin(a) * 0.017);
      springs.push(b);
    }
    return merge([gear, drum, ...springs]);
  };
  addPart(root, makeClutchBasketGeo(), M.stahl, {
    partId: 'clutch_drum',
    label: 'Simson Kupplungskorb & Lamellenpaket',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [0.056, -0.053, -0.004],
    explode: [0.125, 0, 0],
    k: { t: 'rot', r: -0.31 }
  });

  // Kettenritzel hinten auf Abtriebswelle (-X)
  addPart(root, makeGearGeo(0.023, 0.006, 15, 0.007), M.stahl_dunkel, {
    partId: 'drive_sprocket',
    label: 'Kettenritzel (15 Zähne)',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [-0.056, -0.108, -0.006],
    explode: [-0.11, 0, 0],
    k: { t: 'rot', r: -0.26 }
  });

  // Kickstarter & Schalthebel (+X Seite, klassisch Simson)
  const kickCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.082, -0.112, -0.008),
    new THREE.Vector3(0.106, -0.118, -0.008),
    new THREE.Vector3(0.112, -0.158, 0.036),
    new THREE.Vector3(0.132, -0.165, 0.042)
  ]);
  addPart(root, new THREE.TubeGeometry(kickCurve, 18, 0.0048, 10, false), M.chrom, {
    partId: 'kickstarter_arm',
    label: 'Simson Kickstarterhebel',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    explode: [0.21, -0.03, 0]
  });
  const shiftCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.084, -0.095, -0.012),
    new THREE.Vector3(0.105, -0.088, -0.022),
    new THREE.Vector3(0.106, -0.018, -0.036),
    new THREE.Vector3(0.128, -0.018, -0.036)
  ]);
  addPart(root, new THREE.TubeGeometry(shiftCurve, 14, 0.0042, 10, false), M.chrom, {
    partId: 'shift_lever',
    label: 'Fußschalthebel',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    explode: [0.21, 0.02, -0.02]
  });

  // =========================================================================
  // 6. SIMSON KÜHLRIPPEN-ZYLINDER, DICHTUNGEN, STEHBOLZEN & ZYLINDERKOPF
  // =========================================================================
  const cylBaseZ = 0.058;
  const cylTopZ = tdcZ + pisCrownTop + 0.006;
  const cylH = Math.max(0.068, cylTopZ - cylBaseZ);
  const finW = isBB130 ? 0.112 : 0.094;
  const finD = isBB130 ? 0.114 : 0.098;
  const cylMat = isBB130 ? M.alu_schwarz : M.alu_guss;

  // Fußdichtung & Kopfdichtung
  const gasketShape = makeRoundedRectShape(boreR * 2 + 0.028, boreR * 2 + 0.028, 0.008);
  const gHole = new THREE.Path();
  gHole.absarc(0, 0, boreR + 0.001, 0, Math.PI * 2, true);
  gasketShape.holes.push(gHole);
  const gasketGeo = new THREE.ExtrudeGeometry(gasketShape, { depth: 0.0018, bevelEnabled: false });
  addPart(root, gasketGeo, M.dichtung, {
    partId: 'base_gasket_1',
    label: 'Zylinderfußdichtung',
    group: 'Block',
    pos: [0, 0, cylBaseZ],
    explode: [0, 0, 0.05]
  });
  addPart(root, gasketGeo.clone(), M.kupfer, {
    partId: 'head_gasket_1',
    label: 'Zylinderkopfdichtung',
    group: 'Zylinderkopf',
    pos: [0, 0, cylBaseZ + cylH],
    explode: [0, 0, 0.15]
  });

  // Echter Simson-Zylinder mit Grauguss-Laufbuchse, Überströmkanälen, Ansaug-/Auslassflansch & 7-8 abgerundeten Kühlrippen
  const makeCylinderGeo = () => {
    const parts = [];
    // Laufbuchse (hohl via Tube/Cylinder-Wand)
    const outerBarrel = new THREE.CylinderGeometry(boreR + 0.0085, boreR + 0.0085, cylH, 28, 1, true).rotateX(Math.PI / 2);
    outerBarrel.translate(0, 0, cylBaseZ + cylH * 0.5);
    parts.push(outerBarrel);
    // Überströmkanal-Wulste links & rechts
    for (const sx of [-1, 1]) {
      const transfer = new THREE.BoxGeometry(0.014, 0.024, cylH * 0.72);
      transfer.translate(sx * (boreR + 0.008), 0, cylBaseZ + cylH * 0.42);
      parts.push(transfer);
    }
    // Abgerundete Kühlrippen mit charakteristischen Simson-Eckausschnitten
    const nFins = isBB130 ? 8 : 7;
    for (let i = 0; i < nFins; i++) {
      const t = i / (nFins - 1);
      const fz = cylBaseZ + 0.007 + t * (cylH - 0.013);
      const scale = 0.84 + 0.16 * Math.sin(t * Math.PI * 0.85 + 0.15);
      const fShape = makeRoundedRectShape(finW * scale, finD * scale, 0.016);
      const fHole = new THREE.Path();
      fHole.absarc(0, 0, boreR + 0.003, 0, Math.PI * 2, true);
      fShape.holes.push(fHole);
      const fg = new THREE.ExtrudeGeometry(fShape, { depth: 0.0032, bevelEnabled: true, bevelThickness: 0.0005, bevelSize: 0.0005, bevelSegments: 1 });
      fg.translate(0, 0, fz);
      parts.push(fg);
    }
    // Einlassstutzen hinten (-Y) & Auslassstutzen vorne (+Y)
    const inStub = new THREE.CylinderGeometry(0.013, 0.014, 0.028, 16);
    inStub.translate(0, -(finD * 0.5 + 0.005), cylBaseZ + cylH * 0.36);
    parts.push(inStub);
    const outStub = new THREE.CylinderGeometry(0.0155, 0.016, 0.022, 16);
    outStub.translate(0, finD * 0.5 + 0.004, cylBaseZ + cylH * 0.44);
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

  // Charakteristischer gefächerter Simson-Zylinderkopf (fächerförmige Rippen!)
  const headBaseZ = cylBaseZ + cylH + 0.002;
  const makeSimsonHeadGeo = () => {
    const parts = [];
    const dome = new THREE.CylinderGeometry(boreR + 0.01, boreR + 0.018, 0.024, 24).rotateX(Math.PI / 2);
    dome.translate(0, 0, headBaseZ + 0.012);
    parts.push(dome);
    // 3 horizontale Basisrippen
    for (let i = 0; i < 3; i++) {
      const fShape = makeRoundedRectShape(finW * (1.06 - i * 0.06), finD * (1.08 - i * 0.06), 0.018);
      const fg = new THREE.ExtrudeGeometry(fShape, { depth: 0.0032, bevelEnabled: true, bevelThickness: 0.0005, bevelSize: 0.0005, bevelSegments: 1 });
      fg.translate(0, 0, headBaseZ + 0.003 + i * 0.0085);
      parts.push(fg);
    }
    // 7 markante Längs-/Fächerrippen oben auf dem Simson-Kopf!
    for (let i = -3; i <= 3; i++) {
      const xOff = i * (finW * 0.14);
      const hRib = 0.024 - Math.abs(i) * 0.0025;
      const rib = new THREE.BoxGeometry(0.0034, finD * (1.02 - Math.abs(i) * 0.05), hRib);
      rib.translate(xOff, 0, headBaseZ + 0.018 + hRib * 0.45);
      parts.push(rib);
    }
    return merge(parts);
  };
  addPart(root, makeSimsonHeadGeo(), M.alu_glatt, {
    partId: 'cylinder_head_1',
    label: isBB130 ? 'Racing-Zylinderkopf (Fächerrippen)' : 'Simson Zylinderkopf (Fächerrippen)',
    group: 'Zylinderkopf',
    workshopGroup: 'head',
    housing: true,
    explode: [0, 0, 0.18]
  });

  // 4× Stehbolzen + Hutmuttern
  const studPts = [];
  const sOff = boreR + 0.014;
  for (const sx of [-sOff, sOff]) {
    for (const sy of [-sOff, sOff]) {
      const nut = new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 6).rotateX(Math.PI / 2);
      nut.translate(sx, sy, headBaseZ + 0.032);
      studPts.push(nut);
    }
  }
  addPart(root, merge(studPts), M.chrom, {
    partId: 'head_bolts_1',
    label: 'Zylinderkopf-Hutmuttern (4×)',
    group: 'Zylinderkopf',
    workshopGroup: 'head',
    explode: [0, 0, 0.23]
  });

  // Zündkerze + Kerzenstecker schräg oben
  const plugBase = new THREE.CylinderGeometry(0.0072, 0.0072, 0.011, 6).rotateX(Math.PI / 2);
  plugBase.translate(0, 0, 0.005);
  const plugIns = new THREE.CylinderGeometry(0.0052, 0.0056, 0.022, 14).rotateX(Math.PI / 2);
  plugIns.translate(0, 0, 0.02);
  addPart(root, merge([plugBase, plugIns]), M.keramik, {
    partId: 'spark_plug_1',
    label: 'Isolator Spezial Zündkerze (M14-260)',
    group: 'Zündung',
    workshopGroup: 'ignition',
    pos: [0, -0.005, headBaseZ + 0.03],
    rot: [-0.18, 0, 0],
    explode: [0, 0, 0.27]
  });
  const boot = new THREE.CylinderGeometry(0.0082, 0.0075, 0.022, 12).rotateX(Math.PI / 2);
  boot.translate(0, 0, 0.034);
  addPart(root, boot, M.gummi, {
    partId: 'spark_plug_boot_1',
    label: 'Zündkerzenstecker (NGK / Beru)',
    group: 'Zündung',
    workshopGroup: 'ignition',
    pos: [0, -0.005, headBaseZ + 0.03],
    rot: [-0.18, 0, 0],
    explode: [0, 0, 0.31]
  });

  // =========================================================================
  // 7. BVF 16N1 / PWK VERGASER (hinten -Y) + ANIMIERTER SCHIEBER & LUFTFILTER
  // =========================================================================
  const carbY = -(finD * 0.5 + 0.038);
  const carbZ = cylBaseZ + cylH * 0.36;

  // Vergasergehäuse + Schieberdom
  const makeCarbBodyGeo = () => {
    const venturi = new THREE.CylinderGeometry(0.014, 0.014, 0.036, 18);
    const tower = new THREE.CylinderGeometry(0.0125, 0.0135, 0.038, 18).rotateX(Math.PI / 2);
    tower.translate(0, 0, 0.015);
    const flange = makeRoundedRectShape(0.042, 0.028, 0.006);
    const flGeo = new THREE.ExtrudeGeometry(flange, { depth: 0.005, bevelEnabled: false });
    flGeo.rotateX(Math.PI / 2);
    flGeo.translate(0, 0.019, 0);
    return merge([venturi, tower, flGeo]);
  };
  addPart(root, makeCarbBodyGeo(), M.zink, {
    partId: 'carb_body_1',
    label: isBB130 ? 'PWK 30 mm Flachschieber-Vergaser' : 'BVF 16N1-11 Vergaser',
    group: 'Kraftstoff',
    workshopGroup: 'fuel',
    pos: [0, carbY, carbZ],
    explode: [0, -0.11, 0]
  });
  // Schwimmerkammer unten
  const bowl = new THREE.BoxGeometry(0.032, 0.034, 0.028);
  bowl.translate(0, 0, -0.022);
  addPart(root, bowl, M.alu_glatt, {
    partId: 'carb_float_bowl_1',
    label: 'Vergaser-Schwimmerkammer',
    group: 'Kraftstoff',
    workshopGroup: 'fuel',
    pos: [0, carbY, carbZ],
    explode: [0, -0.11, -0.06]
  });
  // Animierter Gasschieber + Düsennadel (bewegt sich bei Gas [W] entlang Z!)
  addPart(root, new THREE.CylinderGeometry(0.0095, 0.0095, 0.024, 16).rotateX(Math.PI / 2), M.messing, {
    partId: 'carb_slide_1',
    label: 'Vergaser-Gasschieber',
    group: 'Kraftstoff',
    workshopGroup: 'fuel',
    pos: [0, carbY, carbZ + 0.014],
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
  // Schieberdeckel + Gaszug-Stellschraube
  const cap = new THREE.CylinderGeometry(0.0135, 0.0135, 0.008, 16).rotateX(Math.PI / 2);
  cap.translate(0, 0, 0.036);
  const adj = new THREE.CylinderGeometry(0.0035, 0.0035, 0.014, 8).rotateX(Math.PI / 2);
  adj.translate(0, 0, 0.045);
  addPart(root, merge([cap, adj]), M.chrom, {
    partId: 'carb_slide_cap_1',
    label: 'Schieberdeckel & Gaszug-Stellschraube',
    group: 'Kraftstoff',
    workshopGroup: 'fuel',
    pos: [0, carbY, carbZ],
    explode: [0, -0.11, 0.14]
  });

  // Sport-Luftfilterpilz hinten am Vergaser (mit air_filter_base_1 für Tuning-Kompatibilität!)
  const fltY = carbY - 0.036;
  addPart(root, new THREE.CylinderGeometry(0.015, 0.016, 0.016, 16), M.gummi, {
    partId: 'air_filter_base_1',
    label: 'Ansauggummi / Filterflansch',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [0, fltY + 0.01, carbZ],
    explode: [0, -0.17, 0]
  });
  addPart(root, new THREE.CylinderGeometry(0.026, 0.021, 0.042, 22), M.filter, {
    partId: 'air_filter_1',
    label: 'Sport-Luftfilter',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [0, fltY - 0.018, carbZ],
    explode: [0, -0.22, 0]
  });
  addPart(root, new THREE.CylinderGeometry(0.022, 0.022, 0.005, 22), M.chrom, {
    partId: 'air_filter_cap_1',
    label: 'Luftfilter-Chromkappe',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [0, fltY - 0.04, carbZ],
    explode: [0, -0.25, 0]
  });

  // =========================================================================
  // 8. SIMSON KRÜMMERMUTTER, GEBOGENER KRÜMMER & RESONANZAUSPUFF (+Y -> Seite)
  // =========================================================================
  const exhZ = cylBaseZ + cylH * 0.44;
  const exhY = finD * 0.5 + 0.014;

  // Gerippte Simson-Krümmermutter
  addPart(root, makeGearGeo(0.02, 0.013, 12, 0.013).rotateZ(Math.PI / 2), M.chrom, {
    partId: 'exhaust_flange_nut',
    label: 'Simson Krümmermutter',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    pos: [0, exhY, exhZ],
    explode: [0, 0.08, 0]
  });

  // Geschwungener Krümmer + mehrkonischer AOA / MTX-Resonanzauspuff
  const headerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, exhY, exhZ),
    new THREE.Vector3(0, exhY + 0.042, exhZ - 0.012),
    new THREE.Vector3(-0.022, exhY + 0.048, 0.018),
    new THREE.Vector3(-0.056, 0.022, -0.048),
    new THREE.Vector3(-0.068, -0.03, -0.054)
  ]);
  const headerTube = new THREE.TubeGeometry(headerCurve, 32, isBB130 ? 0.0155 : 0.0125, 14, false);

  // Mehrkonische Reso-Birne entlang -Y (rechts/unten neben dem Motor)
  const resoProfile = isBB130
    ? [
        new THREE.Vector2(0.0155, 0.0),
        new THREE.Vector2(0.028, 0.045),
        new THREE.Vector2(0.044, 0.105),
        new THREE.Vector2(0.044, 0.145),
        new THREE.Vector2(0.014, 0.215)
      ]
    : [
        new THREE.Vector2(0.0125, 0.0),
        new THREE.Vector2(0.026, 0.055),
        new THREE.Vector2(0.032, 0.095),
        new THREE.Vector2(0.032, 0.185),
        new THREE.Vector2(0.013, 0.225)
      ];
  const resoGeo = new THREE.LatheGeometry(resoProfile, 24);
  // LatheGeometry liegt auf +Y -> wir wollen Ausdehnung entlang -Y
  resoGeo.rotateZ(Math.PI);
  resoGeo.translate(-0.068, -0.03, -0.054);

  addPart(root, merge([headerTube, resoGeo]), isBB130 ? M.abgas : M.chrom, {
    partId: 'expansion_chamber_1',
    label: isBB130 ? 'MTX / BB130 Resonanzauspuff' : 'Simson AOA-Auspuff & Krümmer',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    explode: [-0.06, 0.06, -0.07]
  });

  // Endschalldämpfer hinten am Reso (nahtlos mit Flanschring verbunden)
  const esdGeo = new THREE.CylinderGeometry(isBB130 ? 0.024 : 0.029, isBB130 ? 0.024 : 0.027, 0.095, 20);
  const esdFlange = new THREE.CylinderGeometry(isBB130 ? 0.027 : 0.031, isBB130 ? 0.027 : 0.031, 0.008, 20);
  esdFlange.translate(0, 0.046, 0);
  const tailpipe = new THREE.CylinderGeometry(0.0085, 0.0085, 0.026, 12);
  tailpipe.translate(0, -0.058, 0);
  addPart(root, merge([esdGeo, esdFlange, tailpipe]), isBB130 ? M.alu_glatt : M.chrom, {
    partId: 'silencer_1',
    label: isBB130 ? 'CNC-Alu Endschalldämpfer' : 'Simson Endtüte / Schalldämpfer',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    pos: [-0.068, isBB130 ? -0.282 : -0.288, -0.054],
    explode: [-0.06, -0.08, -0.07]
  });

  return { scene };
}
