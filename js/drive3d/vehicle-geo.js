// Hochwertige prozedurale Geometrie- & Material-Werkzeuge für 3D-Fahrzeuge:
//   - makeLoft(): 3D-Freiformflächen über Spline-Querschnitte (echte Wölbung, Tumblehome, Dachkrümmung)
//   - makePaintMat(): Klarlack-Autolack (MeshPhysicalMaterial mit Clearcoat)
//   - makePlateMat() / makeDecalMat(): gestochen scharfe Canvas-Texturen (Kennzeichen, Simson-Schriftzug, Tacho)
//   - makeCarWheel() / makeSpokedWheel(): profilierte Reifen, Tiefbett-Felgen, Stollen/Chevron-Profil & Speichen
import * as THREE from '../vendor/three/three.module.min.js';

export function stdMat(color, roughness = 0.4, metalness = 0.15, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

export function paintMat(color, roughness = 0.22, metalness = 0.28, clearcoat = 1.0, clearcoatRoughness = 0.08) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness
  });
}

export function glassMat(color = 0x1e293b, opacity = 0.42) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.06,
    metalness: 0.1,
    transparent: true,
    opacity,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false
  });
}

export function addMesh(parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

export function addTube(parent, pts, radius, material, tubularSegs = 24, radialSegs = 10) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false), material);
  parent.add(m);
  return m;
}

export function addSpring(parent, p0, p1, radius, wireR, turns, material) {
  const a = new THREE.Vector3(...p0);
  const b = new THREE.Vector3(...p1);
  const dir = b.clone().sub(a);
  const len = dir.length();
  const up = dir.clone().normalize();
  const ref = Math.abs(up.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(up, ref).normalize();
  const v = new THREE.Vector3().crossVectors(up, u).normalize();
  const pts = [];
  const steps = turns * 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * turns * Math.PI * 2;
    pts.push(
      a.clone()
        .addScaledVector(up, t * len)
        .addScaledVector(u, Math.cos(ang) * radius)
        .addScaledVector(v, Math.sin(ang) * radius)
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, steps, wireR, 6, false), material);
  parent.add(m);
  return m;
}

/**
 * Erzeugt einen weich gewölbten, vollständig geschlossenen 3D-Körper (Loft) entlang der X-Achse.
 * Jede Station: { x, profile: [[y, z], ...] } – nur die rechte Hälfte (z >= 0) von unten-Mitte bis oben-Mitte,
 * wird automatisch auf -z gespiegelt und längs per Catmull-Rom-Spline geglättet!
 */
export function makeSymmetricLoft(stations, { longSteps = 32, closedCaps = true } = {}) {
  const nProf = stations[0].profile.length;
  // Vollen geschlossenen Ring je Station bauen (z >= 0 aufsteigend, dann z <= 0 absteigend)
  const fullRings = stations.map((st) => {
    const ring = [];
    for (let i = 0; i < nProf; i++) ring.push([st.x, st.profile[i][0], st.profile[i][1]]);
    for (let i = nProf - 2; i >= 1; i--) ring.push([st.x, st.profile[i][0], -st.profile[i][1]]);
    return ring;
  });
  const ringLen = fullRings[0].length;

  // Längs-Interpolation über Catmull-Rom-Splines je Querschnittspunkt
  const curves = [];
  for (let j = 0; j < ringLen; j++) {
    const pts = fullRings.map((r) => new THREE.Vector3(r[j][0], r[j][1], r[j][2]));
    curves.push(new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.35));
  }

  const sampled = [];
  for (let s = 0; s <= longSteps; s++) {
    const t = s / longSteps;
    sampled.push(curves.map((c) => c.getPoint(t)));
  }

  const positions = [];
  const indices = [];
  for (let s = 0; s <= longSteps; s++) {
    for (let j = 0; j < ringLen; j++) {
      const p = sampled[s][j];
      positions.push(p.x, p.y, p.z);
    }
  }

  for (let s = 0; s < longSteps; s++) {
    const r0 = s * ringLen;
    const r1 = (s + 1) * ringLen;
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      const a = r0 + j;
      const b = r1 + j;
      const c = r1 + jn;
      const d = r0 + jn;
      indices.push(a, b, d, b, c, d);
    }
  }

  if (closedCaps) {
    // Front cap (s = 0)
    const cFront = new THREE.Vector3();
    for (const p of sampled[0]) cFront.add(p);
    cFront.divideScalar(ringLen);
    const cfIdx = positions.length / 3;
    positions.push(cFront.x, cFront.y, cFront.z);
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      indices.push(cfIdx, jn, j);
    }

    // Rear cap (s = longSteps)
    const cRear = new THREE.Vector3();
    for (const p of sampled[longSteps]) cRear.add(p);
    cRear.divideScalar(ringLen);
    const crIdx = positions.length / 3;
    positions.push(cRear.x, cRear.y, cRear.z);
    const base = longSteps * ringLen;
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      indices.push(crIdx, base + j, base + jn);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Erzeugt eine doppelseitig gewölbte Schale (z. B. Motorhaube, Dach, Knieblech, Schutzblech)
 * aus einem Gitter von Stationen { x, pts: [[y, z], ...] } (symmetrisch um Z=0, z >= 0).
 */
export function makeCurvedShell(stations, { longSteps = 18, thickness = 0.014 } = {}) {
  const halfN = stations[0].pts.length;
  const full = stations.map((st) => {
    const arr = [];
    for (let i = halfN - 1; i >= 0; i--) arr.push([st.x, st.pts[i][0], -st.pts[i][1]]);
    for (let i = 1; i < halfN; i++) arr.push([st.x, st.pts[i][0], st.pts[i][1]]);
    return arr;
  });
  const cols = full[0].length;
  const curves = [];
  for (let j = 0; j < cols; j++) {
    curves.push(new THREE.CatmullRomCurve3(full.map((r) => new THREE.Vector3(...r[j])), false, 'centripetal', 0.35));
  }
  const topGrid = [];
  for (let s = 0; s <= longSteps; s++) {
    const t = s / longSteps;
    topGrid.push(curves.map((c) => c.getPoint(t)));
  }

  // Ober- und Unterseite (einfach um -thickness in Y versetzt) zu geschlossenem Volumen verbinden
  const positions = [];
  const indices = [];
  const rows = longSteps + 1;
  const totalTop = rows * cols;

  for (let s = 0; s < rows; s++) {
    for (let j = 0; j < cols; j++) {
      const p = topGrid[s][j];
      positions.push(p.x, p.y, p.z);
    }
  }
  for (let s = 0; s < rows; s++) {
    for (let j = 0; j < cols; j++) {
      const p = topGrid[s][j];
      positions.push(p.x, p.y - thickness, p.z);
    }
  }

  for (let s = 0; s < rows - 1; s++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = s * cols + j;
      const b = (s + 1) * cols + j;
      const c = (s + 1) * cols + (j + 1);
      const d = s * cols + (j + 1);
      // Oberseite
      indices.push(a, d, b, b, d, c);
      // Unterseite
      const a2 = totalTop + a, b2 = totalTop + b, c2 = totalTop + c, d2 = totalTop + d;
      indices.push(a2, b2, d2, b2, c2, d2);
    }
  }
  // 4 Ränder schließen
  for (let s = 0; s < rows - 1; s++) {
    const l0 = s * cols, l1 = (s + 1) * cols;
    indices.push(l0, l1, totalTop + l0, l1, totalTop + l1, totalTop + l0);
    const r0 = s * cols + (cols - 1), r1 = (s + 1) * cols + (cols - 1);
    indices.push(r0, totalTop + r0, r1, r1, totalTop + r0, totalTop + r1);
  }
  for (let j = 0; j < cols - 1; j++) {
    indices.push(j, totalTop + j, j + 1, j + 1, totalTop + j, totalTop + j + 1);
    const e = (rows - 1) * cols;
    indices.push(e + j, e + j + 1, totalTop + e + j, e + j + 1, totalTop + e + j + 1, totalTop + e + j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Erzeugt ein realistisches C-Profil-Schutzblech (Bogen um eine Radachse in der XY-Ebene).
 */
export function makeCurvedFender(radius, width, depth, startAng, endAng, segs = 24) {
  const prof = [
    [-width / 2, -depth],
    [-width * 0.44, -depth * 0.25],
    [-width * 0.25, 0],
    [0, depth * 0.14],
    [width * 0.25, 0],
    [width * 0.44, -depth * 0.25],
    [width / 2, -depth]
  ];
  const cols = prof.length;
  const positions = [];
  const indices = [];
  const t = 0.005;
  const rows = segs + 1;
  const tot = rows * cols;

  for (let pass = 0; pass < 2; pass++) {
    const rOff = pass === 0 ? 0 : -t;
    for (let i = 0; i <= segs; i++) {
      const ang = startAng + (i / segs) * (endAng - startAng);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      for (let j = 0; j < cols; j++) {
        const rr = radius + prof[j][1] + rOff;
        positions.push(ca * rr, sa * rr, prof[j][0]);
      }
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j, b = (i + 1) * cols + j, c = (i + 1) * cols + j + 1, d = i * cols + j + 1;
      indices.push(a, b, d, b, c, d);
      indices.push(tot + a, tot + d, tot + b, tot + b, tot + d, tot + c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Erzeugt ein gestochen scharfes Kennzeichen- oder Marken-Decal via CanvasTexture.
 */
export function makeTextCanvasMat(text, {
  bg = '#f8fafc',
  fg = '#0f172a',
  border = '#1e293b',
  w = 256,
  h = 64,
  font = 'bold 34px sans-serif',
  roughness = 0.35,
  metalness = 0.15
} = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = Math.max(4, Math.round(h * 0.09));
    ctx.strokeRect(4, 4, w - 8, h - 8);
  }
  ctx.fillStyle = fg;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness, metalness });
}

/**
 * Realistisches PKW-/Kart-/Monstertruck-Rad mit gewölbter Reifenflanke,
 * Tiefbett-Felge, Radkappe oder Beadlock-Ring und optionalem V-Chevron-Stollenprofil.
 */
export function makeCarWheel(name, x, y, z, radius, width, {
  rimColor = 0xd6dbe2,
  hubcap = true,
  chevron = false,
  lugs = 4,
  spokes = 0,
  beadlock = false
} = {}) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);

  const tireM = stdMat(0x16181c, 0.88, 0.04);
  const sidewallM = stdMat(0x1f2228, 0.82, 0.05);
  const rimM = stdMat(rimColor, 0.22, 0.82);
  const chromeM = stdMat(0xe8edf4, 0.1, 0.96);
  const darkM = stdMat(0x232730, 0.55, 0.5);
  const outSign = z >= 0 ? 1 : -1;

  // Realistisches abgerundetes Reifenprofil (LatheGeometry)
  const rIn = radius * (chevron ? 0.48 : 0.57);
  const hw = width * 0.5;
  const pts = [
    new THREE.Vector2(rIn, -hw * 0.8),
    new THREE.Vector2(rIn + (radius - rIn) * 0.35, -hw * 0.96),
    new THREE.Vector2(radius * 0.93, -hw),
    new THREE.Vector2(radius * 0.99, -hw * 0.84),
    new THREE.Vector2(radius, -hw * 0.4),
    new THREE.Vector2(radius, hw * 0.4),
    new THREE.Vector2(radius * 0.99, hw * 0.84),
    new THREE.Vector2(radius * 0.93, hw),
    new THREE.Vector2(rIn + (radius - rIn) * 0.35, hw * 0.96),
    new THREE.Vector2(rIn, hw * 0.8)
  ];
  const tireGeo = new THREE.LatheGeometry(pts, 32);
  tireGeo.rotateX(Math.PI / 2);
  g.add(new THREE.Mesh(tireGeo, tireM));

  // Feiner Seitenwand-Ring für Kontrast zwischen Reifen & Felge
  const sw = new THREE.Mesh(new THREE.TorusGeometry((rIn + radius) * 0.49, 0.008, 8, 28), sidewallM);
  sw.position.z = outSign * (hw * 0.94);
  g.add(sw);

  if (chevron) {
    // Echte V-förmige Offroad-Terra-Stollen rund um den Monstertruck-Reifen!
    const nLugs = 20;
    for (let i = 0; i < nLugs; i++) {
      const a = (i / nLugs) * Math.PI * 2;
      for (const side of [-1, 1]) {
        const lug = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.11, 0.052, width * 0.42), tireM);
        const aOff = a + side * 0.07;
        lug.position.set(Math.cos(aOff) * (radius + 0.01), Math.sin(aOff) * (radius + 0.01), side * width * 0.21);
        lug.rotation.z = aOff + Math.PI / 2;
        lug.rotation.x = side * 0.36;
        g.add(lug);
      }
    }
  }

  // Tiefbett-Felgentrommel + Felgenhorn
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(rIn + 0.012, rIn + 0.012, width * 0.82, 26, 1, true).rotateX(Math.PI / 2), rimM);
  g.add(barrel);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(rIn + 0.008, 0.012, 10, 28), chromeM);
  lip.position.z = outSign * (hw * 0.8);
  g.add(lip);

  // Felgenschüssel / Speichen
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(rIn * 0.94, rIn * 0.88, width * 0.16, 24).rotateX(Math.PI / 2), rimM);
  dish.position.z = outSign * (hw * 0.28);
  g.add(dish);

  if (spokes > 0) {
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.BoxGeometry(rIn * 0.78, rIn * 0.18, 0.028), rimM);
      sp.position.set(Math.cos(a) * rIn * 0.48, Math.sin(a) * rIn * 0.48, outSign * hw * 0.56);
      sp.rotation.z = a;
      g.add(sp);
    }
  }

  if (beadlock) {
    const bl = new THREE.Mesh(new THREE.TorusGeometry(rIn * 0.96, 0.018, 8, 24), darkM);
    bl.position.z = outSign * (hw * 0.84);
    g.add(bl);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.02, 6).rotateX(Math.PI / 2), chromeM);
      b.position.set(Math.cos(a) * rIn * 0.96, Math.sin(a) * rIn * 0.96, outSign * (hw * 0.87));
      g.add(b);
    }
  }

  if (hubcap) {
    // Klassische gewölbte Chrom-Radkappe (Trabant 601!)
    const cap = new THREE.Mesh(new THREE.SphereGeometry(rIn * 0.56, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.44), chromeM);
    cap.rotation.x = outSign > 0 ? Math.PI / 2 : -Math.PI / 2;
    cap.position.z = outSign * (hw * 0.44);
    g.add(cap);
    // Belüftungsschlitze in der Stahlfelge
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.016, 0.02), darkM);
      slot.position.set(Math.cos(a) * rIn * 0.74, Math.sin(a) * rIn * 0.74, outSign * (hw * 0.37));
      slot.rotation.z = a;
      g.add(slot);
    }
  } else {
    const centerHub = new THREE.Mesh(new THREE.CylinderGeometry(rIn * 0.25, rIn * 0.28, width * 0.45, 16).rotateX(Math.PI / 2), darkM);
    centerHub.position.z = outSign * (hw * 0.42);
    g.add(centerHub);
    for (let i = 0; i < lugs; i++) {
      const a = (i / lugs) * Math.PI * 2;
      const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.025, 6).rotateX(Math.PI / 2), chromeM);
      nut.position.set(Math.cos(a) * rIn * 0.42, Math.sin(a) * rIn * 0.42, outSign * (hw * 0.58));
      g.add(nut);
    }
  }

  return g;
}

/**
 * Realistisches 16"-Moped-Speichenrad (Simson S51 / Schwalbe) mit profiliertem Reifen,
 * verchromter Tiefbettfelge, verrippter Alunabe & 24 gekreuzten Speichen.
 */
export function makeSpokedWheel(name, x, y, z, radius = 0.29, tireHalfW = 0.038) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);

  const tireM = stdMat(0x16181c, 0.88, 0.04);
  const chromeM = stdMat(0xe8eef6, 0.1, 0.96);
  const aluM = stdMat(0xb0b8c4, 0.32, 0.84);

  // Profilierter Motorradreifen (Lathe)
  const rRim = radius - 0.068;
  const pts = [
    new THREE.Vector2(rRim, -tireHalfW * 0.76),
    new THREE.Vector2(rRim + 0.025, -tireHalfW),
    new THREE.Vector2(radius - 0.012, -tireHalfW * 0.72),
    new THREE.Vector2(radius, 0),
    new THREE.Vector2(radius - 0.012, tireHalfW * 0.72),
    new THREE.Vector2(rRim + 0.025, tireHalfW),
    new THREE.Vector2(rRim, tireHalfW * 0.76)
  ];
  const tireGeo = new THREE.LatheGeometry(pts, 36);
  tireGeo.rotateX(Math.PI / 2);
  g.add(new THREE.Mesh(tireGeo, tireM));

  // Chrom-Tiefbettfelge
  g.add(new THREE.Mesh(new THREE.TorusGeometry(rRim - 0.004, 0.015, 12, 36), chromeM));
  // Verrippte Simson-Alu-Bremstrommel
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.082, 24).rotateX(Math.PI / 2), aluM));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.098, 20).rotateX(Math.PI / 2), aluM));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.14, 12).rotateX(Math.PI / 2), chromeM));

  // 24 gekreuzte Chromspeichen
  const spokeLen = rRim - 0.062;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const side = i % 2 === 0 ? 1 : -1;
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.0024, 0.0024, spokeLen, 5), chromeM);
    const midR = 0.058 + spokeLen * 0.5;
    sp.position.set(Math.cos(a) * midR, Math.sin(a) * midR, side * 0.017);
    sp.rotation.z = a + Math.PI / 2 + side * 0.16;
    sp.rotation.x = side * 0.12;
    g.add(sp);
  }

  return g;
}
