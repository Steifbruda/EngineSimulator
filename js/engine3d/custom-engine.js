// Hochdetaillierte prozedurale 3D-Motormodelle für Motorenbauer-Entwürfe und eigene Motoren.
// Folgt exakt der Konvention der 63 GLB-Detailmodelle und von simson-engine.js:
// - root.rotation.x = -Math.PI / 2 (Z-oben im Modellraum, X entlang der Kurbelwelle: -X vorne, +X Schwungrad)
// - identische Materialnamen (PALETTE) und partId-Namen, damit OPTION_TINTS, bolt-ons*.js und EngineModel.pose() nahtlos greifen.
import * as THREE from '../vendor/three/three.module.min.js';
import { mergeGeometries } from '../vendor/three/BufferGeometryUtils.js';

const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);

function normGeo(g) {
  const out = g.index ? g.toNonIndexed() : g.clone();
  if (!out.attributes.normal) out.computeVertexNormals();
  // Alle Attribute außer position/normal/uv bereinigen, damit mergeGeometries nie fehlschlägt
  for (const name of Object.keys(out.attributes)) {
    if (name !== 'position' && name !== 'normal') out.deleteAttribute(name);
  }
  return out;
}

function merge(list) {
  const valid = list.filter(Boolean);
  if (!valid.length) return new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const norm = valid.map(normGeo);
  const merged = mergeGeometries(norm, false);
  for (const g of norm) g.dispose();
  for (const g of valid) g.dispose();
  if (!merged) return new THREE.BoxGeometry(0.01, 0.01, 0.01);
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function makeMats() {
  const m = (name, color, metalness, roughness, extra = {}) => {
    const mat = new THREE.MeshStandardMaterial({ color, metalness, roughness, side: THREE.DoubleSide, ...extra });
    mat.name = name;
    return mat;
  };
  return {
    alu_guss: m('alu_guss', 0xb6bec6, 0.72, 0.46),
    alu_glatt: m('alu_glatt', 0xd6dce2, 0.90, 0.20),
    grauguss: m('grauguss', 0x4b5158, 0.58, 0.70),
    stahl: m('stahl', 0xa2abb4, 0.92, 0.26),
    stahl_dunkel: m('stahl_dunkel', 0x2f343a, 0.80, 0.42),
    chrom: m('alu_glatt', 0xe6eaee, 0.98, 0.10),
    kolben: m('kolben', 0xdfe4e9, 0.88, 0.22),
    abgas: m('abgas', 0x8d8780, 0.82, 0.44),
    messing: m('messing', 0xc9a24b, 0.88, 0.28),
    kupfer: m('kupfer', 0xb8733e, 0.92, 0.30),
    rot: m('rot', 0xc81e1e, 0.62, 0.30),
    dichtung: m('dichtung', 0x24282e, 0.20, 0.75),
    kunststoff: m('kunststoff', 0x1d2025, 0.08, 0.62),
    gummi: m('gummi', 0x15171b, 0.05, 0.78),
    filter: m('filter', 0xc22727, 0.08, 0.88),
    keramik: m('keramik', 0xf1f3f5, 0.05, 0.35),
    blau: m('alu_glatt', 0x2563eb, 0.65, 0.28)
  };
}

function addPart(root, geo, material, {
  partId,
  label,
  group = 'Block',
  workshopGroup = 'internals',
  housing = false,
  pos = [0, 0, 0],
  quat = null,
  rot = null,
  scale = [1, 1, 1],
  explode = [0, 0, 0],
  k = null
} = {}) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = partId;
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (quat) mesh.quaternion.copy(quat);
  else if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.userData = { partId, label, group, workshopGroup, explode };
  if (housing) mesh.userData.housing = 1;
  if (k) mesh.userData.k = k;
  root.add(mesh);
  return mesh;
}

// Echtes Stirnrad in YZ-Ebene (Achse X)
function makeGearGeo(pitchR, thickness, teeth = 24, boreR = 0.008) {
  const outerR = pitchR + (pitchR * Math.PI) / (teeth * 2.1);
  const rootR = Math.max(boreR + 0.002, pitchR - (pitchR * Math.PI) / (teeth * 2.0));
  const shape = new THREE.Shape();
  const step = TAU / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.18;
    const a2 = a0 + step * 0.34;
    const a3 = a0 + step * 0.62;
    const a4 = a0 + step * 0.78;
    if (i === 0) shape.moveTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
    else shape.lineTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
    shape.lineTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
    shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    shape.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
    shape.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
  }
  shape.closePath();
  if (boreR > 0.001) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, Math.min(boreR, rootR * 0.85), 0, TAU, true);
    shape.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -thickness * 0.5);
  g.rotateY(Math.PI / 2);
  return g;
}

// Echte 3D-Schraubenfeder entlang Z (Ursprung = oberes Ende z=0, reicht bis z=-height)
function makeHelicalSpringGeo(radius, height, turns = 4.5, wireR = 0.0018, segs = 40) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = t * turns * TAU;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, -t * height));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, segs, wireR, 6, false);
}

// Identische Kurbeltrieb-Kinematik wie in engine-models.js
function sliderCrank(c, deg) {
  const th = deg * RAD + (c.rk ? 0 : c.T);
  if (c.rk) {
    const ph = Math.asin(Math.max(-0.99, Math.min(0.99, (c.r * Math.sin(th)) / c.Lm)));
    const ky = c.r * Math.sin(th) + c.rk * Math.sin(c.b - ph);
    const kz = c.r * Math.cos(th) + c.rk * Math.cos(c.b - ph);
    const y = ky * Math.cos(c.b) - kz * Math.sin(c.b);
    const z = ky * Math.sin(c.b) + kz * Math.cos(c.b);
    const h = z + Math.sqrt(Math.max(1e-4, c.L * c.L - y * y));
    return [h, Math.atan2(y, h - z)];
  }
  const x = c.r * Math.sin(th) - (c.y0 || 0);
  const z = c.r * Math.cos(th);
  const h = z + Math.sqrt(Math.max(1e-4, c.L * c.L - x * x));
  return [h, Math.atan2(x, h - z)];
}

function makePistonGeo(boreR, compH, skirtH, isDiesel) {
  const crown = new THREE.CylinderGeometry(boreR * 0.96, boreR * 0.95, compH + skirtH * 0.35, 22).rotateX(Math.PI / 2);
  crown.translate(0, 0, (compH - skirtH * 0.35) * 0.5);
  const skirt = new THREE.CylinderGeometry(boreR * 0.92, boreR * 0.90, skirtH * 0.85, 18).rotateX(Math.PI / 2);
  skirt.translate(0, 0, -skirtH * 0.42);
  const pinBossL = new THREE.CylinderGeometry(boreR * 0.32, boreR * 0.32, boreR * 0.28, 12).rotateZ(Math.PI / 2);
  pinBossL.translate(-boreR * 0.58, 0, 0);
  const pinBossR = pinBossL.clone();
  pinBossR.translate(boreR * 1.16, 0, 0);
  const geos = [crown, skirt, pinBossL, pinBossR];
  if (isDiesel) {
    // Sichtbare Omega-Mulde durch erhöhten Randring
    const rim = new THREE.TorusGeometry(boreR * 0.72, boreR * 0.14, 8, 20);
    rim.translate(0, 0, compH - boreR * 0.06);
    geos.push(rim);
  }
  return merge(geos);
}

function makeConrodGeo(rodM, boreR) {
  const beamW = Math.max(0.008, boreR * 0.28);
  const beamT = Math.max(0.006, boreR * 0.20);
  const smallEnd = new THREE.CylinderGeometry(beamW * 0.88, beamW * 0.88, beamT * 1.15, 16).rotateZ(Math.PI / 2);
  const bigEnd = new THREE.CylinderGeometry(beamW * 1.45, beamW * 1.45, beamT * 1.35, 18).rotateZ(Math.PI / 2);
  bigEnd.translate(0, 0, -rodM);
  const shaft = new THREE.BoxGeometry(beamT * 0.65, beamW * 0.92, Math.max(0.01, rodM - beamW * 1.8));
  shaft.translate(0, 0, -rodM * 0.5);
  const ribF = new THREE.BoxGeometry(beamT * 1.1, beamW * 0.24, Math.max(0.01, rodM - beamW * 2.0));
  ribF.translate(0, beamW * 0.42, -rodM * 0.5);
  const ribB = ribF.clone();
  ribB.translate(0, -beamW * 0.84, 0);
  return merge([smallEnd, bigEnd, shaft, ribF, ribB]);
}

function makeValveGeo(headR, stemLen) {
  const head = new THREE.ConeGeometry(headR, headR * 0.45, 14).rotateX(Math.PI / 2);
  head.translate(0, 0, headR * 0.22);
  const stem = new THREE.CylinderGeometry(headR * 0.2, headR * 0.2, stemLen, 8).rotateX(Math.PI / 2);
  stem.translate(0, 0, stemLen * 0.5 + headR * 0.25);
  return merge([head, stem]);
}

function makeCamshaftGeo(length, baseR, lobeXs, phaseOff = 0) {
  const bar = new THREE.CylinderGeometry(baseR, baseR, length, 14).rotateZ(Math.PI / 2);
  const geos = [bar];
  lobeXs.forEach((lx, idx) => {
    const a = phaseOff + idx * 1.65;
    const lobe = new THREE.CylinderGeometry(baseR * 1.55, baseR * 1.55, Math.min(0.016, length / Math.max(4, lobeXs.length * 4)), 14).rotateZ(Math.PI / 2);
    lobe.scale(1, 0.82, 1.38);
    lobe.translate(0, 0, baseR * 0.48);
    lobe.rotateX(a);
    lobe.translate(lx, 0, 0);
    geos.push(lobe);
  });
  return merge(geos);
}

function makeTurboScrollGeo(r, width, mat) {
  // Realistische Schneckengehäuse-Form
  const outer = new THREE.TorusGeometry(r * 0.72, r * 0.34, 12, 26).rotateY(Math.PI / 2);
  const flange = new THREE.CylinderGeometry(r * 0.42, r * 0.42, width * 0.4, 16).rotateZ(Math.PI / 2);
  flange.translate(width * 0.35, 0, 0);
  const inlet = new THREE.CylinderGeometry(r * 0.46, r * 0.40, r * 0.65, 16).rotateZ(Math.PI / 2);
  inlet.translate(width * 0.55, 0, 0);
  return { geo: merge([outer, flange, inlet]), mat };
}

function makeImpellerGeo(r, blades = 9) {
  const hub = new THREE.CylinderGeometry(r * 0.14, r * 0.28, r * 0.36, 14).rotateZ(Math.PI / 2);
  const geos = [hub];
  for (let i = 0; i < blades; i++) {
    const b = new THREE.BoxGeometry(r * 0.26, r * 0.42, r * 0.045);
    b.translate(0, r * 0.34, 0);
    b.rotateY(0.42);
    b.rotateX((i / blades) * TAU);
    geos.push(b);
  }
  return merge(geos);
}

function addAccessoryDrive(root, M, frontX, crankY, crankZ, k) {
  const crR = 0.058 * k;
  const wpY = crankY + 0.06 * k;
  const wpZ = crankZ + 0.115 * k;
  const wpR = 0.042 * k;
  const altY = crankY - 0.135 * k;
  const altZ = crankZ + 0.075 * k;
  const altR = 0.028 * k;

  addPart(root, new THREE.CylinderGeometry(crR, crR, 0.026 * k, 24).rotateZ(Math.PI / 2), M.stahl_dunkel, {
    partId: 'crank_pulley',
    label: 'Kurbelwellen-Riemenscheibe',
    group: 'Kurbeltrieb',
    pos: [frontX, crankY, crankZ],
    explode: [-0.08, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, new THREE.CylinderGeometry(wpR * 1.1, wpR * 1.2, 0.055 * k, 18).rotateZ(Math.PI / 2), M.alu_guss, {
    partId: 'water_pump_housing',
    label: 'Wasserpumpe',
    group: 'Kühlung',
    workshopGroup: 'coolingOil',
    pos: [frontX + 0.04 * k, wpY, wpZ],
    explode: [-0.06, 0.04, 0.04]
  });
  addPart(root, new THREE.CylinderGeometry(wpR, wpR, 0.022 * k, 20).rotateZ(Math.PI / 2), M.stahl_dunkel, {
    partId: 'water_pump_pulley',
    label: 'Wasserpumpen-Riemenscheibe',
    group: 'Kühlung',
    workshopGroup: 'coolingOil',
    pos: [frontX, wpY, wpZ],
    explode: [-0.09, 0.04, 0.04],
    k: { t: 'rot', r: 1.33 }
  });
  addPart(root, new THREE.CylinderGeometry(0.052 * k, 0.052 * k, 0.095 * k, 18).rotateZ(Math.PI / 2), M.alu_guss, {
    partId: 'alternator_housing',
    label: 'Lichtmaschine (Generator)',
    group: 'Elektrik',
    workshopGroup: 'coolingOil',
    pos: [frontX + 0.06 * k, altY, altZ],
    explode: [-0.05, -0.08, 0.04]
  });
  addPart(root, new THREE.CylinderGeometry(altR, altR, 0.022 * k, 16).rotateZ(Math.PI / 2), M.stahl, {
    partId: 'alternator_pulley',
    label: 'Generator-Riemenscheibe',
    group: 'Elektrik',
    workshopGroup: 'coolingOil',
    pos: [frontX, altY, altZ],
    explode: [-0.09, -0.08, 0.04],
    k: { t: 'rot', r: 2 }
  });

  // Keilrippenriemen-Schleife
  const beltPts = [
    new THREE.Vector3(frontX, crankY, crankZ - crR),
    new THREE.Vector3(frontX, altY - altR, altZ),
    new THREE.Vector3(frontX, altY, altZ + altR),
    new THREE.Vector3(frontX, wpY, wpZ + wpR),
    new THREE.Vector3(frontX, wpY + wpR, wpZ),
    new THREE.Vector3(frontX, crankY + crR, crankZ)
  ];
  const beltCurve = new THREE.CatmullRomCurve3(beltPts, true, 'centripetal');
  addPart(root, new THREE.TubeGeometry(beltCurve, 44, 0.0055 * k, 6, true), M.gummi, {
    partId: 'accessory_belt',
    label: 'Keilrippenriemen',
    group: 'Kühlung',
    workshopGroup: 'coolingOil',
    explode: [-0.11, 0, 0]
  });
}

function addFlywheelClutchStarter(root, M, rearX, crankY, crankZ, fwR, k) {
  const fw = new THREE.CylinderGeometry(fwR, fwR, 0.022 * k, 32).rotateZ(Math.PI / 2);
  addPart(root, fw, M.stahl_dunkel, {
    partId: 'flywheel',
    label: 'Schwungrad',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [rearX, crankY, crankZ],
    explode: [0.11, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, makeGearGeo(fwR * 1.02, 0.012 * k, 40, fwR * 0.9), M.messing, {
    partId: 'ring_gear',
    label: 'Anlasser-Zahnkranz',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [rearX - 0.006 * k, crankY, crankZ],
    explode: [0.10, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, new THREE.CylinderGeometry(fwR * 0.80, fwR * 0.80, 0.009 * k, 28).rotateZ(Math.PI / 2), M.kupfer, {
    partId: 'clutch_disc',
    label: 'Kupplungsscheibe',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [rearX + 0.017 * k, crankY, crankZ],
    explode: [0.16, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, new THREE.CylinderGeometry(fwR * 0.84, fwR * 0.82, 0.024 * k, 28).rotateZ(Math.PI / 2), M.stahl, {
    partId: 'pressure_plate',
    label: 'Kupplungs-Druckplatte',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [rearX + 0.032 * k, crankY, crankZ],
    explode: [0.21, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  // Anlasser + einrückendes Ritzel
  const stY = crankY - fwR * 0.92;
  const stZ = crankZ - fwR * 0.32;
  addPart(root, new THREE.CylinderGeometry(0.032 * k, 0.032 * k, 0.13 * k, 16).rotateZ(Math.PI / 2), M.stahl_dunkel, {
    partId: 'starter_motor',
    label: 'Anlasser (Starter)',
    group: 'Elektrik',
    workshopGroup: 'drivetrain',
    pos: [rearX - 0.105 * k, stY, stZ],
    explode: [-0.04, -0.08, -0.04]
  });
  addPart(root, makeGearGeo(0.019 * k, 0.018 * k, 11, 0.005 * k), M.stahl, {
    partId: 'starter_pinion',
    label: 'Anlasser-Ritzel (animiert)',
    group: 'Elektrik',
    workshopGroup: 'drivetrain',
    pos: [rearX - 0.032 * k, stY, stZ],
    explode: [0.06, -0.08, -0.04],
    k: { t: 'starter', l: 0.017 * k, r: 6 }
  });
}

function addForcedInduction(root, M, { isTurbo, isSuper, isTwin, isDiesel, isMultiBank, coreBox, intakePt, exhaustPt, frontX, crankY, crankZ, k }) {
  if (isSuper) {
    const scLen = Math.max(0.18, (coreBox.max.x - coreBox.min.x) * 0.68);
    const scW = 0.135 * k;
    const scH = 0.095 * k;
    const scCenter = new THREE.Vector3(
      (coreBox.min.x + coreBox.max.x) * 0.5,
      crankY,
      coreBox.max.z + (isMultiBank ? 0.08 * k : 0.14 * k)
    );
    const scHousing = new THREE.BoxGeometry(scLen, scW, scH);
    const scSnout = new THREE.CylinderGeometry(0.026 * k, 0.032 * k, Math.max(0.06, scCenter.x - scLen * 0.5 - frontX), 16).rotateZ(Math.PI / 2);
    scSnout.translate(-(scLen * 0.5 + Math.max(0.06, scCenter.x - scLen * 0.5 - frontX) * 0.5), 0, 0);
    addPart(root, merge([scHousing, scSnout]), M.alu_glatt, {
      partId: 'supercharger_housing',
      label: 'Kompressor-Gehäuse (Schraubenlader)',
      group: 'Aufladung',
      workshopGroup: 'supercharger',
      housing: true,
      pos: [scCenter.x, scCenter.y, scCenter.z],
      explode: [0, 0, 0.18]
    });
    for (let rIdx = 0; rIdx < 2; rIdx++) {
      const sgn = rIdx === 0 ? -1 : 1;
      const rr = 0.024 * k;
      const rotorGeo = merge([
        new THREE.CylinderGeometry(rr, rr, scLen * 0.86, 12).rotateZ(Math.PI / 2),
        new THREE.BoxGeometry(scLen * 0.84, rr * 2.15, rr * 0.46),
        new THREE.BoxGeometry(scLen * 0.84, rr * 0.46, rr * 2.15)
      ]);
      addPart(root, rotorGeo, M.alu_guss, {
        partId: `supercharger_rotor_${rIdx + 1}`,
        label: `Kompressor-Rotor ${rIdx + 1}`,
        group: 'Aufladung',
        workshopGroup: 'supercharger',
        pos: [scCenter.x, scCenter.y + sgn * rr * 1.05, scCenter.z],
        explode: [0, sgn * 0.04, 0.22],
        k: { t: 'rot', r: sgn * 2 }
      });
    }
    const pX = frontX - 0.008 * k;
    addPart(root, new THREE.CylinderGeometry(0.036 * k, 0.036 * k, 0.024 * k, 22).rotateZ(Math.PI / 2), M.stahl_dunkel, {
      partId: 'supercharger_pulley',
      label: 'Kompressor-Riemenscheibe',
      group: 'Aufladung',
      workshopGroup: 'supercharger',
      pos: [pX, scCenter.y, scCenter.z],
      explode: [-0.08, 0, 0.18],
      k: { t: 'rot', r: 2 }
    });
    const bLen = Math.hypot(scCenter.y - crankY, scCenter.z - crankZ);
    const bMidY = (scCenter.y + crankY) * 0.5;
    const bMidZ = (scCenter.z + crankZ) * 0.5;
    const bAng = Math.atan2(scCenter.y - crankY, scCenter.z - crankZ);
    for (const sgn of [-1, 1]) {
      const strip = new THREE.BoxGeometry(0.012 * k, 0.004 * k, bLen);
      strip.translate(0, sgn * 0.036 * k, 0);
      strip.rotateX(-bAng);
      addPart(root, strip, M.gummi, {
        partId: `supercharger_belt_${sgn > 0 ? 1 : 2}`,
        label: 'Kompressor-Antriebsriemen',
        group: 'Aufladung',
        workshopGroup: 'supercharger',
        pos: [pX, bMidY, bMidZ],
        explode: [-0.11, 0, 0.08]
      });
    }
  }

  if (isTurbo) {
    const count = isTwin ? 2 : 1;
    const tr = 0.056 * k * (isTwin ? 0.86 : 1.0);
    const icCenter = new THREE.Vector3(frontX - 0.11 * k, crankY, coreBox.min.z + 0.095 * k);
    const icW = Math.max(0.28, (coreBox.max.y - coreBox.min.y) * 1.15);
    const icH = 0.16 * k;

    // Front-Ladeluftkühler (FMIC)
    addPart(root, new THREE.BoxGeometry(0.052 * k, icW, icH), M.alu_guss, {
      partId: 'intercooler_core',
      label: 'Ladeluftkühler (FMIC)',
      group: 'Ladeluft',
      workshopGroup: 'intercooling',
      pos: [icCenter.x, icCenter.y, icCenter.z],
      explode: [-0.18, 0, 0]
    });
    for (const [side, name] of [[-1, 'left'], [1, 'right']]) {
      addPart(root, new THREE.BoxGeometry(0.058 * k, 0.048 * k, icH * 1.06), M.alu_glatt, {
        partId: `intercooler_tank_${name}`,
        label: 'Ladeluftkühler-Endkasten',
        group: 'Ladeluft',
        workshopGroup: 'intercooling',
        pos: [icCenter.x, icCenter.y + side * (icW * 0.5 + 0.024 * k), icCenter.z],
        explode: [-0.18, side * 0.05, 0]
      });
    }

    for (let i = 0; i < count; i++) {
      const sf = count > 1 ? `_${i + 1}` : '';
      const sideSign = count > 1 ? (i === 0 ? -1 : 1) : 1;
      const tPos = count > 1
        ? new THREE.Vector3(exhaustPt.x, crankY + sideSign * (Math.abs(exhaustPt.y - crankY) + 0.065 * k), exhaustPt.z)
        : new THREE.Vector3(exhaustPt.x, exhaustPt.y + 0.065 * k, exhaustPt.z);

      const hot = makeTurboScrollGeo(tr, tr * 0.72, M.abgas);
      addPart(root, hot.geo, hot.mat, {
        partId: `turbine_housing${sf}`,
        label: `Turbinengehäuse${count > 1 ? ` ${i + 1}` : ''}`,
        group: 'Abgas',
        workshopGroup: 'turbo',
        housing: true,
        pos: [tPos.x - tr * 0.34, tPos.y, tPos.z],
        explode: [0.06, sideSign * 0.14, 0.02]
      });
      addPart(root, new THREE.CylinderGeometry(tr * 0.30, tr * 0.30, tr * 0.65, 16).rotateZ(Math.PI / 2), M.stahl_dunkel, {
        partId: `turbo_center_housing${sf}`,
        label: `Lagergehäuse (CHRA)${count > 1 ? ` ${i + 1}` : ''}`,
        group: 'Aufladung',
        workshopGroup: 'turbo',
        pos: [tPos.x, tPos.y, tPos.z],
        explode: [0.06, sideSign * 0.14, 0.02]
      });
      const cold = makeTurboScrollGeo(tr, tr * 0.72, M.alu_glatt);
      addPart(root, cold.geo, cold.mat, {
        partId: `compressor_housing${sf}`,
        label: `Verdichtergehäuse${count > 1 ? ` ${i + 1}` : ''}`,
        group: 'Aufladung',
        workshopGroup: 'turbo',
        housing: true,
        pos: [tPos.x + tr * 0.34, tPos.y, tPos.z],
        explode: [0.08, sideSign * 0.16, 0.02]
      });

      // Rotierende Läufergruppe (Turbinenrad, Welle, Verdichterrad)
      addPart(root, makeImpellerGeo(tr * 0.62, 9), M.abgas, {
        partId: `turbine_wheel${sf}`,
        label: `Turbinenrad${count > 1 ? ` ${i + 1}` : ''}`,
        group: 'Abgas',
        workshopGroup: 'turbo',
        pos: [tPos.x - tr * 0.42, tPos.y, tPos.z],
        explode: [0.02, sideSign * 0.16, 0.02],
        k: { t: 'spin', a: 'X' }
      });
      addPart(root, new THREE.CylinderGeometry(tr * 0.10, tr * 0.10, tr * 0.96, 10).rotateZ(Math.PI / 2), M.stahl, {
        partId: `turbo_shaft${sf}`,
        label: `Turbolader-Welle${count > 1 ? ` ${i + 1}` : ''}`,
        group: 'Aufladung',
        workshopGroup: 'turbo',
        pos: [tPos.x, tPos.y, tPos.z],
        explode: [0.06, sideSign * 0.15, 0.02],
        k: { t: 'spin', a: 'X' }
      });
      addPart(root, makeImpellerGeo(tr * 0.60, 10), M.chrom, {
        partId: `compressor_wheel${sf}`,
        label: `Verdichterrad (Billet)${count > 1 ? ` ${i + 1}` : ''}`,
        group: 'Aufladung',
        workshopGroup: 'turbo',
        pos: [tPos.x + tr * 0.44, tPos.y, tPos.z],
        explode: [0.10, sideSign * 0.18, 0.02],
        k: { t: 'spin', a: 'X' }
      });

      if (isDiesel) {
        addPart(root, makeGearGeo(tr * 0.56, 0.008 * k, 12, tr * 0.25), M.messing, {
          partId: `vtg_vanes${sf}`,
          label: `VTG-Leitschaufeln${count > 1 ? ` ${i + 1}` : ''} (animiert)`,
          group: 'Aufladung',
          workshopGroup: 'turbo',
          pos: [tPos.x - tr * 0.26, tPos.y, tPos.z],
          explode: [0.04, sideSign * 0.16, 0.02],
          k: { t: 'vtg' }
        });
      }

      // Ladeluftrohre heiß -> LLK
      const hotPts = [
        new THREE.Vector3(tPos.x + tr * 0.34, tPos.y, tPos.z + tr * 0.72),
        new THREE.Vector3(tPos.x * 0.4 + icCenter.x * 0.6, tPos.y, icCenter.z + icH * 0.55),
        new THREE.Vector3(icCenter.x + 0.02, icCenter.y + sideSign * (icW * 0.5 + 0.024 * k), icCenter.z + icH * 0.15)
      ];
      addPart(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hotPts), 22, 0.022 * k, 10, false), M.alu_glatt, {
        partId: `charge_pipe_hot${sf}`,
        label: 'Ladeluftrohr (heiß)',
        group: 'Ladeluft',
        workshopGroup: 'intercooling',
        explode: [-0.08, sideSign * 0.1, 0.06]
      });
    }

    // Ladeluftrohr kalt: LLK -> Drosselklappe / Ansaugung
    const coldSide = count > 1 ? -1 : -1;
    const coldPts = [
      new THREE.Vector3(icCenter.x + 0.02, icCenter.y + coldSide * (icW * 0.5 + 0.024 * k), icCenter.z + icH * 0.15),
      new THREE.Vector3(icCenter.x * 0.5 + intakePt.x * 0.5, icCenter.y + coldSide * (icW * 0.5), intakePt.z + 0.02),
      intakePt.clone()
    ];
    addPart(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coldPts), 22, 0.022 * k, 10, false), M.alu_glatt, {
      partId: 'charge_pipe_cold',
      label: 'Ladeluftrohr (kalt)',
      group: 'Ladeluft',
      workshopGroup: 'intercooling',
      explode: [-0.08, -0.08, 0.08]
    });
  }
}

// =========================================================================
// REIHEN-, V-, W- UND BOXER-MOTOREN (2-Takt & 4-Takt, Otto & Diesel)
// =========================================================================
function buildReciprocatingCustom(root, M, preset, parts) {
  const isTwoStroke = Boolean(preset.isTwoStroke);
  const isDiesel = preset.fuelType === 'diesel';
  const isW = Boolean(preset.isWEngine || preset.category === 'W-Motor' || preset._uiArch === 'w');
  const isV = preset.type === 'v';
  const isBoxer = preset.type === 'boxer';
  const isMultiBank = isV || isBoxer || isW;
  const cylCount = Math.max(1, Math.min(16, Math.round(preset.cylinders || 4)));
  const boreMm = Math.max(30, Number(preset.boreMm) || 86);
  const strokeMm = Math.max(30, Number(preset.strokeMm) || 86);
  const rMm = strokeMm * 0.5;
  const rodMm = Math.max(rMm * 1.4, Number(preset.rodLengthMm) || 144);
  const boreR = boreMm * 0.0005;
  const rM = rMm * 0.001;
  const rodM = rodMm * 0.001;
  const compH = Math.max(0.012, boreR * 0.58);
  const skirtH = Math.max(0.016, boreR * 0.72);
  const deckDist = rM + rodM + compH + 0.006;
  const cycle = isTwoStroke ? 360 : 720;
  const halfBankRad = ((isBoxer ? 180 : Math.max(15, Math.min(180, preset.bankAngleDeg || 90))) * 0.5) * RAD;
  const spacing = boreR * 2.48;
  const k = THREE.MathUtils.clamp((boreR * 2) / 0.086, 0.52, 1.65);

  const bankOf = [];
  const perBank = isMultiBank ? Math.ceil(cylCount / 2) : cylCount;
  for (let i = 0; i < cylCount; i++) {
    if (!isMultiBank) bankOf.push(0);
    else if (Array.isArray(preset.bankIndices) && preset.bankIndices[i] !== undefined) bankOf.push(preset.bankIndices[i] ? 1 : 0);
    else bankOf.push(i < perBank ? 0 : 1);
  }
  const bankPosCounter = [0, 0];
  const cylCoords = [];
  const metaCyl = [];
  let minX = Infinity, maxX = -Infinity;

  for (let i = 0; i < cylCount; i++) {
    const bankIdx = bankOf[i];
    const bankPosIdx = isMultiBank ? bankPosCounter[bankIdx]++ : i;
    const bankMax = isMultiBank ? Math.max(bankOf.filter((b) => b === 0).length, bankOf.filter((b) => b === 1).length, 1) : cylCount;
    const totalLen = (bankMax - 1) * spacing;
    let x = bankPosIdx * spacing - totalLen * 0.5 + (bankIdx === 1 ? spacing * 0.14 : 0);
    let b = 0;
    let y0Mm = 0;
    if (isW) {
      const sub = bankPosIdx % 2 === 0 ? -0.16 : 0.16;
      b = (bankIdx === 0 ? -halfBankRad : halfBankRad) + sub;
      y0Mm = (bankPosIdx % 2 === 0 ? -1 : 1) * boreMm * 0.12;
    } else if (isV || isBoxer) {
      b = bankIdx === 0 ? -halfBankRad : halfBankRad;
    }
    const fire = Array.isArray(preset.firingOffsetsDeg) && preset.firingOffsetsDeg[i] !== undefined
      ? preset.firingOffsetsDeg[i]
      : (i * cycle) / cylCount;
    const T = ((-fire * RAD) % TAU + TAU) % TAU;
    const c = { T, b, y0: y0Mm, r: rMm, L: rodMm, fire };
    metaCyl.push(c);
    cylCoords.push({ i, x, b, bankIdx, bankPosIdx, c });
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
  }

  root.userData.meta = { cycle, cyl: metaCyl };

  const frontX = minX - boreR * 1.95;
  const rearX = maxX + boreR * 1.95;
  const blockLen = (maxX - minX) + boreR * 3.1;
  const blockCenterX = (minX + maxX) * 0.5;

  // 1. Kurbelwelle (Welle, Wangen, Gegengewichte, Hubzapfen)
  const crankGeos = [];
  const mainR = Math.max(0.012, boreR * 0.52);
  const crankBar = new THREE.CylinderGeometry(mainR * 0.72, mainR * 0.72, (rearX - frontX) + 0.04 * k, 18).rotateZ(Math.PI / 2);
  crankBar.translate((frontX + rearX) * 0.5, 0, 0);
  crankGeos.push(crankBar);

  for (const { x, b, c } of cylCoords) {
    const pinAng = c.T + b;
    const pinY = Math.sin(pinAng) * rM;
    const pinZ = Math.cos(pinAng) * rM;
    const pin = new THREE.CylinderGeometry(mainR * 0.68, mainR * 0.68, boreR * 0.42, 16).rotateZ(Math.PI / 2);
    pin.translate(x, pinY, pinZ);
    crankGeos.push(pin);

    for (const sgn of [-1, 1]) {
      const web = new THREE.BoxGeometry(boreR * 0.19, boreR * 0.76, rM * 1.45);
      web.translate(0, 0, rM * 0.25);
      web.rotateX(-pinAng);
      web.translate(x + sgn * boreR * 0.28, 0, 0);
      crankGeos.push(web);
      const cw = new THREE.CylinderGeometry(rM * 1.05, rM * 1.05, boreR * 0.18, 16, 1, false, Math.PI * 0.5, Math.PI).rotateZ(Math.PI / 2);
      cw.rotateX(-pinAng + Math.PI);
      cw.translate(x + sgn * boreR * 0.28, 0, 0);
      crankGeos.push(cw);
    }
  }
  addPart(root, merge(crankGeos), M.stahl, {
    partId: 'crankshaft',
    label: 'Kurbelwelle & Gegengewichte',
    group: 'Kurbeltrieb',
    explode: [0, 0, -0.09],
    k: { t: 'rot', r: 1 }
  });

  // 2. Motorblock & Ölwanne
  if (isTwoStroke) {
    const caseGeo = new THREE.CylinderGeometry(rM * 1.6 + 0.025 * k, rM * 1.6 + 0.025 * k, blockLen, 24).rotateZ(Math.PI / 2);
    addPart(root, caseGeo, M.alu_guss, {
      partId: 'crankcase',
      label: 'Kurbelgehäuse (2-Takt)',
      group: 'Block',
      housing: true,
      pos: [blockCenterX, 0, 0],
      explode: [0, 0, -0.04]
    });
  } else {
    const blockW = isBoxer ? boreR * 3.1 : isMultiBank ? Math.sin(halfBankRad) * deckDist * 1.45 + boreR * 2.2 : boreR * 2.65;
    const blockH = isBoxer ? boreR * 2.3 : deckDist * Math.cos(halfBankRad * (isMultiBank ? 0.85 : 0)) + 0.02 * k;
    const blkZ = isBoxer ? 0 : blockH * 0.36;
    const blk = new THREE.BoxGeometry(blockLen, blockW, blockH);
    addPart(root, blk, isDiesel ? M.grauguss : M.alu_guss, {
      partId: 'engine_block',
      label: 'Motorblock',
      group: 'Block',
      housing: true,
      pos: [blockCenterX, 0, blkZ],
      explode: [0, 0, -0.03]
    });
    const panH = Math.max(0.055, rM * 1.45);
    const panGeo = new THREE.BoxGeometry(blockLen * 0.96, blockW * 0.92, panH);
    addPart(root, panGeo, M.stahl_dunkel, {
      partId: 'oil_pan',
      label: 'Ölwanne',
      group: 'Schmierung',
      workshopGroup: 'coolingOil',
      pos: [blockCenterX, 0, -rM * 1.5 - panH * 0.45],
      explode: [0, 0, -0.18]
    });
    const oilFilterPos = [blockCenterX - blockLen * 0.18, blockW * 0.5 + 0.028 * k, 0.01];
    addPart(root, new THREE.CylinderGeometry(0.036 * k, 0.036 * k, 0.075 * k, 18).rotateX(Math.PI / 2), M.blau, {
      partId: 'oil_filter',
      label: 'Ölfilter',
      group: 'Schmierung',
      workshopGroup: 'coolingOil',
      pos: oilFilterPos,
      explode: [0, 0.10, -0.06]
    });
  }

  // 3. Kolben, Pleuel, Laufbuchsen, Ventile, Federn, Kerzen/Injektoren
  const pistonGeoShared = makePistonGeo(boreR, compH, skirtH, isDiesel);
  const conrodGeoShared = makeConrodGeo(rodM, boreR);
  const valveInGeo = makeValveGeo(boreR * 0.30, boreR * 1.15);
  const valveExGeo = makeValveGeo(boreR * 0.25, boreR * 1.15);
  const springGeo = makeHelicalSpringGeo(boreR * 0.18, boreR * 0.85, 4.5, Math.max(0.0014, boreR * 0.04), 34);
  const retainerGeo = new THREE.CylinderGeometry(boreR * 0.20, boreR * 0.17, boreR * 0.09, 14).rotateX(Math.PI / 2);

  for (const { i, x, b, c } of cylCoords) {
    const idx = i + 1;
    const [h0, ph0] = sliderCrank(c, 0);
    const pinY = Math.sin(b) * h0 * 0.001;
    const pinZ = Math.cos(b) * h0 * 0.001;
    const qBank = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -b);
    const qRod = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -b + ph0);
    const exBank = [0, Math.sin(b) * 0.08, Math.cos(b) * 0.08];

    // Laufbuchse bzw. verrippter 2T-Zylinder
    const linerZ = (rM + rodM) * 0.62;
    const linerH = rM * 2.15 + compH + skirtH * 0.5;
    if (isTwoStroke) {
      const fins = [new THREE.CylinderGeometry(boreR * 1.24, boreR * 1.20, linerH, 20).rotateX(Math.PI / 2)];
      for (let f = 0; f < 6; f++) {
        const fz = -linerH * 0.42 + (f / 5) * linerH * 0.84;
        const fin = new THREE.BoxGeometry(boreR * 3.1, boreR * 3.1, 0.0035 * k);
        fin.translate(0, 0, fz);
        fins.push(fin);
      }
      addPart(root, merge(fins), M.alu_guss, {
        partId: `cylinder_${idx}`,
        label: `Zylinder ${idx} (2-Takt verrippt)`,
        group: 'Block',
        housing: true,
        pos: [x, Math.sin(b) * linerZ, Math.cos(b) * linerZ],
        quat: qBank,
        explode: exBank
      });
    } else {
      addPart(root, new THREE.CylinderGeometry(boreR * 1.03, boreR * 1.03, linerH, 22, 1, true).rotateX(Math.PI / 2), M.grauguss, {
        partId: `cylinder_liner_${idx}`,
        label: `Zylinderlaufbuchse ${idx}`,
        group: 'Block',
        housing: true,
        pos: [x, Math.sin(b) * linerZ, Math.cos(b) * linerZ],
        quat: qBank,
        explode: exBank
      });
    }

    // Kolben & Pleuel (exakt auf sliderCrank(c, 0) gepivoted)
    addPart(root, pistonGeoShared.clone(), M.kolben, {
      partId: `piston_${idx}`,
      label: `${isDiesel ? 'Diesel-Muldenkolben' : 'Kolben'} ${idx}`,
      group: 'Kurbeltrieb',
      pos: [x, pinY, pinZ],
      quat: qBank,
      explode: [0, Math.sin(b) * 0.06, Math.cos(b) * 0.06],
      k: { t: 'pis', c: i }
    });
    addPart(root, conrodGeoShared.clone(), M.stahl, {
      partId: `conrod_${idx}`,
      label: `Pleuel ${idx}`,
      group: 'Kurbeltrieb',
      pos: [x, pinY, pinZ],
      quat: qRod,
      explode: [0, Math.sin(b) * 0.03, Math.cos(b) * 0.03],
      k: { t: 'rod', c: i }
    });

    const headPt = (dist, offY = 0, offX = 0) => [
      x + offX,
      Math.sin(b) * dist + Math.cos(b) * offY,
      Math.cos(b) * dist - Math.sin(b) * offY
    ];

    if (isTwoStroke) {
      // Verrippter 2T-Kopf + Kerze + Membran + Vergaser + Reso-Birne
      const hFins = [new THREE.CylinderGeometry(boreR * 1.15, boreR * 1.25, boreR * 0.6, 20).rotateX(Math.PI / 2)];
      for (let f = 0; f < 4; f++) {
        const fin = new THREE.BoxGeometry(boreR * 3.0, boreR * 3.0, 0.003 * k);
        fin.translate(0, 0, -boreR * 0.16 + f * boreR * 0.15);
        hFins.push(fin);
      }
      addPart(root, merge(hFins), M.alu_guss, {
        partId: `cylinder_head_${idx}`,
        label: `Zylinderkopf ${idx}`,
        group: 'Zylinderkopf',
        housing: true,
        pos: headPt(deckDist + boreR * 0.3),
        quat: qBank,
        explode: [0, Math.sin(b) * 0.16, Math.cos(b) * 0.16]
      });
      addPart(root, new THREE.CylinderGeometry(0.008 * k, 0.008 * k, 0.042 * k, 10).rotateX(Math.PI / 2), M.keramik, {
        partId: `spark_plug_body_${idx}`,
        label: `Zündkerze ${idx}`,
        group: 'Zündung',
        workshopGroup: 'ignition',
        pos: headPt(deckDist + boreR * 0.8),
        quat: qBank,
        explode: [0, Math.sin(b) * 0.22, Math.cos(b) * 0.22]
      });

      const inY = -boreR * 1.7;
      const inDist = deckDist * 0.62;
      addPart(root, new THREE.BoxGeometry(boreR * 0.9, boreR * 0.65, boreR * 0.72), M.alu_guss, {
        partId: `reed_cage_${idx}`,
        label: `Membranblock ${idx}`,
        group: 'Ansaugung',
        workshopGroup: 'intake',
        pos: headPt(inDist, inY * 0.78),
        quat: qBank,
        explode: [0, -0.09, 0.04]
      });
      addPart(root, new THREE.BoxGeometry(boreR * 0.7, boreR * 0.06, boreR * 0.55), M.dichtung, {
        partId: `reed_petals_${idx}`,
        label: `Membranplättchen ${idx}`,
        group: 'Ansaugung',
        workshopGroup: 'intake',
        pos: headPt(inDist, inY * 0.74),
        quat: qBank,
        explode: [0, -0.10, 0.04]
      });
      addPart(root, new THREE.CylinderGeometry(boreR * 0.42, boreR * 0.42, boreR * 0.55, 16), M.gummi, {
        partId: `intake_rubber_${idx}`,
        label: `Ansauggummi ${idx}`,
        group: 'Ansaugung',
        workshopGroup: 'intake',
        pos: headPt(inDist, inY * 1.08),
        quat: qBank,
        explode: [0, -0.12, 0.04]
      });
      addPart(root, new THREE.CylinderGeometry(boreR * 0.44, boreR * 0.44, boreR * 0.92, 16).rotateX(Math.PI / 2), M.alu_glatt, {
        partId: `carb_body_${idx}`,
        label: `Vergaser ${idx}`,
        group: 'Kraftstoff',
        workshopGroup: 'fuel',
        pos: headPt(inDist, inY * 1.48),
        quat: qBank,
        explode: [0, -0.15, 0.04]
      });
      addPart(root, new THREE.CylinderGeometry(boreR * 0.25, boreR * 0.25, boreR * 0.48, 14).rotateX(Math.PI / 2), M.messing, {
        partId: `carb_throttle_slide_${idx}`,
        label: `Gasschieber ${idx}`,
        group: 'Kraftstoff',
        workshopGroup: 'fuel',
        pos: headPt(inDist + boreR * 0.14, inY * 1.48),
        quat: qBank,
        explode: [0, -0.15, 0.09],
        k: { t: 'sl', l: boreR * 0.42 }
      });
      const spr2T = makeHelicalSpringGeo(boreR * 0.20, boreR * 0.42, 4.0, Math.max(0.0012, boreR * 0.03), 26);
      addPart(root, spr2T, M.chrom, {
        partId: `carb_slide_spring_${idx}`,
        label: `Schieberfeder ${idx} (animiert)`,
        group: 'Kraftstoff',
        workshopGroup: 'fuel',
        pos: headPt(inDist + boreR * 0.62, inY * 1.48),
        quat: qBank,
        explode: [0, -0.15, 0.12],
        k: { t: 'spr_sl', l: 0.42 }
      });
      addPart(root, new THREE.CylinderGeometry(boreR * 0.56, boreR * 0.44, boreR * 0.85, 18), M.filter, {
        partId: `air_filter_${idx}`,
        label: `Sport-Luftfilter ${idx}`,
        group: 'Ansaugung',
        workshopGroup: 'intake',
        pos: headPt(inDist, inY * 1.96),
        quat: qBank,
        explode: [0, -0.20, 0.04]
      });

      // Resonanzbirne (Expansion Chamber) + Schalldämpfer
      const exDir = bankOf[i] === 1 ? -1 : 1;
      const exStart = new THREE.Vector3(...headPt(deckDist * 0.65, exDir * boreR * 1.25));
      const exMid = new THREE.Vector3(x + 0.03 * k, exStart.y + exDir * 0.11 * k, exStart.z - 0.06 * k);
      const exTail = new THREE.Vector3(rearX + 0.08 * k, exStart.y + exDir * 0.15 * k, exStart.z - 0.09 * k);
      const hdr = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([exStart, exMid]), 16, boreR * 0.34, 10, false);
      const pipeL = 0.24 * k;
      const reso = new THREE.LatheGeometry([
        new THREE.Vector2(boreR * 0.34, 0),
        new THREE.Vector2(boreR * 0.92, pipeL * 0.32),
        new THREE.Vector2(boreR * 1.05, pipeL * 0.52),
        new THREE.Vector2(boreR * 0.36, pipeL)
      ], 20);
      reso.rotateZ(-Math.PI / 2);
      reso.translate(exMid.x, exMid.y, exMid.z);
      addPart(root, merge([hdr, reso]), M.abgas, {
        partId: `expansion_chamber_${idx}`,
        label: `Resonanzauspuff ${idx}`,
        group: 'Abgas',
        workshopGroup: 'exhaust',
        explode: [0.06, exDir * 0.16, -0.06]
      });
      addPart(root, new THREE.CylinderGeometry(boreR * 0.52, boreR * 0.52, 0.12 * k, 18).rotateZ(Math.PI / 2), M.alu_glatt, {
        partId: `silencer_${idx}`,
        label: `Endschalldämpfer ${idx}`,
        group: 'Abgas',
        workshopGroup: 'exhaust',
        pos: [exTail.x + 0.04 * k, exMid.y, exMid.z],
        explode: [0.12, exDir * 0.16, -0.06]
      });
    } else {
      // 4-Takt: 2 Einlass- + 2 Auslassventile + echte Schraubenfedern + Kerze/Injektor
      const inSide = isMultiBank ? (bankOf[i] === 0 ? 1 : -1) : -1;
      for (let vIdx = 0; vIdx < 2; vIdx++) {
        const vx = (vIdx === 0 ? -1 : 1) * boreR * 0.34;
        const vLift = boreR * 0.22;
        addPart(root, valveInGeo.clone(), M.stahl, {
          partId: `intake_valve_${idx}_${vIdx + 1}`,
          label: `Einlassventil ${idx}.${vIdx + 1}`,
          group: 'Ventiltrieb',
          pos: headPt(deckDist + 0.002, inSide * boreR * 0.36, vx),
          quat: qBank,
          explode: [0, Math.sin(b) * 0.17, Math.cos(b) * 0.17],
          k: { t: 'val', c: i, p: 470, d: 150, l: vLift }
        });
        addPart(root, springGeo.clone(), M.alu_glatt, {
          partId: `intake_valve_spring_${idx}_${vIdx + 1}`,
          label: `Ventilfeder Einlass ${idx}.${vIdx + 1}`,
          group: 'Ventiltrieb',
          pos: headPt(deckDist + boreR * 1.15, inSide * boreR * 0.36, vx),
          quat: qBank,
          explode: [0, Math.sin(b) * 0.19, Math.cos(b) * 0.19],
          k: { t: 'spr', c: i, p: 470, d: 150, l: 0.21 }
        });
        addPart(root, retainerGeo.clone(), M.stahl_dunkel, {
          partId: `intake_spring_retainer_${idx}_${vIdx + 1}`,
          label: 'Federteller',
          group: 'Ventiltrieb',
          pos: headPt(deckDist + boreR * 1.16, inSide * boreR * 0.36, vx),
          quat: qBank,
          explode: [0, Math.sin(b) * 0.20, Math.cos(b) * 0.20],
          k: { t: 'val', c: i, p: 470, d: 150, l: vLift }
        });

        addPart(root, valveExGeo.clone(), M.abgas, {
          partId: `exhaust_valve_${idx}_${vIdx + 1}`,
          label: `Auslassventil ${idx}.${vIdx + 1}`,
          group: 'Ventiltrieb',
          pos: headPt(deckDist + 0.002, -inSide * boreR * 0.36, vx),
          quat: qBank,
          explode: [0, Math.sin(b) * 0.17, Math.cos(b) * 0.17],
          k: { t: 'val', c: i, p: 245, d: 150, l: vLift }
        });
        addPart(root, springGeo.clone(), M.alu_glatt, {
          partId: `exhaust_valve_spring_${idx}_${vIdx + 1}`,
          label: `Ventilfeder Auslass ${idx}.${vIdx + 1}`,
          group: 'Ventiltrieb',
          pos: headPt(deckDist + boreR * 1.15, -inSide * boreR * 0.36, vx),
          quat: qBank,
          explode: [0, Math.sin(b) * 0.19, Math.cos(b) * 0.19],
          k: { t: 'spr', c: i, p: 245, d: 150, l: 0.21 }
        });
        addPart(root, retainerGeo.clone(), M.stahl_dunkel, {
          partId: `exhaust_spring_retainer_${idx}_${vIdx + 1}`,
          label: 'Federteller',
          group: 'Ventiltrieb',
          pos: headPt(deckDist + boreR * 1.16, -inSide * boreR * 0.36, vx),
          quat: qBank,
          explode: [0, Math.sin(b) * 0.20, Math.cos(b) * 0.20],
          k: { t: 'val', c: i, p: 245, d: 150, l: vLift }
        });
      }

      if (isDiesel) {
        addPart(root, new THREE.CylinderGeometry(0.009 * k, 0.007 * k, 0.085 * k, 12).rotateX(Math.PI / 2), M.stahl_dunkel, {
          partId: `fuel_injector_${idx}`,
          label: `Diesel-Injektor ${idx}`,
          group: 'Kraftstoff',
          workshopGroup: 'fuel',
          pos: headPt(deckDist + boreR * 1.15),
          quat: qBank,
          explode: [0, Math.sin(b) * 0.24, Math.cos(b) * 0.24]
        });
      } else {
        addPart(root, new THREE.CylinderGeometry(0.007 * k, 0.007 * k, 0.048 * k, 10).rotateX(Math.PI / 2), M.keramik, {
          partId: `spark_plug_body_${idx}`,
          label: `Zündkerze ${idx}`,
          group: 'Zündung',
          workshopGroup: 'ignition',
          pos: headPt(deckDist + boreR * 0.85),
          quat: qBank,
          explode: [0, Math.sin(b) * 0.23, Math.cos(b) * 0.23]
        });
        addPart(root, new THREE.BoxGeometry(0.028 * k, 0.028 * k, 0.042 * k), M.rot, {
          partId: `ignition_coil_${idx}`,
          label: `Einzelzündspule ${idx}`,
          group: 'Zündung',
          workshopGroup: 'ignition',
          pos: headPt(deckDist + boreR * 1.65),
          quat: qBank,
          explode: [0, Math.sin(b) * 0.27, Math.cos(b) * 0.27]
        });
        addPart(root, new THREE.CylinderGeometry(0.007 * k, 0.006 * k, 0.048 * k, 10).rotateX(Math.PI / 2), M.kunststoff, {
          partId: `fuel_injector_${idx}`,
          label: `Einspritzdüse ${idx}`,
          group: 'Kraftstoff',
          workshopGroup: 'fuel',
          pos: headPt(deckDist + boreR * 0.55, inSide * boreR * 1.15),
          quat: qBank,
          explode: [0, inSide * 0.14, 0.12]
        });
      }
    }
  }

  // 4. 4-Takt Zylinderköpfe, Nockenwellen, Nockenräder, Steuerkette, Ventildeckel, Ansaugung & Fächerkrümmer
  let intakePt = new THREE.Vector3(frontX + 0.04, -0.18 * k, deckDist * 0.9);
  let exhaustPt = new THREE.Vector3(blockCenterX, 0.22 * k, deckDist * 0.65);

  if (!isTwoStroke) {
    const bankAngles = isMultiBank ? [-halfBankRad, halfBankRad] : [0];
    const headLen = blockLen * 0.98;
    const headW = boreR * (isW ? 2.9 : 2.35);
    const headH = boreR * 1.05;

    bankAngles.forEach((bAng, bIdx) => {
      const sf = bankAngles.length > 1 ? `_${bIdx + 1}` : '';
      const qB = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -bAng);
      const exB = [0, Math.sin(bAng) * 0.16, Math.cos(bAng) * 0.16];
      const bankPts = (dist, offY = 0, offX = 0) => [
        blockCenterX + offX,
        Math.sin(bAng) * dist + Math.cos(bAng) * offY,
        Math.cos(bAng) * dist - Math.sin(bAng) * offY
      ];
      const inSide = isMultiBank ? (bIdx === 0 ? 1 : -1) : -1;

      addPart(root, new THREE.BoxGeometry(headLen, headW, headH), M.alu_guss, {
        partId: `cylinder_head${sf}`,
        label: `Zylinderkopf${sf ? ` Bank ${bIdx + 1}` : ''}`,
        group: 'Zylinderkopf',
        housing: true,
        pos: bankPts(deckDist + headH * 0.45),
        quat: qB,
        explode: exB
      });
      addPart(root, new THREE.BoxGeometry(headLen * 1.01, headW * 1.01, 0.005 * k), M.kupfer, {
        partId: `head_gasket${sf}`,
        label: 'Zylinderkopfdichtung',
        group: 'Zylinderkopf',
        pos: bankPts(deckDist),
        quat: qB,
        explode: [0, Math.sin(bAng) * 0.12, Math.cos(bAng) * 0.12]
      });

      const lobeXs = cylCoords.filter((cc) => (!isMultiBank || cc.bankIdx === bIdx)).map((cc) => cc.x - blockCenterX);
      for (const [isIn, name] of [[true, 'intake'], [false, 'exhaust']]) {
        const cy = (isIn ? inSide : -inSide) * boreR * 0.36;
        const cz = deckDist + boreR * 1.32;
        addPart(root, makeCamshaftGeo(headLen * 0.96, boreR * 0.16, lobeXs, isIn ? 0 : 1.1), M.stahl, {
          partId: `${name}_camshaft${sf}`,
          label: `${isIn ? 'Einlass' : 'Auslass'}-Nockenwelle${sf ? ` Bank ${bIdx + 1}` : ''}`,
          group: 'Ventiltrieb',
          pos: bankPts(cz, cy),
          quat: qB,
          explode: [0, Math.sin(bAng) * 0.21, Math.cos(bAng) * 0.21],
          k: { t: 'rot', r: 0.5 }
        });
        addPart(root, makeGearGeo(boreR * 0.52, 0.015 * k, 24, boreR * 0.16), M.messing, {
          partId: `${name}_cam_sprocket${sf}`,
          label: `${isIn ? 'Einlass' : 'Auslass'}-Nockenwellenrad`,
          group: 'Ventiltrieb',
          pos: bankPts(cz, cy, -headLen * 0.51),
          quat: qB,
          explode: [-0.05, Math.sin(bAng) * 0.21, Math.cos(bAng) * 0.21],
          k: { t: 'rot', r: 0.5 }
        });
      }

      // Steuerkette von Kurbelwelle zu den Nockenrädern
      const cTop = deckDist + boreR * 1.32;
      const chainPts = [
        new THREE.Vector3(...bankPts(0.02, 0, -headLen * 0.51)),
        new THREE.Vector3(...bankPts(cTop, -boreR * 0.62, -headLen * 0.51)),
        new THREE.Vector3(...bankPts(cTop + boreR * 0.36, 0, -headLen * 0.51)),
        new THREE.Vector3(...bankPts(cTop, boreR * 0.62, -headLen * 0.51))
      ];
      addPart(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(chainPts, true), 36, 0.0055 * k, 6, true), M.stahl_dunkel, {
        partId: `timing_chain${sf}`,
        label: 'Steuerkette',
        group: 'Ventiltrieb',
        explode: [-0.07, Math.sin(bAng) * 0.14, Math.cos(bAng) * 0.14]
      });

      // Ventildeckel + Öldeckel
      addPart(root, new THREE.BoxGeometry(headLen * 0.96, headW * 0.86, boreR * 0.68), M.stahl_dunkel, {
        partId: `valve_cover${sf}`,
        label: `Ventildeckel${sf ? ` Bank ${bIdx + 1}` : ''}`,
        group: 'Zylinderkopf',
        housing: true,
        pos: bankPts(deckDist + headH + boreR * 0.42),
        quat: qB,
        explode: [0, Math.sin(bAng) * 0.24, Math.cos(bAng) * 0.24]
      });
      addPart(root, new THREE.CylinderGeometry(0.024 * k, 0.024 * k, 0.018 * k, 18).rotateX(Math.PI / 2), M.kunststoff, {
        partId: `oil_filler_cap${sf}`,
        label: 'Öleinfülldeckel',
        group: 'Zylinderkopf',
        pos: bankPts(deckDist + headH + boreR * 0.82, 0, -headLen * 0.32),
        quat: qB,
        explode: [0, Math.sin(bAng) * 0.26, Math.cos(bAng) * 0.26]
      });

      // Rail (Benzin oder Diesel Common-Rail)
      addPart(root, new THREE.CylinderGeometry(0.012 * k, 0.012 * k, headLen * 0.88, 12).rotateZ(Math.PI / 2), isDiesel ? M.stahl : M.rot, {
        partId: `${isDiesel ? 'common_rail' : 'fuel_rail'}${sf}`,
        label: isDiesel ? 'Common-Rail Hochdruckspeicher' : 'Einspritzleiste (Fuel-Rail)',
        group: 'Kraftstoff',
        workshopGroup: 'fuel',
        pos: bankPts(deckDist + (isDiesel ? boreR * 1.15 : boreR * 0.85), isDiesel ? inSide * boreR * 0.65 : inSide * boreR * 1.3),
        quat: qB,
        explode: [0, inSide * 0.14, 0.16]
      });

      // Gebogene Fächerkrümmer-Rohre
      const exSign = -inSide;
      const exCol = new THREE.Vector3(...bankPts(deckDist * 0.55, exSign * (boreR * 2.55)));
      const exRunners = [];
      for (const cc of cylCoords) {
        if (isMultiBank && cc.bankIdx !== bIdx) continue;
        const p0 = new THREE.Vector3(cc.x, Math.sin(bAng) * (deckDist + boreR * 0.35) + Math.cos(bAng) * (exSign * boreR * 1.05), Math.cos(bAng) * (deckDist + boreR * 0.35) - Math.sin(bAng) * (exSign * boreR * 1.05));
        const p1 = new THREE.Vector3(cc.x, Math.sin(bAng) * (deckDist + boreR * 0.1) + Math.cos(bAng) * (exSign * boreR * 2.15), Math.cos(bAng) * (deckDist + boreR * 0.1) - Math.sin(bAng) * (exSign * boreR * 2.15));
        exRunners.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, p1, exCol]), 12, boreR * 0.28, 8, false));
      }
      addPart(root, merge(exRunners), M.abgas, {
        partId: `exhaust_manifold${sf}`,
        label: `Fächerkrümmer${sf ? ` Bank ${bIdx + 1}` : ''}`,
        group: 'Abgas',
        workshopGroup: 'exhaust',
        explode: [0, exSign * 0.16, 0]
      });
      if (bIdx === 0) exhaustPt.copy(exCol);

      // Downpipe + Katalysator (wenn kein Turbo, sonst hängt Downpipe am Lader)
      const dpEnd = new THREE.Vector3(rearX + 0.04 * k, exCol.y, -rM * 1.45);
      addPart(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([exCol, new THREE.Vector3(exCol.x + 0.06 * k, exCol.y, -rM * 0.9), dpEnd]), 16, boreR * 0.36, 10, false), M.abgas, {
        partId: `downpipe${sf}`,
        label: `Downpipe${sf ? ` Bank ${bIdx + 1}` : ''}`,
        group: 'Abgas',
        workshopGroup: 'exhaust',
        explode: [0.06, exSign * 0.12, -0.06]
      });
      addPart(root, new THREE.CylinderGeometry(boreR * 0.62, boreR * 0.62, 0.13 * k, 16).rotateZ(Math.PI / 2), M.abgas, {
        partId: `catalyst${sf}`,
        label: 'Katalysator',
        group: 'Abgas',
        workshopGroup: 'exhaust',
        pos: [dpEnd.x - 0.06 * k, dpEnd.y, dpEnd.z],
        explode: [0.06, exSign * 0.12, -0.06]
      });
    });

    // Ansaugbrücke, Drosselklappe, Luftfilter
    const plenumY = isMultiBank ? 0 : -boreR * 2.55;
    const plenumZ = isBoxer ? boreR * 2.1 : deckDist * (isMultiBank ? Math.cos(halfBankRad) + 0.35 : 0.95);
    const plenumGeo = new THREE.CylinderGeometry(boreR * 0.68, boreR * 0.68, headLen * 0.88, 18).rotateZ(Math.PI / 2);
    const runnerGeos = [plenumGeo];
    for (const cc of cylCoords) {
      const inSide = isMultiBank ? (cc.bankIdx === 0 ? 1 : -1) : -1;
      const p0 = new THREE.Vector3(cc.x - blockCenterX, Math.sin(cc.b) * (deckDist + boreR * 0.3) + Math.cos(cc.b) * (inSide * boreR * 0.95) - plenumY, Math.cos(cc.b) * (deckDist + boreR * 0.3) - Math.sin(cc.b) * (inSide * boreR * 0.95) - plenumZ);
      const p1 = new THREE.Vector3(cc.x - blockCenterX, 0, 0);
      runnerGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, p1]), 8, boreR * 0.28, 8, false));
    }
    addPart(root, merge(runnerGeos), M.alu_guss, {
      partId: 'intake_manifold',
      label: 'Ansaugbrücke / Plenum',
      group: 'Ansaugung',
      workshopGroup: 'intake',
      pos: [blockCenterX, plenumY, plenumZ],
      explode: [0, isMultiBank ? 0 : -0.15, isMultiBank ? 0.16 : 0.04]
    });

    const tbX = frontX + 0.02;
    intakePt.set(tbX - 0.045 * k, plenumY, plenumZ);
    addPart(root, new THREE.CylinderGeometry(boreR * 0.56, boreR * 0.56, 0.065 * k, 18).rotateZ(Math.PI / 2), M.alu_glatt, {
      partId: 'throttle_body',
      label: 'Drosselklappengehäuse',
      group: 'Ansaugung',
      workshopGroup: 'intake',
      pos: [tbX, plenumY, plenumZ],
      explode: [-0.08, isMultiBank ? 0 : -0.15, isMultiBank ? 0.16 : 0.04]
    });
    addPart(root, new THREE.CylinderGeometry(boreR * 0.50, boreR * 0.50, 0.004 * k, 18).rotateZ(Math.PI / 2), M.messing, {
      partId: 'throttle_plate',
      label: 'Drosselklappe (animiert)',
      group: 'Ansaugung',
      workshopGroup: 'intake',
      pos: [tbX, plenumY, plenumZ],
      explode: [-0.08, isMultiBank ? 0 : -0.15, isMultiBank ? 0.16 : 0.04],
      k: { t: 'thr', ax: [0, 1, 0] }
    });
    addPart(root, new THREE.CylinderGeometry(boreR * 0.68, boreR * 0.52, 0.11 * k, 18).rotateZ(Math.PI / 2), M.filter, {
      partId: 'air_filter',
      label: 'Luftfilter',
      group: 'Ansaugung',
      workshopGroup: 'intake',
      pos: [tbX - 0.09 * k, plenumY, plenumZ],
      explode: [-0.14, isMultiBank ? 0 : -0.15, isMultiBank ? 0.16 : 0.04]
    });
  }

  // Nebenaggregate + Schwungrad/Kupplung/Anlasser
  addAccessoryDrive(root, M, frontX - 0.025 * k, 0, 0, k);
  if (isTwoStroke) {
    addPart(root, new THREE.CylinderGeometry(0.068 * k, 0.068 * k, 0.036 * k, 24).rotateZ(Math.PI / 2), M.stahl_dunkel, {
      partId: 'magneto_rotor',
      label: 'Polrad / Schwungmagnet',
      group: 'Zündung',
      workshopGroup: 'ignition',
      pos: [rearX, 0, 0],
      explode: [0.10, 0, 0],
      k: { t: 'rot', r: 1 }
    });
  } else {
    addFlywheelClutchStarter(root, M, rearX, 0, 0, Math.max(0.11, rM * 3.1), k);
  }

  // Aufladung direkt aus preset / parts
  const isTurbo = preset.aspiration === 'turbo' || (parts && parts.turboCharger && parts.turboCharger !== 'tc_none');
  const isSuper = preset.aspiration === 'supercharger' || (parts && parts.superCharger && parts.superCharger !== 'sc_none');
  const isTwin = isMultiBank || Boolean(parts && /twin|quad|compound|triple/.test(parts.turboCharger || ''));
  if (isTurbo || isSuper) {
    addForcedInduction(root, M, {
      isTurbo,
      isSuper,
      isTwin,
      isDiesel,
      isMultiBank,
      coreBox: new THREE.Box3(new THREE.Vector3(frontX, -boreR * 2, -rM * 1.6), new THREE.Vector3(rearX, boreR * 2, deckDist)),
      intakePt,
      exhaustPt,
      frontX,
      crankY: 0,
      crankZ: 0,
      k
    });
  }
}

// =========================================================================
// STERNMOTOR / RADIAL (Hauptpleuel + Nebenpleuel + Propeller + Kipphebel)
// =========================================================================
function buildRadialCustom(root, M, preset, parts) {
  const count = Math.max(3, Math.min(18, Math.round(preset.cylinders || 7)));
  const boreMm = Math.max(50, Number(preset.boreMm) || 120);
  const strokeMm = Math.max(50, Number(preset.strokeMm) || 130);
  const rMm = strokeMm * 0.5;
  const rodMm = Math.max(rMm * 2.2, Number(preset.rodLengthMm) || 240);
  const rkMm = Math.round(rMm * 0.85);
  const boreR = boreMm * 0.0005;
  const rM = rMm * 0.001;
  const rodM = rodMm * 0.001;
  const compH = boreR * 0.56;
  const skirtH = boreR * 0.65;
  const k = THREE.MathUtils.clamp((boreR * 2) / 0.12, 0.55, 1.45);
  const metaCyl = [];

  for (let i = 0; i < count; i++) {
    const b = (i * TAU) / count;
    const fire = Array.isArray(preset.firingOffsetsDeg) && preset.firingOffsetsDeg[i] !== undefined
      ? preset.firingOffsetsDeg[i]
      : (i * 720) / count;
    if (i === 0) metaCyl.push({ T: 0, b: 0, y0: 0, r: rMm, L: rodMm, fire });
    else metaCyl.push({ T: 0, b, y0: 0, r: rMm, L: Math.max(rMm * 1.4, rodMm - rkMm), fire, rk: rkMm, Lm: rodMm });
  }
  root.userData.meta = { cycle: 720, cyl: metaCyl };

  // Zentrales Kurbelgehäuse + Nasengehäuse
  addPart(root, new THREE.CylinderGeometry(rM * 2.15, rM * 2.15, 0.18 * k, 28).rotateZ(Math.PI / 2), M.alu_guss, {
    partId: 'crankcase',
    label: 'Sternmotor-Kurbelgehäuse',
    group: 'Block',
    housing: true,
    explode: [0, 0, 0]
  });
  addPart(root, new THREE.CylinderGeometry(rM * 0.95, rM * 1.65, 0.14 * k, 24).rotateZ(Math.PI / 2), M.alu_guss, {
    partId: 'nose_case',
    label: 'Propeller-Getriebegehäuse',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    housing: true,
    pos: [-0.15 * k, 0, 0],
    explode: [-0.12, 0, 0]
  });
  addPart(root, new THREE.CylinderGeometry(0.022 * k, 0.022 * k, 0.24 * k, 16).rotateZ(Math.PI / 2), M.stahl, {
    partId: 'crankshaft_front',
    label: 'Kurbelwelle',
    group: 'Kurbeltrieb',
    pos: [-0.04 * k, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, makeGearGeo(rM * 1.32, 0.018 * k, 28, rM * 0.9), M.stahl_dunkel, {
    partId: 'cam_ring_intake',
    label: 'Nockenring Einlass',
    group: 'Ventiltrieb',
    pos: [-0.09 * k, 0, 0],
    k: { t: 'rot', r: 0.125 }
  });

  // Rotierender 3-Blatt-Propeller + Spinner
  const propX = -0.26 * k;
  const bladeLen = (rM + rodM) * 1.35;
  addPart(root, new THREE.CylinderGeometry(0.055 * k, 0.055 * k, 0.07 * k, 20).rotateZ(Math.PI / 2), M.stahl_dunkel, {
    partId: 'propeller_hub',
    label: 'Propellernabe',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [propX, 0, 0],
    explode: [-0.22, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, new THREE.ConeGeometry(0.075 * k, 0.16 * k, 20).rotateZ(Math.PI / 2), M.alu_glatt, {
    partId: 'spinner',
    label: 'Propeller-Spinner',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [propX - 0.09 * k, 0, 0],
    explode: [-0.28, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  for (let b = 0; b < 3; b++) {
    const ba = (b * TAU) / 3;
    const blade = new THREE.BoxGeometry(0.014 * k, bladeLen, 0.075 * k);
    blade.rotateY(0.26);
    blade.translate(0, bladeLen * 0.5, 0);
    blade.rotateX(ba);
    addPart(root, blade, M.stahl_dunkel, {
      partId: `propeller_blade_${b + 1}`,
      label: `Propellerblatt ${b + 1}`,
      group: 'Antrieb',
      workshopGroup: 'drivetrain',
      pos: [propX, 0, 0],
      explode: [-0.22, Math.sin(ba) * 0.08, Math.cos(ba) * 0.08],
      k: { t: 'rot', r: 1 }
    });
  }

  // Zylinder, Kolben, Haupt-/Nebenpleuel, Kipphebel, Ventile
  const pistonGeoShared = makePistonGeo(boreR, compH, skirtH, false);
  const valveGeo = makeValveGeo(boreR * 0.28, boreR * 1.1);
  const sprGeo = makeHelicalSpringGeo(boreR * 0.18, boreR * 0.85, 4.0, 0.0018 * k, 28);
  const ringR = rM + rodM + compH + boreR * 0.65;

  for (let i = 0; i < count; i++) {
    const idx = i + 1;
    const c = metaCyl[i];
    const [h0, ph0] = sliderCrank(c, 0);
    const qB = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -c.b);
    const qRod = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -c.b + ph0);
    const py = Math.sin(c.b) * h0 * 0.001;
    const pz = Math.cos(c.b) * h0 * 0.001;
    const cy = Math.sin(c.b) * (rM + rodM * 0.72);
    const cz = Math.cos(c.b) * (rM + rodM * 0.72);
    const hy = Math.sin(c.b) * (rM + rodM + compH + boreR * 0.52);
    const hz = Math.cos(c.b) * (rM + rodM + compH + boreR * 0.52);
    const exR = [0, Math.sin(c.b) * 0.12, Math.cos(c.b) * 0.12];

    const fins = [new THREE.CylinderGeometry(boreR * 1.08, boreR * 1.08, rM * 2.2 + compH, 20).rotateX(Math.PI / 2)];
    for (let f = 0; f < 6; f++) {
      const fin = new THREE.CylinderGeometry(boreR * 1.38, boreR * 1.38, 0.004 * k, 20).rotateX(Math.PI / 2);
      fin.translate(0, 0, -rM * 0.9 + (f / 5) * rM * 1.8);
      fins.push(fin);
    }
    addPart(root, merge(fins), M.grauguss, {
      partId: `cylinder_${idx}`,
      label: `Stern-Zylinder ${idx}`,
      group: 'Block',
      housing: true,
      pos: [0, cy, cz],
      quat: qB,
      explode: exR
    });
    addPart(root, new THREE.CylinderGeometry(boreR * 1.32, boreR * 1.24, boreR * 0.95, 18).rotateX(Math.PI / 2), M.alu_guss, {
      partId: `cylinder_head_${idx}`,
      label: `Zylinderkopf ${idx}`,
      group: 'Zylinderkopf',
      housing: true,
      pos: [0, hy, hz],
      quat: qB,
      explode: [0, Math.sin(c.b) * 0.18, Math.cos(c.b) * 0.18]
    });
    addPart(root, pistonGeoShared.clone(), M.kolben, {
      partId: `piston_${idx}`,
      label: `Kolben ${idx}`,
      group: 'Kurbeltrieb',
      pos: [0, py, pz],
      quat: qB,
      explode: exR,
      k: { t: 'pis', c: i }
    });
    addPart(root, makeConrodGeo(c.L * 0.001, boreR), M.stahl, {
      partId: i === 0 ? 'master_rod' : `link_rod_${idx}`,
      label: i === 0 ? 'Hauptpleuel' : `Nebenpleuel ${idx}`,
      group: 'Kurbeltrieb',
      pos: [0, py, pz],
      quat: qRod,
      explode: [0, Math.sin(c.b) * 0.06, Math.cos(c.b) * 0.06],
      k: { t: 'rod', c: i }
    });

    // Ventile + Federn + Kipphebel
    addPart(root, valveGeo.clone(), M.stahl, {
      partId: `intake_valve_${idx}`,
      label: `Einlassventil ${idx}`,
      group: 'Ventiltrieb',
      pos: [0, Math.sin(c.b) * (rM + rodM + compH + 0.01) - Math.cos(c.b) * boreR * 0.3, Math.cos(c.b) * (rM + rodM + compH + 0.01) + Math.sin(c.b) * boreR * 0.3],
      quat: qB,
      explode: exR,
      k: { t: 'val', c: i, p: 470, d: 150, l: boreR * 0.18 }
    });
    addPart(root, sprGeo.clone(), M.alu_glatt, {
      partId: `intake_valve_spring_${idx}`,
      label: `Ventilfeder ${idx}`,
      group: 'Ventiltrieb',
      pos: [0, Math.sin(c.b) * (rM + rodM + compH + boreR * 1.05) - Math.cos(c.b) * boreR * 0.3, Math.cos(c.b) * (rM + rodM + compH + boreR * 1.05) + Math.sin(c.b) * boreR * 0.3],
      quat: qB,
      explode: exR,
      k: { t: 'spr', c: i, p: 470, d: 150, l: 0.18 }
    });
    addPart(root, new THREE.BoxGeometry(0.018 * k, boreR * 0.72, 0.014 * k), M.stahl, {
      partId: `intake_rocker_${idx}`,
      label: `Kipphebel ${idx}`,
      group: 'Ventiltrieb',
      pos: [-0.02 * k, hy + Math.sin(c.b) * boreR * 0.65, hz + Math.cos(c.b) * boreR * 0.65],
      quat: qB,
      explode: exR,
      k: { t: 'rock', c: i, p: 470, d: 150, l: 0.34, a: 'Y' }
    });

    // Rückseitige Ansaugrohre
    addPart(root, new THREE.CylinderGeometry(boreR * 0.28, boreR * 0.28, rodM * 0.9, 10).rotateX(Math.PI / 2), M.alu_glatt, {
      partId: `intake_pipe_${idx}`,
      label: `Ansaugrohr ${idx}`,
      group: 'Ansaugung',
      workshopGroup: 'intake',
      pos: [0.13 * k, Math.sin(c.b) * (rM + rodM * 0.55), Math.cos(c.b) * (rM + rodM * 0.55)],
      quat: qB,
      explode: [0.12, 0, 0]
    });
  }

  // Abgas-Sammelring & Lader-Laufrad hinten
  addPart(root, new THREE.TorusGeometry(ringR * 0.92, 0.036 * k, 12, 42).rotateY(Math.PI / 2), M.abgas, {
    partId: 'exhaust_collector_ring',
    label: 'Abgas-Sammelring',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    pos: [0.14 * k, 0, 0],
    explode: [0.16, 0, 0]
  });
  addPart(root, makeImpellerGeo(rM * 1.15, 10), M.alu_glatt, {
    partId: 'blower_impeller',
    label: 'Radial-Laderlaufrad',
    group: 'Aufladung',
    workshopGroup: 'supercharger',
    pos: [0.15 * k, 0, 0],
    explode: [0.18, 0, 0],
    k: { t: 'rot', r: 8 }
  });
  addPart(root, new THREE.CylinderGeometry(0.038 * k, 0.038 * k, 0.004 * k, 16).rotateZ(Math.PI / 2), M.messing, {
    partId: 'carb_throttle_plate',
    label: 'Vergaser-Drosselklappe',
    group: 'Kraftstoff',
    workshopGroup: 'fuel',
    pos: [0.22 * k, 0, -rM * 1.4],
    k: { t: 'thr', ax: [0, 1, 0] }
  });
  void parts;
}

// =========================================================================
// KREISKOLBEN / WANKEL (Epitrochoid-Gehäuse, Reuleaux-Läufer, Dichtleisten)
// =========================================================================
function buildRotaryCustom(root, M, preset, parts) {
  const rotorCount = Math.max(1, Math.min(6, Math.round(preset.cylinders || 2)));
  const R = 0.098;
  const e = 0.015;
  const housingW = 0.072;
  const plateT = 0.022;
  const spacing = housingW + plateT;
  const totalLen = rotorCount * spacing + plateT;
  const k = 0.92;
  const metaCyl = [];

  for (let i = 0; i < rotorCount; i++) {
    const fire = Array.isArray(preset.firingOffsetsDeg) && preset.firingOffsetsDeg[i] !== undefined
      ? preset.firingOffsetsDeg[i]
      : (i * 360) / rotorCount;
    metaCyl.push({ T: 0, b: 0, y0: 0, r: e * 1000, L: R * 1000, fire });
  }
  root.userData.meta = { cycle: 360, cyl: metaCyl };

  // Epitrochoid-Hohlring-Geometrie
  const makeEpitrochoid = (depth) => {
    const outer = new THREE.Shape();
    const inner = new THREE.Path();
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * TAU;
      const ix = e * Math.cos(3 * t) + R * Math.cos(t);
      const iy = e * Math.sin(3 * t) + R * Math.sin(t);
      const ox = ix * 1.24;
      const oy = iy * 1.24;
      if (i === 0) {
        outer.moveTo(ox, oy);
        inner.moveTo(ix, iy);
      } else {
        outer.lineTo(ox, oy);
        inner.lineTo(ix, iy);
      }
    }
    outer.holes.push(inner);
    const g = new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 8 });
    g.translate(0, 0, -depth * 0.5);
    g.rotateY(Math.PI / 2);
    return g;
  };

  // Reuleaux-Dreiecksläufer
  const makeRotorGeo = (depth) => {
    const s = new THREE.Shape();
    const steps = 60;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * TAU;
      const rr = R * 0.80 + Math.cos(3 * t) * R * 0.14;
      const x = rr * Math.cos(t);
      const y = rr * Math.sin(t);
      if (i === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    }
    const hole = new THREE.Path();
    hole.absarc(0, 0, R * 0.25, 0, TAU, true);
    s.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2 });
    g.translate(0, 0, -depth * 0.5);
    g.rotateY(Math.PI / 2);
    return g;
  };

  const housingGeo = makeEpitrochoid(housingW);
  const plateGeo = new THREE.BoxGeometry(plateT, R * 2.55, R * 2.25);

  addPart(root, new THREE.CylinderGeometry(0.018, 0.018, totalLen + 0.14, 18).rotateZ(Math.PI / 2), M.stahl, {
    partId: 'eccentric_shaft',
    label: 'Exzenterwelle',
    group: 'Kurbeltrieb',
    explode: [0, 0, -0.08],
    k: { t: 'rot', r: 1 }
  });

  for (let i = 0; i <= rotorCount; i++) {
    const px = (i - rotorCount * 0.5) * spacing;
    addPart(root, plateGeo.clone(), M.grauguss, {
      partId: i === 0 ? 'side_housing_front' : i === rotorCount ? 'side_housing_rear' : `side_housing_mid_${i}`,
      label: `Seitenplatte ${i + 1}`,
      group: 'Block',
      housing: true,
      pos: [px, 0, 0],
      explode: [(i - rotorCount * 0.5) * 0.08, 0, 0]
    });
  }

  const rotorGeo = makeRotorGeo(housingW * 0.90);
  for (let i = 0; i < rotorCount; i++) {
    const idx = i + 1;
    const rx = (i - (rotorCount - 1) * 0.5) * spacing;
    const T = (i * TAU) / rotorCount;
    const oy = Math.sin(T) * e;
    const oz = Math.cos(T) * e;

    addPart(root, housingGeo.clone(), M.alu_guss, {
      partId: `rotor_housing_${idx}`,
      label: `Trochoid-Gehäuse ${idx}`,
      group: 'Block',
      housing: true,
      pos: [rx, 0, 0],
      explode: [(i - (rotorCount - 1) * 0.5) * 0.08, 0, 0.06]
    });
    addPart(root, makeGearGeo(R * 0.24, housingW * 0.35, 16, 0.016), M.messing, {
      partId: `stationary_gear_${idx}`,
      label: `Festes Zahnrad ${idx}`,
      group: 'Block',
      pos: [rx, 0, 0],
      explode: [(i - (rotorCount - 1) * 0.5) * 0.08, 0, -0.05]
    });
    addPart(root, rotorGeo.clone(), M.stahl, {
      partId: `rotor_${idx}`,
      label: `Wankel-Läufer ${idx}`,
      group: 'Kurbeltrieb',
      pos: [rx, oy, oz],
      explode: [(i - (rotorCount - 1) * 0.5) * 0.08, 0, 0.02],
      k: { t: 'orb', e, T }
    });
    addPart(root, makeGearGeo(R * 0.32, housingW * 0.28, 22, R * 0.26), M.stahl_dunkel, {
      partId: `rotor_gear_${idx}`,
      label: `Läufer-Innenzahnkranz ${idx}`,
      group: 'Kurbeltrieb',
      pos: [rx, oy, oz],
      explode: [(i - (rotorCount - 1) * 0.5) * 0.08, 0, 0.02],
      k: { t: 'orb', e, T }
    });
    for (let s = 0; s < 3; s++) {
      const sa = (s * TAU) / 3;
      const seal = new THREE.BoxGeometry(housingW * 0.94, 0.008, 0.005);
      seal.translate(0, 0, R * 0.92);
      seal.rotateX(sa);
      addPart(root, seal, M.messing, {
        partId: `apex_seal_${idx}_${s + 1}`,
        label: `Apex-Dichtleiste ${idx}.${s + 1}`,
        group: 'Kurbeltrieb',
        pos: [rx, oy, oz],
        explode: [(i - (rotorCount - 1) * 0.5) * 0.08, 0, 0.04],
        k: { t: 'orb', e, T }
      });
    }
    // Leading & Trailing Zündkerze
    addPart(root, new THREE.CylinderGeometry(0.007, 0.007, 0.04, 10).rotateX(Math.PI / 2), M.keramik, {
      partId: `spark_plug_leading_${idx}`,
      label: `Zündkerze Leading ${idx}`,
      group: 'Zündung',
      workshopGroup: 'ignition',
      pos: [rx, R * 1.18, -0.02],
      explode: [0, 0.14, 0]
    });
    addPart(root, new THREE.CylinderGeometry(0.007, 0.007, 0.04, 10).rotateX(Math.PI / 2), M.keramik, {
      partId: `spark_plug_trailing_${idx}`,
      label: `Zündkerze Trailing ${idx}`,
      group: 'Zündung',
      workshopGroup: 'ignition',
      pos: [rx, R * 1.18, 0.035],
      explode: [0, 0.14, 0]
    });
  }

  // Ölwanne, Ansaugbrücke + Drosselklappe, Abgaskrümmer + Downpipe
  const frontX = -totalLen * 0.5 - 0.035;
  const rearX = totalLen * 0.5 + 0.035;
  addPart(root, new THREE.BoxGeometry(totalLen * 0.94, R * 1.9, 0.055), M.stahl_dunkel, {
    partId: 'oil_pan',
    label: 'Ölwanne',
    group: 'Schmierung',
    workshopGroup: 'coolingOil',
    pos: [0, 0, -R * 1.25],
    explode: [0, 0, -0.14]
  });
  addPart(root, new THREE.CylinderGeometry(0.034, 0.034, totalLen * 0.85, 16).rotateZ(Math.PI / 2), M.alu_guss, {
    partId: 'intake_manifold',
    label: 'Ansaugbrücke',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [0, -R * 1.45, 0.06],
    explode: [0, -0.14, 0.05]
  });
  addPart(root, new THREE.CylinderGeometry(0.028, 0.028, 0.05, 16).rotateZ(Math.PI / 2), M.alu_glatt, {
    partId: 'throttle_body',
    label: 'Drosselklappengehäuse',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [frontX, -R * 1.45, 0.06],
    explode: [-0.08, -0.14, 0.05]
  });
  addPart(root, new THREE.CylinderGeometry(0.024, 0.024, 0.004, 16).rotateZ(Math.PI / 2), M.messing, {
    partId: 'throttle_plate',
    label: 'Drosselklappe (animiert)',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [frontX, -R * 1.45, 0.06],
    explode: [-0.08, -0.14, 0.05],
    k: { t: 'thr', ax: [0, 1, 0] }
  });
  const exPt = new THREE.Vector3(0, R * 1.55, -0.04);
  addPart(root, new THREE.CylinderGeometry(0.026, 0.026, totalLen * 0.72, 14).rotateZ(Math.PI / 2), M.abgas, {
    partId: 'exhaust_manifold',
    label: 'Abgaskrümmer',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    pos: [exPt.x, exPt.y, exPt.z],
    explode: [0, 0.14, 0]
  });
  addPart(root, new THREE.CylinderGeometry(0.026, 0.026, 0.16, 14).rotateZ(Math.PI / 2), M.abgas, {
    partId: 'downpipe',
    label: 'Downpipe',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    pos: [rearX + 0.05, exPt.y, -0.08],
    explode: [0.06, 0.14, -0.04]
  });

  addAccessoryDrive(root, M, frontX - 0.02, 0, 0, k);
  addFlywheelClutchStarter(root, M, rearX, 0, 0, 0.12, k);

  const isTurbo = preset.aspiration === 'turbo' || (parts && parts.turboCharger && parts.turboCharger !== 'tc_none');
  const isSuper = preset.aspiration === 'supercharger' || (parts && parts.superCharger && parts.superCharger !== 'sc_none');
  if (isTurbo || isSuper) {
    addForcedInduction(root, M, {
      isTurbo,
      isSuper,
      isTwin: Boolean(parts && /twin|quad/.test(parts.turboCharger || '')),
      isDiesel: false,
      isMultiBank: false,
      coreBox: new THREE.Box3(new THREE.Vector3(-totalLen * 0.5, -R * 1.3, -R * 1.3), new THREE.Vector3(totalLen * 0.5, R * 1.3, R * 1.3)),
      intakePt: new THREE.Vector3(frontX - 0.03, -R * 1.45, 0.06),
      exhaustPt: exPt,
      frontX,
      crankY: 0,
      crankZ: 0,
      k
    });
  }
}

export function buildCustomEngineModel(preset, parts = null) {
  const M = makeMats();
  const scene = new THREE.Group();
  const root = new THREE.Group();
  root.name = (preset && preset.id) || 'custom-engine';
  root.rotation.x = -Math.PI / 2;
  root.userData = {
    engine: root.name,
    label: (preset && preset.name) || 'Custom-Motor',
    meta: { cycle: 720, cyl: [] }
  };
  scene.add(root);

  const p = preset || { type: 'inline', cylinders: 4, boreMm: 86, strokeMm: 86, rodLengthMm: 144 };
  if (p.type === 'rotary') {
    buildRotaryCustom(root, M, p, parts);
  } else if (p.type === 'radial') {
    buildRadialCustom(root, M, p, parts);
  } else {
    buildReciprocatingCustom(root, M, p, parts);
  }
  return { scene };
}
