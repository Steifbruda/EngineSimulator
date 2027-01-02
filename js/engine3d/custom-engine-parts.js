// Wiederverwendbare CAD-Geometrie- und Baugruppen-Generatoren für prozedurale Custom-3D-Motoren.
// Exakte Materialpalette, Orientierung und Detailtiefe der 63 Blender-GLB-Detailmodelle:
//   - root.rotation.x = -Math.PI / 2 (Modellraum: -X vorne, +X Schwungrad, +Z oben, -Y Ansaugseite bei Reihe, +Y Abgasseite)
//   - FrontSide für alle Materialien (kein milchig-doppelwandiges Überlappen transparenter Gehäuse)
//   - Determinanten-erhaltende Extrusion (extrudeYZ) für saubere Außen-Normalen
import * as THREE from '../vendor/three/three.module.min.js';
import { mergeGeometries } from '../vendor/three/BufferGeometryUtils.js';

export const RAD = Math.PI / 180;
export const TAU = Math.PI * 2;
export const AXIS_X = new THREE.Vector3(1, 0, 0);
export const AXIS_Y = new THREE.Vector3(0, 1, 0);
export const AXIS_Z = new THREE.Vector3(0, 0, 1);

export function normGeo(g) {
  const out = g.index ? g.toNonIndexed() : g.clone();
  if (!out.attributes.normal) out.computeVertexNormals();
  for (const name of Object.keys(out.attributes)) {
    if (name !== 'position' && name !== 'normal') out.deleteAttribute(name);
  }
  return out;
}

function flipWinding(geo) {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1);
    pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
    pos.setXYZ(i + 2, x1, y1, z1);
    if (norm) {
      const nx1 = norm.getX(i + 1), ny1 = norm.getY(i + 1), nz1 = norm.getZ(i + 1);
      norm.setXYZ(i + 1, norm.getX(i + 2), norm.getY(i + 2), norm.getZ(i + 2));
      norm.setXYZ(i + 2, nx1, ny1, nz1);
    }
  }
  pos.needsUpdate = true;
  if (norm) norm.needsUpdate = true;
  return geo;
}

export function merge(list) {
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

// Exakte lineare RGB-PBR-Palette der Blender-GLB-Modelle (FrontSide!)
export function makeMats() {
  const m = (name, r, g, b, metalness, roughness, extra = {}) => {
    const color = new THREE.Color().setRGB(r, g, b);
    const mat = new THREE.MeshStandardMaterial({ color, metalness, roughness, side: THREE.FrontSide, ...extra });
    mat.name = name;
    return mat;
  };
  return {
    stahl: m('stahl', 0.55, 0.57, 0.60, 1.00, 0.28),
    stahl_dunkel: m('stahl_dunkel', 0.16, 0.17, 0.19, 0.90, 0.42),
    messing: m('messing', 0.80, 0.60, 0.25, 1.00, 0.30),
    kolben: m('kolben', 0.78, 0.76, 0.72, 1.00, 0.30),
    grauguss: m('grauguss', 0.23, 0.25, 0.28, 0.75, 0.55),
    alu_guss: m('alu_guss', 0.62, 0.64, 0.66, 0.85, 0.48),
    alu_glatt: m('alu_glatt', 0.80, 0.81, 0.83, 1.00, 0.25),
    rot: m('rot', 0.50, 0.02, 0.02, 0.30, 0.35),
    dichtung: m('dichtung', 0.45, 0.27, 0.12, 0.60, 0.50),
    abgas: m('abgas', 0.50, 0.42, 0.36, 1.00, 0.36),
    kunststoff: m('kunststoff', 0.03, 0.03, 0.03, 0.00, 0.42),
    gummi: m('gummi', 0.02, 0.02, 0.02, 0.00, 0.75),
    keramik: m('keramik', 0.90, 0.89, 0.85, 0.00, 0.20),
    filter: m('filter', 0.52, 0.03, 0.03, 0.00, 0.85),
    kupfer: m('kupfer', 0.85, 0.42, 0.20, 1.00, 0.28),
    zinkguss: m('zinkguss', 0.50, 0.52, 0.53, 0.90, 0.38)
  };
}

export function addPart(root, geo, material, {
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

// Exakte Kurbeltrieb-Kinematik wie in engine-models.js
export function sliderCrank(c, deg) {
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

// Extrudiert ein 2D-Shape (u = Y, v = Z) entlang X um xCenter.
// Matrix hat det = +1: (u, v, w) -> (xCenter + w, u, v), alle FrontSide-Normalen zeigen nach außen!
export function extrudeYZ(shape, depth, xCenter = 0, bevel = 0, bevelSegments = 2, curveSegments = 10) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments,
    curveSegments
  });
  g.translate(0, 0, -depth * 0.5);
  const m = new THREE.Matrix4().makeBasis(AXIS_Y, AXIS_Z, AXIS_X);
  m.setPosition(xCenter, 0, 0);
  g.applyMatrix4(m);
  g.computeVertexNormals();
  return g;
}

export function makeRoundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.max(0.0005, Math.min(r, hw * 0.95, hh * 0.95));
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

// Wasserdichter Hohlzylinder entlang Z (zentriert um z = 0) mit echter Wandstärke (FrontSide!)
export function makeHollowCylinderGeo(rOuter, rInner, height, segs = 28) {
  const hh = height * 0.5;
  const rIn = Math.min(rInner, rOuter * 0.96);
  const pts = [
    new THREE.Vector2(rIn, -hh),
    new THREE.Vector2(rOuter, -hh),
    new THREE.Vector2(rOuter, hh),
    new THREE.Vector2(rIn, hh),
    new THREE.Vector2(rIn, -hh)
  ];
  const g = new THREE.LatheGeometry(pts, segs);
  g.rotateX(Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

// Gelochtes/gespeichtes Stirnrad in YZ-Ebene (Achse X) — Look wie im Referenz-GLB
export function makeSpokedSprocketGeo(pitchR, thickness, teeth = 28, boreR = 0.008, holeCount = 6) {
  const outerR = pitchR + (pitchR * Math.PI) / (teeth * 2.2);
  const rootR = Math.max(boreR + 0.003, pitchR - (pitchR * Math.PI) / (teeth * 2.1));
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

  const bR = Math.min(Math.max(0.001, boreR), rootR * 0.45);
  if (boreR > 0.001) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, bR, 0, TAU, true);
    shape.holes.push(hole);
  }

  // Kreisförmige Erleichterungsbohrungen wie im Referenz-GLB
  if (holeCount > 0 && rootR > bR * 2.1 && rootR > 0.018) {
    const ringR = (bR + rootR * 0.86) * 0.5;
    const radialSpace = (rootR * 0.84 - bR) * 0.46;
    const tangSpace = (ringR * Math.sin(Math.PI / holeCount)) * 0.62;
    const hR = Math.min(radialSpace, tangSpace);
    if (hR > 0.003) {
      for (let i = 0; i < holeCount; i++) {
        const a = (i * TAU) / holeCount;
        const hp = new THREE.Path();
        hp.absarc(Math.cos(a) * ringR, Math.sin(a) * ringR, hR, 0, TAU, true);
        shape.holes.push(hp);
      }
    }
  }

  const plate = extrudeYZ(shape, thickness * 0.86, 0, Math.min(0.0007, thickness * 0.08), 1, 6);
  const hubR = Math.min(rootR * 0.42, Math.max(bR + 0.004, bR * 1.45));
  if (hubR > bR + 0.001) {
    const hub = makeHollowCylinderGeo(hubR, bR, thickness * 1.32, 20);
    hub.rotateY(Math.PI / 2);
    return merge([plate, hub]);
  }
  return plate;
}

// Gelochte, gestufte Riemenscheibe mit Außenborden in YZ-Ebene (Achse X)
export function makeSpokedPulleyGeo(outerR, thickness, boreR = 0.008, holeCount = 6) {
  const bR = Math.min(Math.max(0.002, boreR), outerR * 0.32);
  const innerR = outerR * 0.82;
  const webShape = new THREE.Shape();
  webShape.absarc(0, 0, innerR, 0, TAU, false);
  const centerHole = new THREE.Path();
  centerHole.absarc(0, 0, bR, 0, TAU, true);
  webShape.holes.push(centerHole);

  if (holeCount > 0 && innerR > bR * 2.2 && outerR > 0.024) {
    const ringR = (bR + innerR * 0.90) * 0.5;
    const hR = Math.min((innerR * 0.88 - bR) * 0.44, ringR * Math.sin(Math.PI / holeCount) * 0.58);
    if (hR > 0.0028) {
      for (let i = 0; i < holeCount; i++) {
        const a = (i * TAU) / holeCount;
        const hp = new THREE.Path();
        hp.absarc(Math.cos(a) * ringR, Math.sin(a) * ringR, hR, 0, TAU, true);
        webShape.holes.push(hp);
      }
    }
  }

  const web = extrudeYZ(webShape, thickness * 0.48, 0, 0.0005, 1, 20);
  const rimPts = [
    new THREE.Vector2(innerR * 0.97, -thickness * 0.5),
    new THREE.Vector2(outerR * 1.04, -thickness * 0.5),
    new THREE.Vector2(outerR * 1.04, -thickness * 0.36),
    new THREE.Vector2(outerR * 0.97, -thickness * 0.34),
    new THREE.Vector2(outerR * 0.97, thickness * 0.34),
    new THREE.Vector2(outerR * 1.04, thickness * 0.36),
    new THREE.Vector2(outerR * 1.04, thickness * 0.5),
    new THREE.Vector2(innerR * 0.97, thickness * 0.5),
    new THREE.Vector2(innerR * 0.97, -thickness * 0.5)
  ];
  const rim = new THREE.LatheGeometry(rimPts, 28);
  rim.rotateZ(-Math.PI / 2);
  const hub = makeHollowCylinderGeo(Math.max(bR + 0.004, outerR * 0.28), bR, thickness * 0.92, 18);
  hub.rotateY(Math.PI / 2);
  return merge([web, rim, hub]);
}

// Exakte 2D-Tangenten-Hüllkurve (konvexe Schleife) um 2+ Kreise in YZ-Ebene ({ y, z, r })
export function computeBeltLoop(circles, arcStepRad = 0.22) {
  if (!circles || circles.length < 2) return [];
  // Sortiere Kreise CCW um ihren Schwerpunkt
  let cy = 0, cz = 0;
  for (const c of circles) { cy += c.y; cz += c.z; }
  cy /= circles.length; cz /= circles.length;
  const ordered = [...circles].sort((a, b) => Math.atan2(a.z - cz, a.y - cy) - Math.atan2(b.z - cz, b.y - cy));

  const n = ordered.length;
  const tangents = [];
  for (let i = 0; i < n; i++) {
    const a = ordered[i];
    const b = ordered[(i + 1) % n];
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const d = Math.hypot(dy, dz);
    if (d < 1e-5) continue;
    const baseAng = Math.atan2(dz, dy);
    const dr = Math.max(-0.98, Math.min(0.98, (a.r - b.r) / d));
    // Rechte äußere Tangente für CCW-Reihenfolge (zeigt weg vom Inneren)
    const nAng = baseAng - Math.acos(dr);
    tangents.push({
      i,
      j: (i + 1) % n,
      nAng,
      p0: [a.y + Math.cos(nAng) * a.r, a.z + Math.sin(nAng) * a.r],
      p1: [b.y + Math.cos(nAng) * b.r, b.z + Math.sin(nAng) * b.r]
    });
  }

  const pts = [];
  for (let i = 0; i < tangents.length; i++) {
    const prev = tangents[(i - 1 + tangents.length) % tangents.length];
    const curr = tangents[i];
    const c = ordered[curr.i];
    let a0 = prev.nAng;
    let a1 = curr.nAng;
    while (a1 < a0) a1 += TAU;
    const span = a1 - a0;
    const steps = Math.max(2, Math.ceil(span / arcStepRad));
    for (let s = 0; s <= steps; s++) {
      const a = a0 + (s / steps) * span;
      pts.push([c.y + Math.cos(a) * c.r, c.z + Math.sin(a) * c.r]);
    }
    pts.push(curr.p1);
  }
  return pts;
}

function sampleClosedPolyline(pts, stepDist) {
  if (!pts.length) return [];
  const cum = [0];
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum.push(total);
  }
  const count = Math.max(12, Math.round(total / stepDist));
  const actualStep = total / count;
  const out = [];
  let seg = 0;
  for (let k = 0; k < count; k++) {
    const target = k * actualStep;
    while (seg < pts.length - 1 && cum[seg + 1] < target) seg++;
    const a = pts[seg];
    const b = pts[(seg + 1) % pts.length];
    const segLen = Math.max(1e-6, cum[seg + 1] - cum[seg]);
    const t = Math.max(0, Math.min(1, (target - cum[seg]) / segLen));
    const y = a[0] + (b[0] - a[0]) * t;
    const z = a[1] + (b[1] - a[1]) * t;
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    out.push({ y, z, ang });
  }
  return out;
}

// Echte Rollen-Steuerkette aus einzelnen Gliedern (Laschen + Bolzen) entlang der Tangenten-Hüllkurve
export function makeRollerChainGeo(circles, xCenter, linkPitch = 0.0085, chainW = 0.009, linkH = 0.0068) {
  const loop = computeBeltLoop(circles, 0.25);
  const samples = sampleClosedPolyline(loop, linkPitch);
  const geos = [];
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const isOuter = i % 2 === 0;
    const plateW = isOuter ? chainW * 1.16 : chainW * 0.84;
    const plateT = Math.max(0.0009, chainW * 0.13);
    // Zwei seitliche Laschen
    for (const sgn of [-1, 1]) {
      const plate = new THREE.BoxGeometry(plateT, linkPitch * 1.24, linkH * (isOuter ? 1.0 : 0.86));
      plate.rotateX(s.ang);
      plate.translate(xCenter + sgn * (plateW * 0.5 - plateT * 0.5), s.y, s.z);
      geos.push(plate);
    }
    // Rollenbolzen
    const pin = new THREE.CylinderGeometry(linkH * 0.28, linkH * 0.28, plateW * 1.06, 6);
    pin.rotateZ(Math.PI / 2);
    pin.translate(xCenter, s.y, s.z);
    geos.push(pin);
  }
  return merge(geos);
}

// Flacher, eng anliegender Keilrippenriemen entlang der exakten Tangenten-Hüllkurve
export function makeFlatBeltGeo(circles, xCenter, beltW = 0.011, beltT = 0.0038) {
  const loop = computeBeltLoop(circles, 0.18);
  if (loop.length < 3) return new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const outer = new THREE.Shape();
  const inner = new THREE.Path();
  for (let i = 0; i < loop.length; i++) {
    const prev = loop[(i - 1 + loop.length) % loop.length];
    const curr = loop[i];
    const next = loop[(i + 1) % loop.length];
    const tx = next[0] - prev[0];
    const ty = next[1] - prev[1];
    const len = Math.max(1e-6, Math.hypot(tx, ty));
    // Normale zeigt für CCW-Schleife nach rechts (= außen)
    const nx = ty / len;
    const ny = -tx / len;
    const ox = curr[0] + nx * beltT;
    const oy = curr[1] + ny * beltT;
    const ix = curr[0];
    const iy = curr[1];
    if (i === 0) {
      outer.moveTo(ox, oy);
      inner.moveTo(ix, iy);
    } else {
      outer.lineTo(ox, oy);
      inner.lineTo(ix, iy);
    }
  }
  outer.closePath();
  inner.closePath();
  outer.holes.push(inner);
  return extrudeYZ(outer, beltW, xCenter, 0, 1, 4);
}

// Echte 3D-Schraubenfeder entlang Z (dir=+1: z=0 unten am Kopf bis z=+height oben am Teller; dir=-1: hängend)
export function makeHelicalSpringGeo(radius, height, turns = 4.5, wireR = 0.0018, segs = 36, dir = 1) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = t * turns * TAU;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, dir * t * height));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, wireR, 6, false);
}

// Detaillierter Lathe-Kolben mit 3 eingedrehten Ringnuten, Ventiltaschen/Mulde & Bolzenaugen
export function makePistonGeo(boreR, compH, skirtH, isDiesel) {
  const r = boreR * 0.965;
  const gR = r * 0.89;
  const top = compH;
  const bot = -skirtH;
  const n1 = top - compH * 0.22;
  const n2 = top - compH * 0.42;
  const n3 = top - compH * 0.62;
  const nw = Math.max(0.0016, boreR * 0.055);
  const pts = [
    new THREE.Vector2(r * 0.86, bot),
    new THREE.Vector2(r * 0.99, bot),
    new THREE.Vector2(r, bot + skirtH * 0.72),
    new THREE.Vector2(r, n3 - nw * 0.5),
    new THREE.Vector2(gR, n3 - nw * 0.5),
    new THREE.Vector2(gR, n3 + nw * 0.5),
    new THREE.Vector2(r, n3 + nw * 0.5),
    new THREE.Vector2(r, n2 - nw * 0.5),
    new THREE.Vector2(gR, n2 - nw * 0.5),
    new THREE.Vector2(gR, n2 + nw * 0.5),
    new THREE.Vector2(r, n2 + nw * 0.5),
    new THREE.Vector2(r, n1 - nw * 0.5),
    new THREE.Vector2(gR, n1 - nw * 0.5),
    new THREE.Vector2(gR, n1 + nw * 0.5),
    new THREE.Vector2(r, n1 + nw * 0.5),
    new THREE.Vector2(r * 0.985, top - 0.0015),
    new THREE.Vector2(r * 0.93, top)
  ];
  if (isDiesel) {
    // Ausgeprägte Omega-Verbrennungsmulde
    pts.push(
      new THREE.Vector2(r * 0.62, top),
      new THREE.Vector2(r * 0.54, top - compH * 0.28),
      new THREE.Vector2(r * 0.16, top - compH * 0.22),
      new THREE.Vector2(0, top - compH * 0.14)
    );
  } else {
    pts.push(new THREE.Vector2(0, top + compH * 0.03));
  }
  const body = new THREE.LatheGeometry(pts, 28);
  body.rotateX(Math.PI / 2);
  const bossL = new THREE.CylinderGeometry(boreR * 0.28, boreR * 0.28, boreR * 0.34, 14).rotateZ(Math.PI / 2);
  bossL.translate(-boreR * 0.58, 0, 0);
  const bossR = bossL.clone();
  bossR.translate(boreR * 1.16, 0, 0);
  return merge([body, bossL, bossR]);
}

// Konisches H-Schaft-Pleuel mit separatem Lagerdeckel & ARP-Schrauben
export function makeConrodParts(root, M, { idx, pos, quat, rodM, boreR, explode, cylIdx }) {
  const smallR = Math.max(0.007, boreR * 0.24);
  const bigR = Math.max(0.011, boreR * 0.38);
  const beamT = Math.max(0.006, boreR * 0.20);
  const shaftL = Math.max(0.012, rodM - bigR - smallR * 0.7);

  // Hauptkörper + oberes Auge + oberer Lagerhalbkreis
  const small = makeHollowCylinderGeo(smallR, smallR * 0.62, beamT * 1.2, 16);
  small.rotateY(Math.PI / 2);
  const flangeF = new THREE.BoxGeometry(beamT * 1.08, smallR * 0.52, shaftL);
  flangeF.translate(0, (smallR + bigR * 0.85) * 0.22, -smallR * 0.5 - shaftL * 0.5);
  const flangeB = new THREE.BoxGeometry(beamT * 1.08, smallR * 0.52, shaftL);
  flangeB.translate(0, -(smallR + bigR * 0.85) * 0.22, -smallR * 0.5 - shaftL * 0.5);
  const web = new THREE.BoxGeometry(beamT * 0.42, (smallR + bigR) * 0.62, shaftL);
  web.translate(0, 0, -smallR * 0.5 - shaftL * 0.5);
  const bigTop = new THREE.CylinderGeometry(bigR * 1.22, bigR * 1.22, beamT * 1.32, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
  bigTop.rotateX(Math.PI * 0.5);
  bigTop.translate(0, 0, -rodM);
  const bigBoss = new THREE.BoxGeometry(beamT * 1.32, bigR * 2.7, bigR * 0.85);
  bigBoss.translate(0, 0, -rodM + bigR * 0.42);
  addPart(root, merge([small, flangeF, flangeB, web, bigTop, bigBoss]), M.stahl, {
    partId: `conrod_${idx}`,
    label: `H-Schaft-Pleuel ${idx}`,
    group: 'Kurbeltrieb',
    pos,
    quat,
    explode,
    k: { t: 'rod', c: cylIdx }
  });

  // Geteilter Lagerdeckel unten
  const capArc = new THREE.CylinderGeometry(bigR * 1.22, bigR * 1.22, beamT * 1.30, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
  capArc.rotateX(-Math.PI * 0.5);
  capArc.translate(0, 0, -rodM);
  const capLug = new THREE.BoxGeometry(beamT * 1.30, bigR * 2.7, bigR * 0.55);
  capLug.translate(0, 0, -rodM - bigR * 0.28);
  addPart(root, merge([capArc, capLug]), M.stahl, {
    partId: `conrod_cap_${idx}`,
    label: `Pleuellagerdeckel ${idx}`,
    group: 'Kurbeltrieb',
    pos,
    quat,
    explode,
    k: { t: 'rod', c: cylIdx }
  });

  // 2 ARP-Pleuelschrauben
  const boltGeos = [];
  for (const sgn of [-1, 1]) {
    const b = new THREE.CylinderGeometry(beamT * 0.22, beamT * 0.22, bigR * 1.65, 8).rotateX(Math.PI / 2);
    b.translate(0, sgn * bigR * 1.15, -rodM + bigR * 0.12);
    boltGeos.push(b);
  }
  addPart(root, merge(boltGeos), M.stahl_dunkel, {
    partId: `conrod_bolts_${idx}`,
    label: `Pleuelschrauben ${idx}`,
    group: 'Kurbeltrieb',
    pos,
    quat,
    explode,
    k: { t: 'rod', c: cylIdx }
  });

  // Messing-Pleuellagerschale
  const brg = makeHollowCylinderGeo(bigR * 0.94, bigR * 0.78, beamT * 1.18, 18);
  brg.rotateY(Math.PI / 2);
  brg.translate(0, 0, -rodM);
  addPart(root, brg, M.messing, {
    partId: `conrod_bearing_${idx}`,
    label: `Pleuellagerschale ${idx}`,
    group: 'Kurbeltrieb',
    pos,
    quat,
    explode,
    k: { t: 'rod', c: cylIdx }
  });
}

// Skulptierte, abgefaste Kurbelwellen-Wange / Gegengewicht (Tropfen-/Fächerform statt Box!)
export function makeCrankWebGeo(rM, mainR, thickness) {
  const s = new THREE.Shape();
  const cwR = Math.max(rM * 1.18, mainR * 1.85);
  const pinR = Math.max(mainR * 0.95, rM * 0.44);
  s.absarc(0, 0, cwR, Math.PI * 0.52, Math.PI * 1.48, false);
  // Verjüngter Hals hinauf zum Hubzapfen
  s.quadraticCurveTo(pinR * 1.35, rM * 0.35, pinR, rM);
  s.absarc(0, rM, pinR, 0, Math.PI, false);
  s.quadraticCurveTo(-pinR * 1.35, rM * 0.35, -cwR * Math.cos(Math.PI * 0.48), cwR * Math.sin(Math.PI * 0.48));
  s.closePath();
  // Hinweis: shape u = Y, v = Z => extrudeYZ legt Gegengewicht exakt auf -Z und Hubzapfen auf +Z!
  return extrudeYZ(s, thickness, 0, Math.min(0.0022, thickness * 0.16), 2, 12);
}

// Ventile, Nockenwelle, Nockenwellen-Lagerbrücke, Zündkerze, COP-Zündspule
export function makeValveGeo(headR, stemLen) {
  const head = new THREE.ConeGeometry(headR, headR * 0.45, 16).rotateX(Math.PI / 2);
  head.translate(0, 0, headR * 0.22);
  const stem = new THREE.CylinderGeometry(headR * 0.18, headR * 0.18, stemLen, 10).rotateX(Math.PI / 2);
  stem.translate(0, 0, stemLen * 0.5 + headR * 0.25);
  return merge([head, stem]);
}

export function makeCamshaftGeo(length, baseR, lobeXs, phaseOff = 0) {
  const bar = new THREE.CylinderGeometry(baseR, baseR, length, 16).rotateZ(Math.PI / 2);
  const geos = [bar];
  const lobeT = Math.min(0.015, Math.max(0.008, length / Math.max(6, lobeXs.length * 6)));
  for (let idx = 0; idx < lobeXs.length; idx++) {
    const lx = lobeXs[idx];
    const a = phaseOff + idx * 1.65;
    for (const off of [-0.012, 0.012]) {
      const s = new THREE.Shape();
      s.absarc(0, 0, baseR * 1.12, Math.PI * 0.18, Math.PI * 1.82, false);
      s.quadraticCurveTo(baseR * 1.85, baseR * 0.55, baseR * 1.72, 0);
      s.quadraticCurveTo(baseR * 1.85, -baseR * 0.55, baseR * 1.12 * Math.cos(Math.PI * 0.18), baseR * 1.12 * Math.sin(Math.PI * 0.18));
      s.closePath();
      const lobe = extrudeYZ(s, lobeT, 0, 0.0005, 1, 8);
      lobe.rotateX(a);
      lobe.translate(lx + off * (length / 0.58), 0, 0);
      geos.push(lobe);
    }
  }
  return merge(geos);
}

// Bogen-Lagerbrücke über einer Nockenwelle
export function makeCamCapGeo(camR, width, thickness) {
  const outer = new THREE.Shape();
  const hw = width * 0.5;
  const r = camR * 1.48;
  outer.moveTo(-hw, 0);
  outer.lineTo(-r, 0);
  outer.absarc(0, 0, r, Math.PI, 0, true);
  outer.lineTo(hw, 0);
  outer.lineTo(hw, r * 0.55);
  outer.quadraticCurveTo(hw, r * 1.28, 0, r * 1.38);
  outer.quadraticCurveTo(-hw, r * 1.28, -hw, r * 0.55);
  outer.closePath();
  return extrudeYZ(outer, thickness, 0, 0.0008, 1, 10);
}

// Falten-Kegelfilter (30 scharfe Akkordeon-Falten wie im Referenz-GLB!)
// Ursprung = Hals-Basis; dir = Richtung der Kegelspitze (default +Z bzw. beliebig)
export function makePleatedFilterParts(root, M, {
  suffix = '',
  origin,
  dir = new THREE.Vector3(-1, 0, 0),
  neckR = 0.028,
  baseR = 0.044,
  topR = 0.032,
  len = 0.068,
  pleats = 28,
  explode = [-0.14, 0, 0],
  withHose = true,
  label = 'Sport-Luftfilter (Faltenkegel)'
}) {
  const dNorm = dir.clone().normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(AXIS_Z, dNorm);

  // 1. Gummimuffe + Schlauchschelle (air_filter_base / intake_hose)
  const neckLen = withHose ? Math.max(0.014, neckR * 0.65) : Math.max(0.008, neckR * 0.25);
  if (withHose) {
    const hosePts = [
      new THREE.Vector2(neckR * 0.96, 0),
      new THREE.Vector2(neckR * 1.12, 0),
      new THREE.Vector2(neckR * 1.12, neckLen),
      new THREE.Vector2(baseR * 0.98, neckLen * 1.12),
      new THREE.Vector2(0, neckLen * 1.12),
      new THREE.Vector2(0, 0)
    ];
    const hoseGeo = new THREE.LatheGeometry(hosePts, 24);
    hoseGeo.rotateX(Math.PI / 2);
    const clampGeo = new THREE.TorusGeometry(neckR * 1.15, Math.max(0.0018, neckR * 0.06), 6, 24);
    clampGeo.translate(0, 0, neckLen * 0.35);
    addPart(root, hoseGeo, M.gummi, {
      partId: `air_filter_base${suffix}`,
      label: 'Filter-Anschlussmuffe',
      group: 'Ansaugung',
      workshopGroup: 'intake',
      pos: [origin.x, origin.y, origin.z],
      quat,
      explode
    });
    addPart(root, clampGeo, M.stahl, {
      partId: `air_filter_clamp${suffix}`,
      label: 'Schlauchschelle',
      group: 'Ansaugung',
      workshopGroup: 'intake',
      pos: [origin.x, origin.y, origin.z],
      quat,
      explode
    });
  }

  // 2. Akkordeon-Falten-Kegel (BufferGeometry, non-indexed für knackige Lichtkanten!)
  const coneStart = neckLen * 0.95;
  const coneLen = Math.max(0.025, len);
  const segs = pleats * 2;
  const amp = Math.max(0.0032, baseR * 0.14);
  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * TAU;
    const a1 = ((i + 1) / segs) * TAU;
    const r0b = baseR + (i % 2 === 0 ? amp : -amp);
    const r1b = baseR + ((i + 1) % 2 === 0 ? amp : -amp);
    const r0t = topR + (i % 2 === 0 ? amp * 0.85 : -amp * 0.85);
    const r1t = topR + ((i + 1) % 2 === 0 ? amp * 0.85 : -amp * 0.85);
    const p00 = [Math.cos(a0) * r0b, Math.sin(a0) * r0b, coneStart];
    const p10 = [Math.cos(a1) * r1b, Math.sin(a1) * r1b, coneStart];
    const p01 = [Math.cos(a0) * r0t, Math.sin(a0) * r0t, coneStart + coneLen];
    const p11 = [Math.cos(a1) * r1t, Math.sin(a1) * r1t, coneStart + coneLen];
    pushTri(p00, p10, p11);
    pushTri(p00, p11, p01);
  }
  const coneGeo = new THREE.BufferGeometry();
  coneGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  coneGeo.computeVertexNormals();
  coneGeo.computeBoundingBox();
  coneGeo.computeBoundingSphere();

  addPart(root, coneGeo, M.filter, {
    partId: `air_filter${suffix}`,
    label,
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [origin.x, origin.y, origin.z],
    quat,
    explode
  });

  // 3. Abgesetzte Endkappe (kunststoff)
  const capH = Math.max(0.005, coneLen * 0.14);
  const capGeo = new THREE.CylinderGeometry(topR * 0.96, topR * 1.12, capH, 24).rotateX(Math.PI / 2);
  capGeo.translate(0, 0, coneStart + coneLen + capH * 0.35);
  addPart(root, capGeo, M.kunststoff, {
    partId: `air_filter_cap${suffix}`,
    label: 'Filter-Endkappe',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [origin.x, origin.y, origin.z],
    quat,
    explode
  });
}

// Bar-and-Plate Front-Ladeluftkühler mit echten Flachrohren, Zickzack-Wellrippen & konischen Endkästen!
export function makeIntercoolerParts(root, M, {
  suffix = '',
  xCenter,
  yCenter = 0,
  zCenter = -0.01,
  coreW = 0.42,
  coreH = 0.14,
  coreD = 0.056,
  k = 1.0,
  dualInlet = false
}) {
  void dualInlet;
  const tubeCount = 7;
  const tubeH = (coreH / tubeCount) * 0.42;
  const gapH = (coreH - tubeH * tubeCount) / Math.max(1, tubeCount - 1);

  // 1. Horizontale Flachrohre (alu_glatt)
  const tubeGeos = [];
  for (let i = 0; i < tubeCount; i++) {
    const z = zCenter - coreH * 0.5 + tubeH * 0.5 + i * (tubeH + gapH);
    const bar = new THREE.BoxGeometry(coreD, coreW, tubeH);
    bar.translate(xCenter, yCenter, z);
    tubeGeos.push(bar);
  }
  addPart(root, merge(tubeGeos), M.alu_glatt, {
    partId: `intercooler_tubes${suffix}`,
    label: 'Ladeluftkühler-Kühlrohre',
    group: 'Ladeluft',
    workshopGroup: 'intercooling',
    explode: [-0.20, 0, 0]
  });

  // 2. Zickzack-Wellrippen zwischen allen Rohren (alu_guss) — markanter Gitter-Look!
  const finGeos = [];
  const zigCount = Math.max(16, Math.round((coreW / 0.42) * 28));
  const finPitch = coreW / zigCount;
  const finT = Math.max(0.0012, finPitch * 0.14);
  const finD = coreD * 0.88;
  for (let i = 0; i < tubeCount - 1; i++) {
    const zBot = zCenter - coreH * 0.5 + tubeH + i * (tubeH + gapH);
    const zMid = zBot + gapH * 0.5;
    const diagLen = Math.hypot(finPitch * 0.5, gapH);
    const tilt = Math.atan2(gapH, finPitch * 0.5);
    for (let j = 0; j < zigCount; j++) {
      const y0 = yCenter - coreW * 0.5 + j * finPitch;
      for (const half of [0, 1]) {
        const fin = new THREE.BoxGeometry(finD, diagLen * 1.02, finT);
        fin.rotateX(half === 0 ? tilt : -tilt);
        fin.translate(xCenter, y0 + (half + 0.5) * finPitch * 0.5, zMid);
        finGeos.push(fin);
      }
    }
  }
  addPart(root, merge(finGeos), M.alu_guss, {
    partId: `intercooler_fins${suffix}`,
    label: 'Ladeluftkühler-Kühlrippen',
    group: 'Ladeluft',
    workshopGroup: 'intercooling',
    explode: [-0.20, 0, 0]
  });

  // 3. Konisch abgeschrägte Endkästen mit nach hinten (+X) gerichteten Stutzen (exakt wie i4-sport/turbo-l.glb)
  const tankW = Math.max(0.036, 0.050 * k);
  const tankD = coreD * 1.18;
  const tankH = coreH * 1.10;
  const spigotR = Math.max(0.015, Math.min(0.026, 0.022 * k));
  const spigotLen = spigotR * 1.4;
  const spigotZ = zCenter + tankH * 0.04;

  const makeTank = (sideSign, partName) => {
    const s = new THREE.Shape();
    const yInner = 0;
    const yOuter = sideSign * tankW;
    const zBot = -tankH * 0.5;
    const zTop = tankH * 0.5;
    if (sideSign > 0) {
      s.moveTo(yInner, zBot);
      s.lineTo(yOuter * 0.65, zBot);
      s.lineTo(yOuter, zBot + tankH * 0.16);
      s.lineTo(yOuter, zTop - tankH * 0.16);
      s.lineTo(yOuter * 0.72, zTop);
      s.lineTo(yInner, zTop);
    } else {
      s.moveTo(yInner, zTop);
      s.lineTo(yOuter * 0.72, zTop);
      s.lineTo(yOuter, zTop - tankH * 0.16);
      s.lineTo(yOuter, zBot + tankH * 0.16);
      s.lineTo(yOuter * 0.65, zBot);
      s.lineTo(yInner, zBot);
    }
    s.closePath();
    const body = extrudeYZ(s, tankD, xCenter, 0.0025, 2, 4);
    body.translate(0, yCenter + sideSign * coreW * 0.5, zCenter);

    // Nach hinten (+X) gerichteter Anschlussstutzen
    const sX = xCenter + tankD * 0.50;
    const sY = yCenter + sideSign * (coreW * 0.5 + tankW * 0.48);
    const spigot = new THREE.CylinderGeometry(spigotR * 1.04, spigotR * 1.12, spigotLen, 18).rotateZ(Math.PI / 2);
    spigot.translate(sX + spigotLen * 0.35, sY, spigotZ);
    addPart(root, merge([body, spigot]), M.alu_guss, {
      partId: partName,
      label: `Ladeluftkühler-Endkasten ${sideSign < 0 ? 'links' : 'rechts'}`,
      group: 'Ladeluft',
      workshopGroup: 'intercooling',
      housing: true,
      explode: [-0.20, sideSign * 0.05, 0]
    });
    return new THREE.Vector3(sX + spigotLen * 0.85, sY, spigotZ);
  };

  const leftSpigot = makeTank(-1, `intercooler_tank_left${suffix}`);
  const rightSpigot = makeTank(1, `intercooler_tank_right${suffix}`);
  return {
    leftSpigot,
    coldSpigot: leftSpigot,
    rightSpigot,
    spigotR
  };
}

// Archimedische Spiral-Schneckengehäuse für Verdichter & Turbine
export function makeSpiralScrollGeo(baseR, tubeR0, tubeR1, steps = 28) {
  const pts = [];
  const geos = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * TAU * 0.98;
    const rr = baseR * (0.72 + t * 0.34);
    pts.push(new THREE.Vector3(0, Math.cos(a) * rr, Math.sin(a) * rr));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const segs = 28;
  const radSegs = 12;
  const posArr = [];
  const idxArr = [];
  const frames = curve.computeFrenetFrames(segs, false);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const r = tubeR0 + (tubeR1 - tubeR0) * t;
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radSegs; j++) {
      const th = (j / radSegs) * TAU;
      const sin = Math.sin(th);
      const cos = -Math.cos(th);
      const vx = p.x + r * (cos * N.x + sin * B.x);
      const vy = p.y + r * (cos * N.y + sin * B.y);
      const vz = p.z + r * (cos * N.z + sin * B.z);
      posArr.push(vx, vy, vz);
    }
  }
  const stride = radSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      idxArr.push(a, b, d, b, c, d);
    }
  }
  const scroll = new THREE.BufferGeometry();
  scroll.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  scroll.setIndex(idxArr);
  scroll.computeVertexNormals();
  geos.push(scroll);

  // Tangentialer Auslass-Stutzen am Ende der Spirale
  const endP = curve.getPointAt(1);
  const endTan = curve.getTangentAt(1).normalize();
  const outlet = new THREE.CylinderGeometry(tubeR1 * 0.92, tubeR1 * 0.98, tubeR1 * 1.6, 16);
  const qOut = new THREE.Quaternion().setFromUnitVectors(AXIS_Y, endTan);
  outlet.applyQuaternion(qOut);
  outlet.translate(endP.x + endTan.x * tubeR1 * 0.7, endP.y + endTan.y * tubeR1 * 0.7, endP.z + endTan.z * tubeR1 * 0.7);
  geos.push(outlet);

  const backing = new THREE.CylinderGeometry(baseR * 0.72, baseR * 0.72, tubeR1 * 0.85, 22).rotateZ(Math.PI / 2);
  geos.push(backing);
  return merge(geos);
}

export function makeImpellerGeo(r, blades = 10) {
  const hubPts = [
    new THREE.Vector2(r * 0.14, r * 0.34),
    new THREE.Vector2(r * 0.24, r * 0.12),
    new THREE.Vector2(r * 0.42, -r * 0.12),
    new THREE.Vector2(r * 0.92, -r * 0.18),
    new THREE.Vector2(r * 0.92, -r * 0.24),
    new THREE.Vector2(0, -r * 0.24),
    new THREE.Vector2(0, r * 0.34)
  ];
  const hub = new THREE.LatheGeometry(hubPts, 16);
  hub.rotateZ(Math.PI / 2);
  const geos = [hub];
  for (let i = 0; i < blades; i++) {
    const b = new THREE.BoxGeometry(r * 0.30, r * 0.56, r * 0.045);
    b.rotateY(0.45);
    b.translate(-r * 0.02, r * 0.50, 0);
    b.rotateX((i / blades) * TAU);
    geos.push(b);
  }
  return merge(geos);
}

// Kompletter Spiral-Turbolader im exakten units/turbo*.glb-Mount-Rahmen (+optionaler GLB-Swap in Engine3DView)
// Lokale Maße von units/turbo.glb (Scale 1.0):
//   compressor_housing: X [-0.086..-0.018], center [-0.052, 0, 0]
//   turbine_housing:    X [-0.001..+0.071], center [+0.035, 0, 0]
//   turbo_center:       X [-0.022..+0.012], r=0.035
export function makeTurboUnitParts(root, M, {
  suffix = '_1',
  pos,
  quat = new THREE.Quaternion(),
  scale = 1.0,
  mirrored = false,
  sideSign = 1,
  isDiesel = false,
  k = 1.0,
  crankZ = 0,
  labelSuffix = ''
}) {
  const zSign = mirrored ? -1 : 1;
  const explode = [0.04, sideSign * 0.18, 0.02];
  const toWorld = (lx, ly, lz) =>
    new THREE.Vector3(lx, ly, lz).multiplyScalar(scale).applyQuaternion(quat).add(pos);
  const r = 0.056 * scale;

  // Verdichtergehäuse (kalt, alu_guss, housing) + Ansaugtrichter Richtung -X
  const compScroll = makeSpiralScrollGeo(0.042 * scale, 0.012 * scale, 0.022 * scale);
  const compBell = makeHollowCylinderGeo(0.032 * scale, 0.025 * scale, 0.040 * scale, 20);
  compBell.rotateY(Math.PI / 2);
  compBell.translate(-0.020 * scale, 0, 0);
  const compGeo = merge([compScroll, compBell]);
  if (mirrored) {
    compGeo.scale(1, 1, -1);
    flipWinding(compGeo);
  }
  const compPos = toWorld(-0.052, 0, 0);
  addPart(root, compGeo, M.alu_guss, {
    partId: `compressor_housing${suffix}`,
    label: `Verdichtergehäuse${labelSuffix}`,
    group: 'Aufladung',
    workshopGroup: 'turbo',
    housing: true,
    pos: [compPos.x, compPos.y, compPos.z],
    quat,
    explode
  });

  // Turbinengehäuse (heiß, abgas, housing) + Auslassstutzen Richtung +X
  const turbScroll = makeSpiralScrollGeo(0.040 * scale, 0.012 * scale, 0.021 * scale);
  const turbOut = makeHollowCylinderGeo(0.030 * scale, 0.024 * scale, 0.038 * scale, 20);
  turbOut.rotateY(Math.PI / 2);
  turbOut.translate(0.020 * scale, 0, 0);
  const turbGeo = merge([turbScroll, turbOut]);
  if (mirrored) {
    turbGeo.scale(1, 1, -1);
    flipWinding(turbGeo);
  }
  const turbPos = toWorld(0.035, 0, 0);
  addPart(root, turbGeo, M.abgas, {
    partId: `turbine_housing${suffix}`,
    label: `Turbinengehäuse${labelSuffix}`,
    group: 'Abgas',
    workshopGroup: 'turbo',
    housing: true,
    pos: [turbPos.x, turbPos.y, turbPos.z],
    quat,
    explode
  });

  // Lagergehäuse (CHRA) + Druckdose
  const chraPos = toWorld(-0.005, 0, 0);
  addPart(root, new THREE.CylinderGeometry(0.030 * scale, 0.030 * scale, 0.034 * scale, 18).rotateZ(Math.PI / 2), M.grauguss, {
    partId: `turbo_center_housing${suffix}`,
    label: `Lagergehäuse (CHRA)${labelSuffix}`,
    group: 'Aufladung',
    workshopGroup: 'turbo',
    pos: [chraPos.x, chraPos.y, chraPos.z],
    quat,
    explode
  });
  const actPos = toWorld(-0.005, -0.024, -zSign * 0.088);
  const can = new THREE.CylinderGeometry(0.016 * scale, 0.016 * scale, 0.034 * scale, 14).rotateZ(Math.PI / 2);
  const rod = new THREE.CylinderGeometry(0.0028 * scale, 0.0028 * scale, 0.062 * scale, 8).rotateZ(Math.PI / 2);
  rod.translate(0.030 * scale, 0, 0);
  addPart(root, merge([can, rod]), M.stahl_dunkel, {
    partId: `boost_actuator${suffix}`,
    label: `Wastegate-Druckdose${labelSuffix}`,
    group: 'Aufladung',
    workshopGroup: 'turbo',
    pos: [actPos.x, actPos.y, actPos.z],
    quat,
    explode
  });

  // Rotierende Läufergruppe
  const cwPos = toWorld(-0.044, 0, 0);
  addPart(root, makeImpellerGeo(0.028 * scale, 10), M.alu_glatt, {
    partId: `compressor_wheel${suffix}`,
    label: `Verdichterrad (Billet)${labelSuffix}`,
    group: 'Aufladung',
    workshopGroup: 'turbo',
    pos: [cwPos.x, cwPos.y, cwPos.z],
    quat,
    explode,
    k: { t: 'spin', a: 'X' }
  });
  const twPos = toWorld(0.031, 0, 0);
  addPart(root, makeImpellerGeo(0.024 * scale, 9), M.stahl_dunkel, {
    partId: `turbine_wheel${suffix}`,
    label: `Turbinenrad${labelSuffix}`,
    group: 'Abgas',
    workshopGroup: 'turbo',
    pos: [twPos.x, twPos.y, twPos.z],
    quat,
    explode,
    k: { t: 'spin', a: 'X' }
  });
  const shPos = toWorld(-0.006, 0, 0);
  addPart(root, new THREE.CylinderGeometry(0.004 * scale, 0.004 * scale, 0.052 * scale, 10).rotateZ(Math.PI / 2), M.stahl, {
    partId: `turbo_shaft${suffix}`,
    label: `Turbolader-Welle${labelSuffix}`,
    group: 'Aufladung',
    workshopGroup: 'turbo',
    pos: [shPos.x, shPos.y, shPos.z],
    quat,
    explode,
    k: { t: 'spin', a: 'X' }
  });
  if (isDiesel) {
    const vtgPos = toWorld(0.023, 0, 0);
    addPart(root, makeSpokedSprocketGeo(0.026 * scale, 0.005 * scale, 11, 0.015 * scale, 0), M.stahl, {
      partId: `vtg_vanes${suffix}`,
      label: `VTG-Leitschaufeln (animiert)${labelSuffix}`,
      group: 'Aufladung',
      workshopGroup: 'turbo',
      pos: [vtgPos.x, vtgPos.y, vtgPos.z],
      quat,
      explode,
      k: { t: 'vtg' }
    });
  }

  // Mount-Deskriptor für asynchrones Nachladen der echten Blender-GLB-Einheit (units/turbo*.glb)
  if (!Array.isArray(root.userData.customUnitMounts)) root.userData.customUnitMounts = [];
  root.userData.customUnitMounts.push({
    unit: isDiesel ? (mirrored ? 'turbo-vtg-m' : 'turbo-vtg') : (mirrored ? 'turbo-m' : 'turbo'),
    pos: [pos.x, pos.y, pos.z],
    quat: [quat.x, quat.y, quat.z, quat.w],
    scale,
    sf: suffix,
    lb: labelSuffix,
    explode,
    replaceIds: [
      `compressor_housing${suffix}`,
      `turbine_housing${suffix}`,
      `turbo_center_housing${suffix}`,
      `compressor_wheel${suffix}`,
      `turbine_wheel${suffix}`,
      `turbo_shaft${suffix}`,
      `boost_actuator${suffix}`,
      `vtg_vanes${suffix}`
    ]
  });

  // Exakte Welt-Anschlusspunkte der units/turbo*.glb-Einheit
  const compInlet = toWorld(-0.086, 0, 0);
  const compOutlet = toWorld(-0.030, 0.058, zSign * 0.052);
  const compOutDir = new THREE.Vector3(-0.15, 0.88, zSign * 0.45).normalize().applyQuaternion(quat);
  const turbineInlet = toWorld(0.004, -0.044, zSign * 0.066);
  const turbOutlet = toWorld(0.071, 0, 0);

  // Gefalteter roter Kegelfilter direkt vorne am Verdichtereintritt (-X), exakt nach i4-sport/turbo-l.glb
  makePleatedFilterParts(root, M, {
    suffix,
    origin: compInlet,
    dir: new THREE.Vector3(-1, 0, 0),
    neckR: 0.034 * scale,
    baseR: 0.046 * scale,
    topR: 0.037 * scale,
    len: 0.064 * scale,
    pleats: 28,
    explode: [-0.08, sideSign * 0.18, 0.02],
    label: `Offener Falten-Luftfilter (Turbo)${labelSuffix}`
  });

  // V-Band-Schelle, geschmeidiger 90°-Auslassbogen & koaxiale vertikale Downpipe + Kat + Lambdasonde
  const pR = Math.max(0.015, 0.021 * scale);
  addPart(root, new THREE.TorusGeometry(0.034 * scale, 0.0045 * scale, 8, 22).rotateY(Math.PI / 2), M.stahl, {
    partId: `vband_clamp${suffix}`,
    label: `V-Band-Schelle${labelSuffix}`,
    group: 'Abgas',
    workshopGroup: 'exhaust',
    pos: [turbOutlet.x, turbOutlet.y, turbOutlet.z],
    explode
  });
  const dpX = turbOutlet.x + 0.044 * scale;
  const dpY = turbOutlet.y;
  const dpZTop = turbOutlet.z - 0.082 * scale;
  const outPts = [
    turbOutlet.clone(),
    new THREE.Vector3(turbOutlet.x + 0.034 * scale, dpY, turbOutlet.z - 0.014 * scale),
    new THREE.Vector3(dpX, dpY, dpZTop)
  ];
  addPart(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outPts), 16, pR, 12, false), M.abgas, {
    partId: `turbine_outlet_pipe${suffix}`,
    label: `Turbinen-Auslassbogen${labelSuffix}`,
    group: 'Abgas',
    workshopGroup: 'exhaust',
    explode
  });

  addVerticalDownpipeCat(root, M, {
    suffix,
    topPos: new THREE.Vector3(dpX, dpY, dpZTop),
    bottomZ: Math.min(crankZ - 0.04 * k, turbOutlet.z - 0.24 * scale),
    pipeR: pR,
    sideSign,
    k,
    explode
  });

  void r;
  return {
    compOutlet,
    compOutDir,
    turbineInlet,
    pipeR: pR
  };
}

// Geschlitzte Lichtmaschine mit sichtbarem Kupferrotor + gelochten Riemenscheiben + flachem Tangentenriemen
export function addAccessoryDrive(root, M, frontX, crankY, crankZ, k, opts = {}) {
  const crR = (opts.crankPulleyR || 0.058) * k;
  const wpY = opts.wpY ?? (crankY - 0.058 * k);
  const wpZ = opts.wpZ ?? (crankZ + 0.125 * k);
  const wpR = 0.043 * k;
  const altY = opts.altY ?? (crankY - 0.145 * k);
  const altZ = opts.altZ ?? (crankZ + 0.032 * k);
  const altR = 0.027 * k;

  // Kurbelwellen-Riemenscheibe (gelocht) + Zentralschraube
  addPart(root, makeSpokedPulleyGeo(crR, 0.015 * k, 0.012 * k, 6), M.stahl_dunkel, {
    partId: 'crank_pulley',
    label: 'Kurbelwellen-Riemenscheibe',
    group: 'Kurbeltrieb',
    pos: [frontX, crankY, crankZ],
    explode: [-0.08, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, new THREE.CylinderGeometry(0.016 * k, 0.016 * k, 0.012 * k, 6).rotateZ(Math.PI / 2), M.stahl, {
    partId: 'crank_bolt',
    label: 'Kurbelwellen-Zentralschraube',
    group: 'Kurbeltrieb',
    pos: [frontX - 0.012 * k, crankY, crankZ],
    explode: [-0.10, 0, 0],
    k: { t: 'rot', r: 1 }
  });

  // Wasserpumpe
  addPart(root, new THREE.CylinderGeometry(wpR * 0.92, wpR * 1.15, 0.028 * k, 18).rotateZ(Math.PI / 2), M.alu_guss, {
    partId: 'water_pump_housing',
    label: 'Wasserpumpengehäuse',
    group: 'Kühlung',
    workshopGroup: 'coolingOil',
    pos: [frontX + 0.026 * k, wpY, wpZ],
    explode: [-0.06, -0.02, 0.04]
  });
  addPart(root, new THREE.CylinderGeometry(0.011 * k, 0.011 * k, 0.028 * k, 12).rotateZ(Math.PI / 2), M.stahl, {
    partId: 'water_pump_shaft',
    label: 'Wasserpumpenwelle',
    group: 'Kühlung',
    workshopGroup: 'coolingOil',
    pos: [frontX + 0.008 * k, wpY, wpZ],
    explode: [-0.08, -0.02, 0.04],
    k: { t: 'rot', r: 1.333 }
  });
  addPart(root, makeSpokedPulleyGeo(wpR, 0.014 * k, 0.009 * k, 6), M.stahl_dunkel, {
    partId: 'water_pump_pulley',
    label: 'Wasserpumpen-Riemenscheibe',
    group: 'Kühlung',
    workshopGroup: 'coolingOil',
    pos: [frontX, wpY, wpZ],
    explode: [-0.09, -0.02, 0.04],
    k: { t: 'rot', r: 1.333 }
  });

  // Geschlitzte Lichtmaschine mit innen rotierendem Kupferrotor!
  const altLen = 0.086 * k;
  const altBodyR = 0.044 * k;
  const altFaceF = makeHollowCylinderGeo(altBodyR, altBodyR * 0.42, altLen * 0.22, 22);
  altFaceF.rotateY(Math.PI / 2);
  altFaceF.translate(-altLen * 0.39, 0, 0);
  const altFaceR = makeHollowCylinderGeo(altBodyR, altBodyR * 0.34, altLen * 0.22, 22);
  altFaceR.rotateY(Math.PI / 2);
  altFaceR.translate(altLen * 0.39, 0, 0);
  const altGeos = [altFaceF, altFaceR];
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    const rib = new THREE.BoxGeometry(altLen * 0.62, 0.006 * k, 0.008 * k);
    rib.rotateX(a);
    rib.translate(0, Math.cos(a) * altBodyR * 0.92, Math.sin(a) * altBodyR * 0.92);
    altGeos.push(rib);
  }
  addPart(root, merge(altGeos), M.alu_guss, {
    partId: 'alternator_housing',
    label: 'Lichtmaschine (belüftet)',
    group: 'Elektrik',
    workshopGroup: 'coolingOil',
    pos: [frontX + 0.056 * k, altY, altZ],
    explode: [-0.05, -0.08, 0.02]
  });
  addPart(root, new THREE.CylinderGeometry(altBodyR * 0.68, altBodyR * 0.68, altLen * 0.64, 18).rotateZ(Math.PI / 2), M.kupfer, {
    partId: 'alternator_rotor',
    label: 'Lichtmaschinen-Rotor (Kupfer)',
    group: 'Elektrik',
    workshopGroup: 'coolingOil',
    pos: [frontX + 0.052 * k, altY, altZ],
    explode: [-0.06, -0.08, 0.02],
    k: { t: 'rot', r: 2 }
  });
  addPart(root, makeSpokedPulleyGeo(altR, 0.013 * k, 0.007 * k, 5), M.stahl_dunkel, {
    partId: 'alternator_pulley',
    label: 'Generator-Riemenscheibe',
    group: 'Elektrik',
    workshopGroup: 'coolingOil',
    pos: [frontX, altY, altZ],
    explode: [-0.09, -0.08, 0.02],
    k: { t: 'rot', r: 2 }
  });

  // Flacher Tangenten-Keilrippenriemen
  const beltCircles = [
    { y: crankY, z: crankZ, r: crR * 0.98 },
    { y: wpY, z: wpZ, r: wpR * 0.98 },
    { y: altY, z: altZ, r: altR * 0.98 }
  ];
  addPart(root, makeFlatBeltGeo(beltCircles, frontX, 0.011 * k, 0.0038 * k), M.gummi, {
    partId: 'accessory_belt',
    label: 'Keilrippenriemen',
    group: 'Kühlung',
    workshopGroup: 'coolingOil',
    explode: [-0.11, 0, 0]
  });

  return { crR, wpY, wpZ, wpR, altY, altZ, altR };
}

// Schwungrad, Zahnkranz, Kupplung & Anlasser mit Magnetschalter + Ritzel
export function addFlywheelClutchStarter(root, M, rearX, crankY, crankZ, fwR, k) {
  addPart(root, makeSpokedPulleyGeo(fwR, 0.020 * k, fwR * 0.16, 8), M.stahl, {
    partId: 'flywheel',
    label: 'Schwungrad',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [rearX, crankY, crankZ],
    explode: [0.11, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, makeSpokedSprocketGeo(fwR * 1.03, 0.011 * k, 44, fwR * 0.91, 0), M.stahl_dunkel, {
    partId: 'ring_gear',
    label: 'Anlasser-Zahnkranz',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [rearX - 0.004 * k, crankY, crankZ],
    explode: [0.10, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, new THREE.CylinderGeometry(fwR * 0.78, fwR * 0.78, 0.010 * k, 28).rotateZ(Math.PI / 2), M.messing, {
    partId: 'clutch_disc',
    label: 'Kupplungsscheibe',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [rearX + 0.016 * k, crankY, crankZ],
    explode: [0.16, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  const ppOuter = new THREE.CylinderGeometry(fwR * 0.84, fwR * 0.76, 0.022 * k, 28).rotateZ(Math.PI / 2);
  addPart(root, ppOuter, M.stahl_dunkel, {
    partId: 'pressure_plate',
    label: 'Kupplungs-Druckplatte',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [rearX + 0.030 * k, crankY, crankZ],
    explode: [0.21, 0, 0],
    k: { t: 'rot', r: 1 }
  });

  // Anlasser + Magnetschalter + animiertes Ritzel (exakter Teilkreisabstand ohne Zahnkranz-Clipping)
  const stDist = fwR * 1.03 + 0.017 * k;
  const stY = crankY - stDist * 0.94;
  const stZ = crankZ - stDist * 0.34;
  const stBody = new THREE.CylinderGeometry(0.030 * k, 0.030 * k, 0.115 * k, 18).rotateZ(Math.PI / 2);
  const stSol = new THREE.CylinderGeometry(0.016 * k, 0.016 * k, 0.068 * k, 14).rotateZ(Math.PI / 2);
  stSol.translate(0.014 * k, -0.020 * k, 0.030 * k);
  addPart(root, merge([stBody, stSol]), M.stahl_dunkel, {
    partId: 'starter_motor',
    label: 'Anlasser (Starter)',
    group: 'Elektrik',
    workshopGroup: 'drivetrain',
    pos: [rearX - 0.088 * k, stY, stZ],
    explode: [-0.04, -0.08, -0.04]
  });
  addPart(root, makeSpokedSprocketGeo(0.017 * k, 0.018 * k, 10, 0.005 * k, 0), M.stahl, {
    partId: 'starter_pinion',
    label: 'Anlasser-Ritzel (animiert)',
    group: 'Elektrik',
    workshopGroup: 'drivetrain',
    pos: [rearX - 0.024 * k, stY, stZ],
    explode: [0.06, -0.08, -0.04],
    k: { t: 'starter', l: 0.016 * k, r: 6 }
  });
}

// Sanftes Ladeluftrohr mit Silikonmuffen & Edelstahl-Schellen an beiden Enden
export function addChargePipe(root, M, { partId, label, pts, radius, explode, mat = M.alu_glatt, couplerMat = M.gummi }) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  addPart(root, new THREE.TubeGeometry(curve, 32, radius, 14, false), mat, {
    partId,
    label,
    group: 'Ladeluft',
    workshopGroup: 'intercooling',
    explode
  });
  const ends = [
    [pts[0], curve.getTangentAt(0).normalize(), 1],
    [pts[pts.length - 1], curve.getTangentAt(1).normalize(), -1]
  ];
  const cuffGeos = [];
  const clampGeos = [];
  for (const [p, t, sgn] of ends) {
    const q = new THREE.Quaternion().setFromUnitVectors(AXIS_Z, t);
    const cuff = new THREE.CylinderGeometry(radius * 1.11, radius * 1.11, radius * 0.75, 16).rotateX(Math.PI / 2);
    cuff.applyQuaternion(q);
    cuff.translate(p.x + t.x * sgn * radius * 0.34, p.y + t.y * sgn * radius * 0.34, p.z + t.z * sgn * radius * 0.34);
    cuffGeos.push(cuff);
    const clamp = new THREE.TorusGeometry(radius * 1.13, Math.max(0.0014, radius * 0.08), 6, 18);
    clamp.applyQuaternion(q);
    clamp.translate(p.x + t.x * sgn * radius * 0.42, p.y + t.y * sgn * radius * 0.42, p.z + t.z * sgn * radius * 0.42);
    clampGeos.push(clamp);
  }
  addPart(root, merge(cuffGeos), couplerMat, {
    partId: `${partId}_couplers`,
    label: 'Silikon-Ladeluftmuffen',
    group: 'Ladeluft',
    workshopGroup: 'intercooling',
    explode
  });
  addPart(root, merge(clampGeos), M.stahl, {
    partId: `${partId}_clamps`,
    label: 'Schlauchschellen',
    group: 'Ladeluft',
    workshopGroup: 'intercooling',
    explode
  });
}

// Kompressor-Baugruppe (Twin-Screw mit Figur-8-Profil, Kühlrippen, 2 Rotoren, Riemen)
export function addSuperchargerParts(root, M, { coreBox, frontX, crankY, crankZ, k, isMultiBank, isTwincharged, intakeTarget }) {
  const scLen = Math.max(0.20, (coreBox.max.x - coreBox.min.x) * 0.72);
  const scW = 0.14 * k;
  const scH = 0.095 * k;
  const scCenter = new THREE.Vector3(
    (coreBox.min.x + coreBox.max.x) * 0.5,
    crankY,
    coreBox.max.z + (isMultiBank ? 0.068 * k : 0.072 * k)
  );
  // Figur-8-Kontur mit Kühlrippen
  const rLobe = scW * 0.34;
  const s = new THREE.Shape();
  s.absarc(-rLobe * 0.72, 0, rLobe, Math.PI * 0.25, Math.PI * 1.75, false);
  s.absarc(rLobe * 0.72, 0, rLobe, Math.PI * 1.25, Math.PI * 0.75, false);
  s.closePath();
  const body = extrudeYZ(s, scLen, 0, 0.003 * k, 2, 12);
  const snoutLen = Math.max(0.06, scCenter.x - scLen * 0.5 - frontX);
  const snout = new THREE.CylinderGeometry(0.024 * k, 0.032 * k, snoutLen, 16).rotateZ(Math.PI / 2);
  snout.translate(-(scLen * 0.5 + snoutLen * 0.5), 0, 0);
  const fins = [];
  for (let i = 0; i < 6; i++) {
    const f = new THREE.BoxGeometry(scLen * 0.86, scW * 1.06, 0.004 * k);
    f.translate(0, 0, rLobe * 0.96 - i * 0.012 * k);
    fins.push(f);
  }
  addPart(root, merge([body, snout, ...fins]), M.alu_guss, {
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
    const rr = rLobe * 0.68;
    const rGeos = [new THREE.CylinderGeometry(rr * 0.52, rr * 0.52, scLen * 0.88, 12).rotateZ(Math.PI / 2)];
    for (let l = 0; l < 4; l++) {
      const lobe = new THREE.BoxGeometry(scLen * 0.86, rr * 1.9, rr * 0.36);
      lobe.rotateX((l * Math.PI) / 4);
      rGeos.push(lobe);
    }
    addPart(root, merge(rGeos), M.alu_glatt, {
      partId: `supercharger_rotor_${rIdx + 1}`,
      label: `Kompressor-Rotor ${rIdx + 1}`,
      group: 'Aufladung',
      workshopGroup: 'supercharger',
      pos: [scCenter.x, scCenter.y + sgn * rLobe * 0.72, scCenter.z],
      explode: [0, sgn * 0.04, 0.22],
      k: { t: 'rot', r: sgn * 2 }
    });
  }

  const pX = frontX - 0.016 * k;
  const scPR = 0.036 * k;
  const crPR = 0.056 * k;
  addPart(root, makeSpokedPulleyGeo(scPR, 0.014 * k, 0.009 * k, 5), M.stahl_dunkel, {
    partId: 'supercharger_pulley',
    label: 'Kompressor-Riemenscheibe',
    group: 'Aufladung',
    workshopGroup: 'supercharger',
    pos: [pX, scCenter.y, scCenter.z],
    explode: [-0.08, 0, 0.18],
    k: { t: 'rot', r: 2 }
  });
  addPart(root, makeSpokedPulleyGeo(crPR, 0.014 * k, 0.012 * k, 6), M.stahl_dunkel, {
    partId: 'crank_pulley_supercharger',
    label: 'Kompressor-Kurbelwellenscheibe',
    group: 'Aufladung',
    workshopGroup: 'supercharger',
    pos: [pX, crankY, crankZ],
    explode: [-0.08, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, makeFlatBeltGeo(
    [{ y: crankY, z: crankZ, r: crPR * 0.98 }, { y: scCenter.y, z: scCenter.z, r: scPR * 0.98 }],
    pX,
    0.012 * k,
    0.004 * k
  ), M.gummi, {
    partId: 'supercharger_belt',
    label: 'Kompressor-Antriebsriemen',
    group: 'Aufladung',
    workshopGroup: 'supercharger',
    explode: [-0.11, 0, 0.08]
  });

  // Kompressor-Luftfilter hinten (falls nicht twincharged)
  if (!isTwincharged && !intakeTarget) {
    makePleatedFilterParts(root, M, {
      suffix: '_supercharger',
      origin: new THREE.Vector3(scCenter.x + scLen * 0.52, scCenter.y, scCenter.z),
      dir: new THREE.Vector3(1, 0, 0),
      neckR: 0.030 * k,
      baseR: 0.048 * k,
      topR: 0.038 * k,
      len: 0.072 * k,
      explode: [0.10, 0, 0.18],
      label: 'Kompressor-Luftfilter (Faltenkegel)'
    });
  }
}

// Zentrale Aufladungs-Steuerung: Turbo / Biturbo / Kompressor / Twincharged
export function addForcedInduction(root, M, {
  isTurbo,
  isSuper,
  isTwin,
  isDiesel,
  isMultiBank,
  coreBox,
  intakePt,
  exhaustPts,
  turboMounts = null,
  frontX,
  crankY,
  crankZ,
  k,
  pipeR
}) {
  if (isSuper) {
    addSuperchargerParts(root, M, { coreBox, frontX, crankY, crankZ, k, isMultiBank, isTwincharged: isTurbo, intakeTarget: isTurbo });
  }

  if (isTurbo) {
    const exList = Array.isArray(exhaustPts) && exhaustPts.length
      ? exhaustPts
      : [new THREE.Vector3((coreBox.min.x + coreBox.max.x) * 0.5, 0.215 * k, 0.195 * k)];
    const mounts = Array.isArray(turboMounts) && turboMounts.length
      ? turboMounts
      : Array.from({ length: isTwin ? 2 : 1 }, (_, i) => {
          const ex = exList[Math.min(i, exList.length - 1)];
          const sideSign = isMultiBank ? (i === 0 ? -1 : 1) : (ex.y >= crankY ? 1 : -1);
          const mirrored = sideSign < 0;
          const sc = (isTwin && !isMultiBank ? 0.86 : 1.12) * k;
          const quat = mirrored ? new THREE.Quaternion().setFromAxisAngle(AXIS_X, Math.PI) : new THREE.Quaternion();
          const xOff = isTwin && !isMultiBank ? (i === 0 ? -0.094 : 0.094) * k : 0;
          return {
            pos: new THREE.Vector3(ex.x + xOff, ex.y + sideSign * 0.088 * k, ex.z - 0.056 * k),
            quat,
            scale: sc,
            mirrored,
            exCol: ex,
            sideSign,
            sf: `_${i + 1}`,
            labelSuffix: (isTwin ? ` ${i + 1}` : '')
          };
        });

    const icX = frontX - 0.17 * k;
    const pR = Math.max(0.015, Math.min(0.025, pipeR || 0.021 * k));

    const connectManifold = (m, turbo) => {
      const ex = m.exCol;
      if (!ex) return;
      const flPts = [
        ex.clone(),
        ex.clone().lerp(turbo.turbineInlet, 0.55).add(new THREE.Vector3(0, m.sideSign * 0.006 * k, -0.006 * k)),
        turbo.turbineInlet.clone()
      ];
      const flTube = makeClosedPipeGeo(flPts, Math.max(0.014, 0.022 * m.scale), 10, 12);
      const flMid = ex.clone().lerp(turbo.turbineInlet, 0.78);
      const flPlate = new THREE.BoxGeometry(0.052 * m.scale, 0.009 * k, 0.042 * m.scale);
      flPlate.translate(flMid.x, flMid.y, flMid.z);
      const flGeos = [flTube, flPlate];
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const bolt = new THREE.CylinderGeometry(0.0036 * k, 0.0036 * k, 0.016 * k, 6);
          bolt.translate(flMid.x + sx * 0.018 * m.scale, flMid.y, flMid.z + sz * 0.013 * m.scale);
          flGeos.push(bolt);
        }
      }
      addPart(root, merge(flGeos), M.abgas, {
        partId: `turbo_manifold_flange${m.sf}`,
        label: `Turbo-Flanschübergang${m.labelSuffix}`,
        group: 'Abgas',
        workshopGroup: 'turbo',
        explode: [0.04, m.sideSign * 0.16, 0.01]
      });
    };

    if (isMultiBank && mounts.length === 2) {
      // Zwei symmetrische Front-Ladeluftkühler exakt wie v8-40-biturbo.glb & boxer-6-turbo.glb
      const icZ = Math.max(coreBox.min.z + 0.08 * k, -0.012 * k);
      const ic1 = makeIntercoolerParts(root, M, {
        suffix: '_1',
        xCenter: icX,
        yCenter: -0.215 * k,
        zCenter: icZ,
        coreW: 0.29 * k,
        coreH: 0.14 * k,
        coreD: 0.054 * k,
        k
      });
      const ic2 = makeIntercoolerParts(root, M, {
        suffix: '_2',
        xCenter: icX,
        yCenter: 0.215 * k,
        zCenter: icZ,
        coreW: 0.29 * k,
        coreH: 0.14 * k,
        coreD: 0.054 * k,
        k
      });

      for (const m of mounts) {
        const turbo = makeTurboUnitParts(root, M, {
          suffix: m.sf,
          pos: m.pos,
          quat: m.quat,
          scale: m.scale,
          mirrored: m.mirrored,
          sideSign: m.sideSign,
          isDiesel,
          k,
          crankZ: coreBox.min.z,
          labelSuffix: m.labelSuffix
        });
        connectManifold(m, turbo);
        // Äußeren Stutzen des passenden Kühlers anfahren (weit außen um den Luftfilter herum!)
        const targetSpigot = m.sideSign < 0 ? ic1.leftSpigot : ic2.rightSpigot;
        const clearY = m.sideSign * Math.max(Math.abs(m.pos.y) + 0.115 * m.scale, Math.abs(targetSpigot.y) + 0.02 * k);
        const hotPts = [
          turbo.compOutlet.clone(),
          turbo.compOutlet.clone().addScaledVector(turbo.compOutDir, 0.055 * k),
          new THREE.Vector3(turbo.compOutlet.x * 0.48 + targetSpigot.x * 0.52, clearY, turbo.compOutlet.z * 0.55 + targetSpigot.z * 0.45),
          new THREE.Vector3(targetSpigot.x + 0.065 * k, targetSpigot.y + m.sideSign * 0.015 * k, targetSpigot.z + 0.015 * k),
          targetSpigot.clone()
        ];
        addChargePipe(root, M, {
          partId: `charge_pipe_hot${m.sf}`,
          label: `Ladeluftrohr heiß${m.labelSuffix}`,
          pts: hotPts,
          radius: pR,
          explode: [-0.08, m.sideSign * 0.12, 0.04]
        });
      }

      // Y-Zusammenführung der beiden inneren kalten Stutzen hoch zur Drosselklappe
      const mergePt = new THREE.Vector3(icX + 0.095 * k, 0, icZ + 0.055 * k);
      addChargePipe(root, M, {
        partId: 'charge_pipe_cold',
        label: 'Ladeluftrohr (kalt)',
        pts: [
          mergePt.clone(),
          new THREE.Vector3(icX + 0.105 * k, intakePt.y * 0.4, icZ + (intakePt.z - icZ) * 0.55),
          new THREE.Vector3(intakePt.x - 0.045 * k, intakePt.y, intakePt.z),
          intakePt.clone()
        ],
        radius: pR,
        explode: [-0.10, 0, 0.08]
      });
      for (const [bTag, innerSpigot] of [['_1', ic1.rightSpigot], ['_2', ic2.leftSpigot]]) {
        addPart(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
          innerSpigot.clone(),
          innerSpigot.clone().lerp(mergePt, 0.55).add(new THREE.Vector3(0.02 * k, 0, 0.015 * k)),
          mergePt.clone()
        ]), 14, pR * 0.88, 12, false), M.alu_glatt, {
          partId: `charge_pipe_cold${bTag}_y`,
          label: 'Ladeluft-Y-Stück (kalt)',
          group: 'Ladeluft',
          workshopGroup: 'intercooling',
          explode: [-0.10, 0, 0.08]
        });
      }
      addPart(root, new THREE.SphereGeometry(pR * 1.18, 14, 10), M.alu_glatt, {
        partId: 'charge_pipe_cold_merge',
        label: 'Ladeluft-Sammler (kalt)',
        group: 'Ladeluft',
        workshopGroup: 'intercooling',
        pos: [mergePt.x, mergePt.y, mergePt.z],
        explode: [-0.10, 0, 0.08]
      });
    } else {
      // Ein zentraler Front-Ladeluftkühler exakt wie i4-sport/turbo-l.glb & toyota-2jz-gte.glb
      const icZ = Math.max(coreBox.min.z + 0.08 * k, -0.010 * k);
      const ic = makeIntercoolerParts(root, M, {
        suffix: '',
        xCenter: icX,
        yCenter: crankY,
        zCenter: icZ,
        coreW: Math.min(0.46 * k, Math.max(0.36 * k, (coreBox.max.y - coreBox.min.y) * 1.9)),
        coreH: 0.14 * k,
        coreD: 0.054 * k,
        k
      });

      for (const m of mounts) {
        const turbo = makeTurboUnitParts(root, M, {
          suffix: m.sf,
          pos: m.pos,
          quat: m.quat,
          scale: m.scale,
          mirrored: m.mirrored,
          sideSign: m.sideSign,
          isDiesel,
          k,
          crankZ: coreBox.min.z,
          labelSuffix: m.labelSuffix
        });
        connectManifold(m, turbo);

        const targetSpigot = m.sideSign > 0 ? ic.rightSpigot : ic.leftSpigot;
        const clearY = m.sideSign * Math.max(Math.abs(m.pos.y) + 0.115 * m.scale, Math.abs(targetSpigot.y) + 0.055 * k);
        const hotPts = [
          turbo.compOutlet.clone(),
          new THREE.Vector3(turbo.compOutlet.x - 0.040 * k, clearY, turbo.compOutlet.z + 0.032 * k),
          new THREE.Vector3(turbo.compOutlet.x * 0.45 + targetSpigot.x * 0.55, clearY + m.sideSign * 0.018 * k, turbo.compOutlet.z * 0.45 + targetSpigot.z * 0.55),
          new THREE.Vector3(targetSpigot.x + 0.082 * k, targetSpigot.y + m.sideSign * 0.045 * k, targetSpigot.z + 0.012 * k),
          targetSpigot.clone()
        ];
        addChargePipe(root, M, {
          partId: `charge_pipe_hot${m.sf}`,
          label: `Ladeluftrohr heiß${m.labelSuffix}`,
          pts: hotPts,
          radius: pR,
          explode: [-0.08, m.sideSign * 0.12, 0.05]
        });
      }

      // Kaltes Ladeluftrohr auf der Gegenseite außen am Riementrieb vorbei hoch zur Drosselklappe
      const coldSpigot = mounts.some((m) => m.sideSign < 0) ? ic.rightSpigot : ic.leftSpigot;
      const coldSide = coldSpigot.y >= crankY ? 1 : -1;
      const coldPts = [
        coldSpigot.clone(),
        new THREE.Vector3(coldSpigot.x + 0.072 * k, coldSpigot.y + coldSide * 0.018 * k, coldSpigot.z + 0.045 * k),
        new THREE.Vector3(coldSpigot.x + 0.092 * k, coldSpigot.y + coldSide * 0.010 * k, intakePt.z * 0.58 + coldSpigot.z * 0.42),
        new THREE.Vector3(intakePt.x - 0.048 * k, intakePt.y, intakePt.z),
        intakePt.clone()
      ];
      addChargePipe(root, M, {
        partId: 'charge_pipe_cold',
        label: 'Ladeluftrohr (kalt)',
        pts: coldPts,
        radius: pR,
        explode: [-0.08, coldSide * 0.08, 0.08]
      });
    }
  }
}

// Geschlossenes Rohr mit halbkugelförmigen Endkappen (niemals offene hohle Rohrenden!)
export function makeClosedPipeGeo(pts, r, segs = 12, radSegs = 12) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.TubeGeometry(curve, segs, r, radSegs, false);
  const capA = new THREE.SphereGeometry(r * 0.995, radSegs, 8);
  capA.translate(pts[0].x, pts[0].y, pts[0].z);
  const last = pts[pts.length - 1];
  const capB = new THREE.SphereGeometry(r * 0.995, radSegs, 8);
  capB.translate(last.x, last.y, last.z);
  return merge([tube, capA, capB]);
}

// Koaxiale vertikale Downpipe + Katalysator + unterer Flanschring + Sechskant-Lambdasonde
export function addVerticalDownpipeCat(root, M, {
  suffix = '',
  topPos,
  bottomZ,
  pipeR = 0.024,
  sideSign = 1,
  k = 1.0,
  explode = [0.06, 0.12, -0.06]
}) {
  const totalH = Math.max(0.14 * k, topPos.z - bottomZ);
  const midZ = topPos.z - totalH * 0.5;
  const catBotZ = bottomZ + totalH * 0.16;
  const catTopZ = topPos.z - totalH * 0.34;
  const catH = Math.max(0.055 * k, catTopZ - catBotZ);
  const catMidZ = (catBotZ + catTopZ) * 0.5;
  const catR = pipeR * 1.52;

  // Oberer V-Band-Flanschring
  addPart(root, new THREE.TorusGeometry(pipeR * 1.18, pipeR * 0.16, 8, 22), M.stahl, {
    partId: `downpipe_flange${suffix}`,
    label: 'Downpipe-V-Band-Flansch',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    pos: [topPos.x, topPos.y, topPos.z - 0.003 * k],
    explode
  });

  // Vertikale Downpipe (durchgehend koaxial + unterer Auslass-Flanschring)
  const dpTube = new THREE.CylinderGeometry(pipeR, pipeR, totalH, 18).rotateX(Math.PI / 2);
  dpTube.translate(0, 0, midZ - topPos.z);
  const botFlange = new THREE.CylinderGeometry(pipeR * 1.45, pipeR * 1.45, 0.008 * k, 18).rotateX(Math.PI / 2);
  botFlange.translate(0, 0, bottomZ - topPos.z + 0.004 * k);
  addPart(root, merge([dpTube, botFlange]), M.abgas, {
    partId: `downpipe${suffix}`,
    label: 'Downpipe',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    pos: [topPos.x, topPos.y, topPos.z],
    explode
  });

  // Koaxialer verschweißter Katalysator mit Schweißnaht-Ringen
  const catPts = [
    new THREE.Vector2(pipeR * 0.98, -catH * 0.62),
    new THREE.Vector2(catR, -catH * 0.34),
    new THREE.Vector2(catR, catH * 0.34),
    new THREE.Vector2(pipeR * 0.98, catH * 0.62)
  ];
  const catShell = new THREE.LatheGeometry(catPts, 22);
  catShell.rotateX(Math.PI / 2);
  const weldTop = new THREE.TorusGeometry(catR * 0.99, pipeR * 0.09, 6, 22);
  weldTop.translate(0, 0, catH * 0.34);
  const weldBot = new THREE.TorusGeometry(catR * 0.99, pipeR * 0.09, 6, 22);
  weldBot.translate(0, 0, -catH * 0.34);
  addPart(root, merge([catShell, weldTop, weldBot]), M.abgas, {
    partId: `catalyst${suffix}`,
    label: 'Katalysator',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    pos: [topPos.x, topPos.y, catMidZ],
    explode
  });

  // Detaillierte Lambdasonde (Einschweißbuchse + Sechskantmutter + Messingkörper + Schutzkragen)
  const sZ = topPos.z - totalH * 0.22;
  const sR = pipeR;
  const bung = new THREE.CylinderGeometry(0.0082 * k, 0.0086 * k, 0.008 * k, 12);
  bung.translate(0, 0.004 * k, 0);
  const hexNut = new THREE.CylinderGeometry(0.0076 * k, 0.0076 * k, 0.009 * k, 6);
  hexNut.translate(0, 0.012 * k, 0);
  const stem = new THREE.CylinderGeometry(0.0048 * k, 0.0056 * k, 0.022 * k, 10);
  stem.translate(0, 0.026 * k, 0);
  const cap = new THREE.CylinderGeometry(0.0062 * k, 0.0052 * k, 0.008 * k, 10);
  cap.translate(0, 0.039 * k, 0);
  const probeGeo = merge([bung, hexNut, stem, cap]);
  if (sideSign < 0) probeGeo.rotateZ(Math.PI);
  addPart(root, probeGeo, M.messing, {
    partId: `lambda_sensor${suffix}`,
    label: 'Lambdasonde (O₂)',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    pos: [topPos.x, topPos.y + sideSign * sR, sZ],
    explode
  });
}

// Skulptierter Abgaskrümmer mit gefrästen Kopfflanschen + Stehbolzen:
//   - Sauger (!isTurbo): gestaffelte S-Bogen-Primärrohre -> vertikaler Merge-Collector (wie i4-sport.glb)
//   - Turbo (isTurbo): geschlossenes Sammelrohr (mit Endkappen!) + T3/T4-Flansch (wie toyota-2jz-gte.glb)
export function makeFlangedExhaustHeaderGeo({
  bankCyls,
  bAng,
  exSign,
  deckDist,
  headW,
  boreR,
  k,
  isTurbo,
  collectorPos,
  blockCenterX,
  headLen,
  bankPts
}) {
  const geos = [];
  const portR = Math.max(0.012, boreR * 0.25);
  const qB = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -bAng);

  // 1. Gefräste Auslass-Flanschplatte + 2 Stehbolzen/Muttern pro Zylinder
  const flangeDist = deckDist + boreR * 0.65;
  const flangeOffY = exSign * (headW * 0.50);
  const xs = bankCyls.map((cc) => cc.x);
  const minCX = Math.min(...xs);
  const maxCX = Math.max(...xs);
  const flangeSpan = Math.max(boreR * 1.4, (maxCX - minCX) + boreR * 1.45);
  const flangeCenterX = (minCX + maxCX) * 0.5;
  const flangeCenter = [
    flangeCenterX,
    Math.sin(bAng) * flangeDist + Math.cos(bAng) * flangeOffY,
    Math.cos(bAng) * flangeDist - Math.sin(bAng) * flangeOffY
  ];
  const flPlate = new THREE.BoxGeometry(flangeSpan, 0.010 * k, boreR * 0.92);
  flPlate.applyQuaternion(qB);
  flPlate.translate(flangeCenter[0], flangeCenter[1], flangeCenter[2]);
  geos.push(flPlate);

  const logSpanMin = xs.length === 1 ? minCX - boreR * 0.65 : minCX;
  const logSpanMax = xs.length === 1 ? maxCX + boreR * 0.65 : maxCX;
  const logOffY = exSign * (headW * 0.50 + 0.044 * k);
  const logDist = deckDist + boreR * 0.65;
  const logPosAt = (lx) => new THREE.Vector3(
    lx,
    Math.sin(bAng) * logDist + Math.cos(bAng) * logOffY,
    Math.cos(bAng) * logDist - Math.sin(bAng) * logOffY
  );

  for (const cc of bankCyls) {
    const pPort = new THREE.Vector3(
      cc.x,
      Math.sin(bAng) * flangeDist + Math.cos(bAng) * flangeOffY,
      Math.cos(bAng) * flangeDist - Math.sin(bAng) * flangeOffY
    );
    // 2 Stehbolzen je Auslasskanal
    for (const sx of [-1, 1]) {
      const bolt = new THREE.CylinderGeometry(0.0038 * k, 0.0038 * k, 0.015 * k, 6);
      bolt.applyQuaternion(qB);
      bolt.translate(
        pPort.x + sx * boreR * 0.34,
        pPort.y + Math.cos(bAng) * exSign * 0.006 * k,
        pPort.z - Math.sin(bAng) * exSign * 0.006 * k
      );
      geos.push(bolt);
    }

    if (isTurbo) {
      // Turbo: kurze gegossene Primärstutzen direkt ins kompakte Sammelrohr am Kopf (exakt wie i4-sport/turbo-l.glb)
      const pLog = logPosAt(cc.x);
      const pMid = pPort.clone().lerp(pLog, 0.55);
      geos.push(makeClosedPipeGeo([pPort, pMid, pLog], portR * 1.05, 8, 10));
    } else {
      // Sauger: echter langer Fächerkrümmer mit räumlich gestaffeltem S-Bogen nach unten zum Collector!
      const p1 = new THREE.Vector3(
        cc.x,
        Math.sin(bAng) * flangeDist + Math.cos(bAng) * (exSign * (headW * 0.5 + boreR * 0.85)),
        Math.cos(bAng) * flangeDist - Math.sin(bAng) * (exSign * (headW * 0.5 + boreR * 0.85))
      );
      const fanOut = (cc.x - blockCenterX) * 0.42;
      const p2 = new THREE.Vector3(
        cc.x * 0.55 + collectorPos.x * 0.45 + fanOut * 0.25,
        p1.y * 0.42 + collectorPos.y * 0.58 + exSign * boreR * 0.22,
        p1.z * 0.60 + collectorPos.z * 0.40
      );
      const p3 = new THREE.Vector3(
        collectorPos.x + Math.sign(cc.x - collectorPos.x || 1) * Math.min(portR * 0.65, Math.abs(cc.x - collectorPos.x) * 0.14),
        collectorPos.y + exSign * portR * 0.15,
        collectorPos.z + portR * 1.85
      );
      geos.push(makeClosedPipeGeo([pPort, p1, p2, p3, collectorPos.clone()], portR, 18, 10));
    }
  }

  if (isTurbo) {
    // Kompaktes geschlossenes Log-Sammelrohr exakt von Zylinder 1 bis N (null Überhang!)
    geos.push(makeClosedPipeGeo([logPosAt(logSpanMin), logPosAt(logSpanMax)], portR * 1.40, 10, 12));
    // Kurzer Guss-Sammler-Stutzen Richtung Turbolader-Eintritt
    const bossStart = logPosAt(collectorPos.x);
    geos.push(makeClosedPipeGeo([bossStart, collectorPos.clone()], portR * 1.45, 6, 12));
  } else {
    // Vertikaler Merge-Collector-Konus exakt über collectorPos
    const colH = portR * 3.6;
    const cone = new THREE.LatheGeometry([
      new THREE.Vector2(portR * 1.15, 0),
      new THREE.Vector2(portR * 1.65, colH * 0.55),
      new THREE.Vector2(portR * 1.85, colH)
    ], 18);
    cone.rotateX(Math.PI / 2);
    cone.translate(collectorPos.x, collectorPos.y, collectorPos.z);
    geos.push(cone);
  }
  void bankPts;
  void headLen;

  return merge(geos);
}
