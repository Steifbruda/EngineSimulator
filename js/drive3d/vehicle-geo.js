// Hochpräzise prozedurale 3D-Karosserie-, Radhaus- & Material-Werkzeuge für realistische Fahrzeuge:
//   - makeSymmetricLoft() mit optionalen echten Radhaus-Ausschnitten (arches) ohne Reifen-Durchdringung!
//   - makeNormalShell(): echte Blech-/Hauben-/Knieblech-Schalen mit Normalen-Dicke (kein Verzerrungs-Bug)
//   - makeCurvedDecal(): gebogene UV-Decals, die sich exakt an Tank-/Kotflügelwölbungen anschmiegen
//   - makeCurvedFender(): realistische C-Profil-Schutzbleche mit geschlossenen Rändern
//   - makeCarWheel() / makeSpokedWheel(): fein profilierte PKW-/Stollen-/Speichenräder
import * as THREE from '../vendor/three/three.module.min.js';

export function stdMat(color, roughness = 0.4, metalness = 0.15, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

export function paintMat(color, roughness = 0.2, metalness = 0.25, clearcoat = 1.0, clearcoatRoughness = 0.07) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness
  });
}

export function glassMat(color = 0x162231, opacity = 0.48) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.05,
    metalness: 0.12,
    transparent: true,
    opacity,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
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
 * Erzeugt einen geschlossenen, weich über Catmull-Rom-Splines gelofteten 3D-Körper (symmetrisch um Z=0).
 * Optional mit `arches: [{ x, y, r, zMin }]`: schiebt untere äußere Punkte sauber auf den Kreisbogen
 * des Radhauses nach oben (echter Radlauf-Ausschnitt ohne Reifen-Durchdringung!).
 */
export function makeSymmetricLoft(stations, { longSteps = 36, closedCaps = true, arches = [] } = {}) {
  const nProf = stations[0].profile.length;
  const fullRings = stations.map((st) => {
    const ring = [];
    for (let i = 0; i < nProf; i++) ring.push([st.x, st.profile[i][0], st.profile[i][1]]);
    for (let i = nProf - 2; i >= 1; i--) ring.push([st.x, st.profile[i][0], -st.profile[i][1]]);
    return ring;
  });
  const ringLen = fullRings[0].length;

  const curves = [];
  for (let j = 0; j < ringLen; j++) {
    const pts = fullRings.map((r) => new THREE.Vector3(r[j][0], r[j][1], r[j][2]));
    curves.push(new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.35));
  }

  const sampled = [];
  for (let s = 0; s <= longSteps; s++) {
    const t = s / longSteps;
    const ring = curves.map((c) => c.getPoint(t));
    // Echte Radhaus-Ausschnitte an den angegebenen Achsen anwenden
    if (arches.length > 0) {
      for (const p of ring) {
        const az = Math.abs(p.z);
        for (const arch of arches) {
          if (az < (arch.zMin ?? 0.35)) continue;
          const dx = p.x - arch.x;
          if (Math.abs(dx) < arch.r) {
            const archTop = arch.y + Math.sqrt(arch.r * arch.r - dx * dx);
            if (p.y < archTop) {
              p.y = archTop;
            }
          }
        }
      }
    }
    sampled.push(ring);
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
      const a = r0 + j, b = r1 + j, c = r1 + jn, d = r0 + jn;
      indices.push(a, b, d, b, c, d);
    }
  }

  if (closedCaps) {
    // Front cap (s = 0, nach -X außen!)
    const cFront = new THREE.Vector3();
    for (const p of sampled[0]) cFront.add(p);
    cFront.divideScalar(ringLen);
    const cfIdx = positions.length / 3;
    positions.push(cFront.x, cFront.y, cFront.z);
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      indices.push(cfIdx, j, jn);
    }

    // Rear cap (s = longSteps, nach +X außen!)
    const cRear = new THREE.Vector3();
    for (const p of sampled[longSteps]) cRear.add(p);
    cRear.divideScalar(ringLen);
    const crIdx = positions.length / 3;
    positions.push(cRear.x, cRear.y, cRear.z);
    const base = longSteps * ringLen;
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      indices.push(crIdx, base + jn, base + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Erzeugt einseitige Karosserie-Seitenwand (z. B. linker/rechter Kotflügel neben offenem Motorraum)
 * aus einer 2D-Seitenkontur + 3D-Wölbung + Radhaus-Ausschnitt.
 */
export function makeSideFender(x0, x1, {
  yBottom = 0.25,
  yTopFn,
  zInner = 0.42,
  zOuterFn,
  arch = null,
  stepsX = 28
} = {}) {
  // Pro X-Station ein geschlossener Querschnitt: innen-unten -> außen-unten -> außen-mitte -> außen-oben -> innen-oben
  const rings = [];
  for (let i = 0; i <= stepsX; i++) {
    const t = i / stepsX;
    const x = x0 + (x1 - x0) * t;
    const yTop = yTopFn(x, t);
    const zOut = zOuterFn(x, t);
    let yLow = yBottom;
    if (arch) {
      const dx = x - arch.x;
      if (Math.abs(dx) < arch.r) {
        yLow = Math.max(yLow, arch.y + Math.sqrt(arch.r * arch.r - dx * dx));
      }
    }
    const yMid = yLow + (yTop - yLow) * 0.56;
    const ySh = yLow + (yTop - yLow) * 0.88;
    const zLow = Math.max(zInner + 0.04, zOut - 0.055);
    const zSh = Math.max(zInner + 0.06, zOut - 0.035);
    rings.push([
      new THREE.Vector3(x, yLow, zInner),
      new THREE.Vector3(x, yLow, zLow),
      new THREE.Vector3(x, yMid, zOut),
      new THREE.Vector3(x, ySh, zSh),
      new THREE.Vector3(x, yTop, zSh - 0.04),
      new THREE.Vector3(x, yTop, zInner)
    ]);
  }
  const ringLen = rings[0].length;
  const positions = [];
  const indices = [];
  for (let s = 0; s <= stepsX; s++) {
    for (let j = 0; j < ringLen; j++) {
      const p = rings[s][j];
      positions.push(p.x, p.y, p.z);
    }
  }
  for (let s = 0; s < stepsX; s++) {
    const r0 = s * ringLen, r1 = (s + 1) * ringLen;
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      indices.push(r0 + j, r1 + j, r0 + jn, r1 + j, r1 + jn, r0 + jn);
    }
  }
  // Kappen vorne (s=0 -> -X außen) & hinten (s=stepsX -> +X außen)
  for (const [s, isFront] of [[0, true], [stepsX, false]]) {
    const c = new THREE.Vector3();
    for (const p of rings[s]) c.add(p);
    c.divideScalar(ringLen);
    const ci = positions.length / 3;
    positions.push(c.x, c.y, c.z);
    const base = s * ringLen;
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      if (isFront) indices.push(ci, base + j, base + jn);
      else indices.push(ci, base + jn, base + j);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Doppelseitig gewölbte Schale mit ECHTEM Normalen-Versatz (funktioniert für horizontale Hauben/Dächer
 * UND vertikale/geneigte Schalen wie das Schwalbe-Knieblech!).
 */
export function makeNormalShell(stations, { longSteps = 20, thickness = 0.018 } = {}) {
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
  const rows = longSteps + 1;
  const topGrid = [];
  for (let s = 0; s < rows; s++) {
    const t = s / longSteps;
    topGrid.push(curves.map((c) => c.getPoint(t)));
  }

  // Flächennormalen pro Gitterpunkt für gleichmäßige Blechdicke berechnen
  const normals = [];
  for (let s = 0; s < rows; s++) {
    const nRow = [];
    for (let j = 0; j < cols; j++) {
      const sPrev = Math.max(0, s - 1), sNext = Math.min(rows - 1, s + 1);
      const jPrev = Math.max(0, j - 1), jNext = Math.min(cols - 1, j + 1);
      const tx = topGrid[sNext][j].clone().sub(topGrid[sPrev][j]);
      const tz = topGrid[s][jNext].clone().sub(topGrid[s][jPrev]);
      const n = new THREE.Vector3().crossVectors(tz, tx).normalize();
      if (n.lengthSq() < 0.01) n.set(0, 1, 0);
      nRow.push(n);
    }
    normals.push(nRow);
  }

  const positions = [];
  const indices = [];
  const totalTop = rows * cols;
  for (let s = 0; s < rows; s++) {
    for (let j = 0; j < cols; j++) {
      const p = topGrid[s][j];
      positions.push(p.x, p.y, p.z);
    }
  }
  for (let s = 0; s < rows; s++) {
    for (let j = 0; j < cols; j++) {
      const p = topGrid[s][j].clone().addScaledVector(normals[s][j], -thickness);
      positions.push(p.x, p.y, p.z);
    }
  }

  for (let s = 0; s < rows - 1; s++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = s * cols + j, b = (s + 1) * cols + j, c = (s + 1) * cols + (j + 1), d = s * cols + (j + 1);
      indices.push(a, d, b, b, d, c);
      const a2 = totalTop + a, b2 = totalTop + b, c2 = totalTop + c, d2 = totalTop + d;
      indices.push(a2, b2, d2, b2, c2, d2);
    }
  }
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
 * Erzeugt ein gebogenes Decal-Mesh (z. B. SIMSON-Schriftzug auf gewölbtem Tank),
 * das sich über zFn(u, v) exakt an die Außenhaut anschmiegt ohne Clipping!
 */
export function makeCurvedDecal(x0, x1, y0, y1, zFn, side = 1, segX = 12, segY = 4) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const y = y0 + (y1 - y0) * v;
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const x = x0 + (x1 - x0) * u;
      const z = side * zFn(x, y, u, v);
      positions.push(x, y, z);
      uvs.push(side > 0 ? u : 1 - u, v);
    }
  }
  const row = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * row + ix, b = a + 1, c = a + row, d = c + 1;
      if (side > 0) indices.push(a, b, d, a, d, c);
      else indices.push(a, d, b, a, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * C-Profil-Schutzblech mit sauber geschlossenen Kanten.
 */
export function makeCurvedFender(radius, width, depth, startAng, endAng, segs = 26) {
  const prof = [
    [-width / 2, -depth],
    [-width * 0.43, -depth * 0.25],
    [-width * 0.24, 0],
    [0, depth * 0.16],
    [width * 0.24, 0],
    [width * 0.43, -depth * 0.25],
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
      const ca = Math.cos(ang), sa = Math.sin(ang);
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
    // Seitenkanten (j=0 und j=cols-1) schließen
    const aL = i * cols, bL = (i + 1) * cols;
    indices.push(aL, tot + aL, tot + bL, aL, tot + bL, bL);
    const aR = i * cols + (cols - 1), bR = (i + 1) * cols + (cols - 1);
    indices.push(aR, bR, tot + bR, aR, tot + bR, tot + aR);
  }
  // Stirnkanten (i=0 und i=segs) schließen
  for (let j = 0; j < cols - 1; j++) {
    const a0 = j, d0 = j + 1;
    indices.push(a0, d0, tot + d0, a0, tot + d0, tot + a0);
    const a1 = segs * cols + j, d1 = segs * cols + j + 1;
    indices.push(a1, tot + d1, d1, a1, tot + a1, tot + d1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function makeTextCanvasMat(text, {
  bg = '#f8fafc',
  fg = '#0f172a',
  border = '#1e293b',
  w = 256,
  h = 64,
  font = 'bold 34px sans-serif',
  roughness = 0.32,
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
  return new THREE.MeshStandardMaterial({ map: tex, roughness, metalness, polygonOffset: true, polygonOffsetFactor: -1 });
}

export function makeGraphicsCanvasMat(w, h, drawFn, {
  roughness = 0.28,
  metalness = 0.16,
  transparent = false,
  side = THREE.FrontSide,
  polygonOffset = true,
  clearcoat = 0
} = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (clearcoat > 0) {
    return new THREE.MeshPhysicalMaterial({
      map: tex,
      roughness,
      metalness,
      clearcoat,
      clearcoatRoughness: 0.08,
      transparent,
      side,
      polygonOffset,
      polygonOffsetFactor: polygonOffset ? -1 : 0
    });
  }
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness,
    metalness,
    transparent,
    side,
    polygonOffset,
    polygonOffsetFactor: polygonOffset ? -1 : 0
  });
}

/**
 * Erzeugt eine doppelt gekrümmte, dünnwandige Blechschale aus einer beliebigen
 * parametrischen Fläche pointFn(u, v) -> [x, y, z] (u, v in [0, 1]) mit echter Normalen-Dicke
 * und sauber geschlossenen Rändern. Perfekt für Schwalbe-Knieblech, Panzer, Kotflügel & Hauben!
 */
export function makeSculptedShell(uSegs, vSegs, pointFn, { thickness = 0.014, flipNormal = false } = {}) {
  const rows = uSegs + 1;
  const cols = vSegs + 1;
  const topGrid = [];
  for (let i = 0; i < rows; i++) {
    const u = i / uSegs;
    const row = [];
    for (let j = 0; j < cols; j++) {
      const v = j / vSegs;
      const p = pointFn(u, v);
      row.push(new THREE.Vector3(p[0], p[1], p[2]));
    }
    topGrid.push(row);
  }

  const normals = [];
  for (let i = 0; i < rows; i++) {
    const nRow = [];
    for (let j = 0; j < cols; j++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(rows - 1, i + 1);
      const j0 = Math.max(0, j - 1), j1 = Math.min(cols - 1, j + 1);
      const tu = topGrid[i1][j].clone().sub(topGrid[i0][j]);
      const tv = topGrid[i][j1].clone().sub(topGrid[i][j0]);
      const n = new THREE.Vector3().crossVectors(tv, tu).normalize();
      if (flipNormal) n.negate();
      if (n.lengthSq() < 1e-4) n.set(0, 1, 0);
      nRow.push(n);
    }
    normals.push(nRow);
  }

  const positions = [];
  const indices = [];
  const tot = rows * cols;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const p = topGrid[i][j];
      positions.push(p.x, p.y, p.z);
    }
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const p = topGrid[i][j].clone().addScaledVector(normals[i][j], -thickness);
      positions.push(p.x, p.y, p.z);
    }
  }

  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j, b = (i + 1) * cols + j, c = (i + 1) * cols + (j + 1), d = i * cols + (j + 1);
      if (!flipNormal) {
        indices.push(a, d, b, b, d, c);
        indices.push(tot + a, tot + b, tot + d, tot + b, tot + c, tot + d);
      } else {
        indices.push(a, b, d, b, c, d);
        indices.push(tot + a, tot + d, tot + b, tot + b, tot + d, tot + c);
      }
    }
  }
  // Ränder sauber schließen
  const stitchEdge = (idxList) => {
    for (let k = 0; k < idxList.length - 1; k++) {
      const a = idxList[k], b = idxList[k + 1];
      if (!flipNormal) indices.push(a, b, tot + a, b, tot + b, tot + a);
      else indices.push(a, tot + a, b, b, tot + a, tot + b);
    }
  };
  const eTop = [], eBot = [], eLeft = [], eRight = [];
  for (let i = 0; i < rows; i++) {
    eLeft.push(i * cols);
    eRight.push((rows - 1 - i) * cols + (cols - 1));
  }
  for (let j = 0; j < cols; j++) {
    eBot.push((rows - 1) * cols + j);
    eTop.push(cols - 1 - j);
  }
  stitchEdge(eLeft);
  stitchEdge(eBot);
  stitchEdge(eRight);
  stitchEdge(eTop);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Erzeugt eine doppelt gekrümmte, geschlossene Automobil-Seitenflanke (links `side=+1` oder rechts `side=-1`)
 * mit fein aufgelöster 3D-Wölbung (Bauch, Tumblehome, Schulterrundung, Sicken/Dentside-Mulde)
 * UND messerscharfen kreisrunden oder trapezförmigen Radhaus-Ausschnitten!
 */
export function makeSculptedFenderWall({
  xMin,
  xMax,
  xSteps = 84,
  ySteps = 12,
  side = 1,
  yBottomFn,
  yTopFn,
  zOuterFn,
  zInnerFn
}) {
  const xs = [];
  for (let i = 0; i <= xSteps; i++) xs.push(xMin + (xMax - xMin) * (i / xSteps));
  const cols = xs.length;
  const rows = ySteps + 1;

  // Geschlossener Querschnitts-Ring pro X-Station:
  // Außenwand von unten nach oben (rows Punkte) -> Innenwand von oben nach unten (rows Punkte)
  const ringLen = rows * 2;
  const positions = [];
  const indices = [];

  for (let ix = 0; ix < cols; ix++) {
    const x = xs[ix];
    const y0 = yBottomFn(x);
    const y1 = Math.max(y0 + 0.02, yTopFn(x));
    const outerPts = [];
    const innerPts = [];
    for (let iy = 0; iy < rows; iy++) {
      const v = iy / ySteps;
      const y = y0 + (y1 - y0) * v;
      const zo = zOuterFn(x, y, v);
      const zi = zInnerFn(x, y, v);
      outerPts.push([x, y, side * zo]);
      innerPts.push([x, y, side * zi]);
    }
    for (let iy = 0; iy < rows; iy++) positions.push(...outerPts[iy]);
    for (let iy = rows - 1; iy >= 0; iy--) positions.push(...innerPts[iy]);
  }

  for (let ix = 0; ix < cols - 1; ix++) {
    const r0 = ix * ringLen;
    const r1 = (ix + 1) * ringLen;
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      const a = r0 + j, b = r1 + j, c = r1 + jn, d = r0 + jn;
      if (side > 0) indices.push(a, b, d, b, c, d);
      else indices.push(a, d, b, b, d, c);
    }
  }
  // Front- (ix=0) & Heck-Kappe (ix=cols-1)
  for (const [ix, isFront] of [[0, true], [cols - 1, false]]) {
    const base = ix * ringLen;
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < ringLen; j++) {
      cx += positions[(base + j) * 3];
      cy += positions[(base + j) * 3 + 1];
      cz += positions[(base + j) * 3 + 2];
    }
    const ci = positions.length / 3;
    positions.push(cx / ringLen, cy / ringLen, cz / ringLen);
    const flip = (side > 0) ? isFront : !isFront;
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      if (flip) indices.push(ci, base + j, base + jn);
      else indices.push(ci, base + jn, base + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Echter optischer 3D-Scheinwerfer (parabolischer Chrom-Reflektor + Glühbirne + gewölbtes Klarglas + Chromring).
 * Front zeigt nach -X (Standard-Fahrtrichtung).
 */
export function makeOpticalHeadlight(radius, {
  bezelMat = null,
  lensMat = null,
  shape = 'round',
  width = 0.22,
  height = 0.16,
  depth = 0.055
} = {}) {
  const g = new THREE.Group();
  const reflectorM = stdMat(0xf1f5f9, 0.04, 1.0);
  const bulbM = stdMat(0xfffbeb, 0.08, 0.1, { emissive: 0xfff8dc, emissiveIntensity: 0.75 });
  const clearGlassM = lensMat || new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.05,
    metalness: 0.08,
    transparent: true,
    opacity: 0.42,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03
  });
  const bezelM = bezelMat || stdMat(0xe8eef6, 0.08, 0.97);

  if (shape === 'rect') {
    const innerH = height * 0.92;
    const innerW = width * 0.92;
    const cavityFront = 0.005;
    const cavityBack = Math.max(cavityFront + 0.016, depth * 0.85);
    const wallDepth = cavityBack - cavityFront;
    const wallCenterX = (cavityFront + cavityBack) * 0.5;
    const wallT = 0.006;

    // Offener, zurückgesetzter Spiegel-Reflektor (Rückwand + 4 dünne Seitenwände hinter x = +0.005)
    const backPlate = new THREE.Mesh(new THREE.BoxGeometry(wallT, innerH, innerW), reflectorM);
    backPlate.position.x = cavityBack;
    g.add(backPlate);
    for (const sy of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(wallDepth, wallT, innerW), reflectorM);
      wall.position.set(wallCenterX, sy * (innerH * 0.5 - wallT * 0.5), 0);
      g.add(wall);
    }
    for (const sz of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(wallDepth, innerH, wallT), reflectorM);
      wall.position.set(wallCenterX, 0, sz * (innerW * 0.5 - wallT * 0.5));
      g.add(wall);
    }

    const bulbX = depth * 0.50;
    const bulbR = Math.min(Math.min(width, height) * 0.13, Math.max(0.006, bulbX - 0.006));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(bulbR, 12, 10), bulbM);
    bulb.position.x = bulbX;
    bulb.userData.lightEmitter = true;
    g.add(bulb);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.008, height * 0.94, width * 0.94), clearGlassM);
    glass.position.x = -0.004;
    glass.userData.lightEmitter = true;
    g.add(glass);
    // Chromrahmen um Rechteckscheinwerfer
    const frameT = 0.014;
    for (const sy of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.024, frameT, width + frameT), bezelM);
      bar.position.set(0.002, sy * (height * 0.5), 0);
      g.add(bar);
    }
    for (const sz of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.024, height + frameT, frameT), bezelM);
      bar.position.set(0.002, 0, sz * (width * 0.5));
      g.add(bar);
    }
  } else {
    // Parabolischer Spiegel-Reflektor (LatheGeometry, offen nach -X!)
    const pts = [
      new THREE.Vector2(0.001, depth),
      new THREE.Vector2(radius * 0.36, depth * 0.86),
      new THREE.Vector2(radius * 0.70, depth * 0.48),
      new THREE.Vector2(radius * 0.95, 0)
    ];
    const bowlGeo = new THREE.LatheGeometry(pts, 24);
    bowlGeo.rotateZ(-Math.PI / 2); // +Y der Lathe -> +X (nach innen/hinten), Öffnung nach -X!
    g.add(new THREE.Mesh(bowlGeo, reflectorM));
    // 3D-Halogen-Glühbirne + Streukappe in der Mitte
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.22, 12, 10), bulbM);
    bulb.position.x = depth * 0.36;
    bulb.userData.lightEmitter = true;
    g.add(bulb);
    // Leicht nach -X gewölbte Glas-Streuscheibe (sitzt bündig im Chromring ohne Randspalt)
    const domeGeo = new THREE.SphereGeometry(radius * 0.96, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    domeGeo.rotateZ(Math.PI / 2); // Kuppel zeigt nach -X!
    const dome = new THREE.Mesh(domeGeo, clearGlassM);
    dome.scale.set(0.20, 1, 1);
    dome.position.x = 0;
    dome.userData.lightEmitter = true;
    g.add(dome);
    // Polierter Chrom-Scheinwerferring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.115, 10, 28).rotateY(Math.PI / 2), bezelM);
    g.add(ring);
  }
  return g;
}

/**
 * Erzeugt eine präzise extrudierte 2D-Seitenkontur (XY-Ebene, Extrusion in +Z) mit weichen Fasen
 * und echten kreisrunden / trapezförmigen Radhaus-Ausschnitten über THREE.Shape.
 * Optional mit `zTransform(x, y, z)` für sanfte Karosseriewölbung (Tumblehome / Hüftschwung).
 */
export function makeExtrudedPanel(buildShapeFn, depth, {
  bevelSize = 0.014,
  bevelThickness = 0.014,
  bevelSegments = 4,
  curveSegments = 24,
  zTransform = null
} = {}) {
  const shape = new THREE.Shape();
  buildShapeFn(shape);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0 && bevelThickness > 0,
    bevelSize,
    bevelThickness,
    bevelSegments,
    curveSegments
  });
  // ExtrudeGeometry extrudiert von z = -bevelThickness bis z = depth + bevelThickness;
  // auf [0, depth] um die Mitte z = depth/2 zentrieren
  geo.translate(0, 0, -depth * 0.5);
  if (zTransform) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const nz = zTransform(x, y, z);
      if (typeof nz === 'number') pos.setZ(i, nz);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return geo;
}

/**
 * Dunkle innere Radhaus-Schale (halber Zylinderbogen) hinter jedem Radlauf,
 * damit man niemals durch das Radhaus hindurch auf den Boden/Himmel sieht.
 */
export function makeWheelWellArch(cx, cy, r, depth, mat, zCenter = 0) {
  const g = new THREE.Group();
  const segs = 22;
  const positions = [];
  const indices = [];
  const hz = depth * 0.5;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI; // 0 (+X) über PI/2 (+Y) bis PI (-X)
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    positions.push(x, y, zCenter - hz, x, y, zCenter + hz);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    indices.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const wellMat = mat && mat.clone ? Object.assign(mat.clone(), { side: THREE.DoubleSide }) : mat;
  g.add(new THREE.Mesh(geo, wellMat));
  return g;
}

/**
 * Realistisches PKW-/Kart-/Monstertruck-Rad.
 * Unterstützt trabantRim (13"-Stahlfelge mit 12 Ovalschlitzen & Chrom-Radkappe),
 * kartRim (breite 11x6.00-5 Regen-Kartreifen & goldene 6-Loch-Tiefbettfelge) sowie
 * chevron (66"-Terra-Tires mit 44 V-Stollen, weißer Flankenbeschriftung & 20-Schrauben-Beadlock).
 */
export function makeCarWheel(name, x, y, z, radius, width, {
  rimColor = 0xd6dbe2,
  hubcap = true,
  chevron = false,
  trabantRim = false,
  kartRim = false,
  sidewallText = '',
  lugs = 4,
  spokes = 0,
  beadlock = false
} = {}) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);

  const tireM = stdMat(0x16181c, 0.88, 0.04);
  const grooveM = stdMat(0x0d0f12, 0.94, 0.02);
  const sidewallM = stdMat(0x21252c, 0.8, 0.05);
  const rimM = stdMat(rimColor, 0.22, 0.82);
  const chromeM = stdMat(0xe8eef6, 0.08, 0.97);
  const darkM = stdMat(0x1f232b, 0.55, 0.52);
  const outSign = z >= 0 ? 1 : -1;

  const rBase = chevron ? radius - 0.024 : radius;
  const rIn = radius * (chevron ? 0.45 : kartRim ? 0.54 : 0.57);
  const hw = width * 0.5;
  const pts = [
    new THREE.Vector2(rIn, -hw * 0.78),
    new THREE.Vector2(rIn + (rBase - rIn) * 0.36, -hw * 0.96),
    new THREE.Vector2(rBase * 0.92, -hw),
    new THREE.Vector2(rBase * 0.985, -hw * 0.84),
    new THREE.Vector2(rBase, -hw * 0.38),
    new THREE.Vector2(rBase, hw * 0.38),
    new THREE.Vector2(rBase * 0.985, hw * 0.84),
    new THREE.Vector2(rBase * 0.92, hw),
    new THREE.Vector2(rIn + (rBase - rIn) * 0.36, hw * 0.96),
    new THREE.Vector2(rIn, hw * 0.78)
  ];
  const tireGeo = new THREE.LatheGeometry(pts, 40);
  tireGeo.rotateX(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireM);
  tire.userData.tireSurface = true;
  g.add(tire);

  // Profilrillen für Straßen- & Kartreifen
  if (!chevron) {
    const grooveCount = kartRim ? 3 : 2;
    for (let gi = 0; gi < grooveCount; gi++) {
      const gz = ((gi + 0.5) / grooveCount - 0.5) * width * 0.58;
      const gr = new THREE.Mesh(new THREE.TorusGeometry(rBase - 0.002, 0.0045, 6, 36), grooveM);
      gr.position.z = gz;
      gr.userData.tireGroove = true;
      g.add(gr);
    }
  }

  const sw = new THREE.Mesh(new THREE.TorusGeometry((rIn + rBase) * 0.5, 0.008, 8, 36), sidewallM);
  sw.position.z = outSign * (hw * 0.94);
  g.add(sw);

  // Weiße Flankenbeschriftung (z. B. Monstertruck "TERRA FORCE 66x43-25")
  if (sidewallText) {
    const swMat = makeGraphicsCanvasMat(512, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2;
      ctx.save();
      ctx.fillStyle = '#f1f5f9';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const drawArcText = (str, startA, rad) => {
        const step = 0.095;
        const a0 = startA - ((str.length - 1) * step) / 2;
        for (let i = 0; i < str.length; i++) {
          const a = a0 + i * step;
          ctx.save();
          ctx.translate(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
          ctx.rotate(a + Math.PI / 2);
          ctx.fillText(str[i], 0, 0);
          ctx.restore();
        }
      };
      drawArcText(sidewallText, -Math.PI / 2, 178);
      drawArcText(sidewallText, Math.PI / 2, 178);
      ctx.restore();
    }, { transparent: true, roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide });
    const swRing = new THREE.Mesh(new THREE.RingGeometry(rIn * 1.05, rBase * 0.90, 40), swMat);
    swRing.position.z = outSign * (hw * 1.006);
    if (outSign < 0) swRing.rotation.y = Math.PI;
    g.add(swRing);
  }

  if (chevron) {
    // 22 Paare = 44 tiefe, scharfkantig-trapezförmige 66"-Tractor-Chevron-V-Stollen (wie Original Firestone Terra Tires!)
    const nLugs = 22;
    const lugLen = width * 0.48;
    const lugGeo = new THREE.BoxGeometry(0.072, lugLen, 0.044);
    // Außenkante leicht trapezförmig verjüngen für authentische geschnittene Stollen
    const lp = lugGeo.attributes.position;
    for (let vi = 0; vi < lp.count; vi++) {
      if (lp.getZ(vi) > 0) lp.setX(vi, lp.getX(vi) * 0.68);
    }
    lp.needsUpdate = true;
    lugGeo.computeVertexNormals();
    const rLug = rBase - 0.002;
    const radial = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const lugDir = new THREE.Vector3();
    const sideAxis = new THREE.Vector3();
    const basis = new THREE.Matrix4();
    for (let i = 0; i < nLugs; i++) {
      const a = (i / nLugs) * Math.PI * 2;
      for (const side of [-1, 1]) {
        const lug = new THREE.Mesh(lugGeo, tireM);
        const aOff = a + side * 0.06;
        const ca = Math.cos(aOff);
        const sa = Math.sin(aOff);
        const ang = side * 0.50;
        radial.set(ca, sa, 0);
        tangent.set(-sa, ca, 0);
        lugDir.set(tangent.x * Math.sin(ang), tangent.y * Math.sin(ang), Math.cos(ang));
        sideAxis.crossVectors(lugDir, radial);
        basis.makeBasis(sideAxis, lugDir, radial);
        lug.position.set(ca * rLug, sa * rLug, side * width * 0.21);
        lug.quaternion.setFromRotationMatrix(basis);
        g.add(lug);
      }
    }
  }

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(rIn + 0.012, rIn + 0.012, width * 0.84, 32, 1, true).rotateX(Math.PI / 2), rimM);
  g.add(barrel);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(rIn + 0.008, 0.012, 10, 36), chromeM);
  lip.position.z = outSign * (hw * 0.8);
  g.add(lip);

  const dish = new THREE.Mesh(new THREE.CylinderGeometry(rIn * 0.94, rIn * 0.88, width * 0.16, 30).rotateX(Math.PI / 2), rimM);
  dish.position.z = outSign * (hw * (kartRim ? 0.14 : 0.28));
  g.add(dish);

  if (trabantRim) {
    // Authentische 13"-Trabant-Stahlfelge: 12 dunkle Oval-Kühlschlitze + gewölbte Chrom-Radkappe
    const rimFace = new THREE.Mesh(new THREE.CylinderGeometry(rIn * 0.92, rIn * 0.92, 0.018, 32).rotateX(Math.PI / 2), rimM);
    rimFace.position.z = outSign * (hw * 0.46);
    g.add(rimFace);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const slot = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.022, 10).rotateX(Math.PI / 2), darkM);
      slot.scale.set(1.45, 0.72, 1);
      slot.position.set(Math.cos(a) * rIn * 0.74, Math.sin(a) * rIn * 0.74, outSign * (hw * 0.48));
      slot.rotation.z = a;
      g.add(slot);
    }
    const capRing = new THREE.Mesh(new THREE.TorusGeometry(rIn * 0.52, 0.008, 8, 28), chromeM);
    capRing.position.z = outSign * (hw * 0.56);
    g.add(capRing);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(rIn * 0.54, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.46), chromeM);
    cap.rotation.x = outSign > 0 ? Math.PI / 2 : -Math.PI / 2;
    cap.position.z = outSign * (hw * 0.48);
    g.add(cap);
  } else if (kartRim) {
    // Tiefbett-Gold-Kartfelge mit 6 CNC-Ausschnitten & zentraler Achsmutter
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.BoxGeometry(rIn * 0.74, rIn * 0.16, 0.018), rimM);
      sp.position.set(Math.cos(a) * rIn * 0.46, Math.sin(a) * rIn * 0.46, outSign * hw * 0.24);
      sp.rotation.z = a;
      g.add(sp);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.016, 6).rotateX(Math.PI / 2), chromeM);
      b.position.set(Math.cos(a + 0.52) * rIn * 0.8, Math.sin(a + 0.52) * rIn * 0.8, outSign * hw * 0.68);
      g.add(b);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(rIn * 0.28, rIn * 0.3, width * 0.36, 16).rotateX(Math.PI / 2), darkM);
    hub.position.z = outSign * hw * 0.32;
    g.add(hub);
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(rIn * 0.15, rIn * 0.15, 0.02, 6).rotateX(Math.PI / 2), chromeM);
    nut.position.z = outSign * hw * 0.52;
    g.add(nut);
  } else {
    if (spokes > 0) {
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * Math.PI * 2;
        const sp = new THREE.Mesh(new THREE.BoxGeometry(rIn * 0.78, rIn * 0.16, 0.028), rimM);
        sp.position.set(Math.cos(a) * rIn * 0.48, Math.sin(a) * rIn * 0.48, outSign * hw * 0.56);
        sp.rotation.z = a;
        g.add(sp);
      }
    }

    if (beadlock) {
      const bl = new THREE.Mesh(new THREE.TorusGeometry(rIn * 0.95, 0.019, 10, 32), darkM);
      bl.position.z = outSign * (hw * 0.84);
      g.add(bl);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.022, 6).rotateX(Math.PI / 2), chromeM);
        b.position.set(Math.cos(a) * rIn * 0.95, Math.sin(a) * rIn * 0.95, outSign * (hw * 0.87));
        g.add(b);
      }
    }

    if (hubcap) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(rIn * 0.56, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.44), chromeM);
      cap.rotation.x = outSign > 0 ? Math.PI / 2 : -Math.PI / 2;
      cap.position.z = outSign * (hw * 0.44);
      g.add(cap);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.015, 0.02), darkM);
        slot.position.set(Math.cos(a) * rIn * 0.74, Math.sin(a) * rIn * 0.74, outSign * (hw * 0.37));
        slot.rotation.z = a;
        g.add(slot);
      }
    } else {
      const centerHub = new THREE.Mesh(new THREE.CylinderGeometry(rIn * 0.28, rIn * 0.32, width * 0.48, 18).rotateX(Math.PI / 2), darkM);
      centerHub.position.z = outSign * (hw * 0.42);
      g.add(centerHub);
      const capRing = new THREE.Mesh(new THREE.TorusGeometry(rIn * 0.29, 0.012, 8, 20), chromeM);
      capRing.position.z = outSign * (hw * 0.65);
      g.add(capRing);
      for (let i = 0; i < lugs; i++) {
        const a = (i / lugs) * Math.PI * 2;
        const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.025, 6).rotateX(Math.PI / 2), chromeM);
        nut.position.set(Math.cos(a) * rIn * 0.44, Math.sin(a) * rIn * 0.44, outSign * (hw * 0.56));
        g.add(nut);
      }
    }
  }

  return g;
}

export function makeSpokedWheel(name, x, y, z, radius = 0.29, tireHalfW = 0.038) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);

  const tireM = stdMat(0x16181c, 0.88, 0.04);
  const grooveM = stdMat(0x0d0f12, 0.94, 0.02);
  const chromeM = stdMat(0xe8eef6, 0.08, 0.97);
  const aluM = stdMat(0xb8c0cc, 0.3, 0.85);
  const darkAluM = stdMat(0x7c8490, 0.42, 0.75);

  const rRim = radius - 0.066;
  const pts = [
    new THREE.Vector2(rRim, -tireHalfW * 0.76),
    new THREE.Vector2(rRim + 0.025, -tireHalfW),
    new THREE.Vector2(radius - 0.012, -tireHalfW * 0.72),
    new THREE.Vector2(radius, 0),
    new THREE.Vector2(radius - 0.012, tireHalfW * 0.72),
    new THREE.Vector2(rRim + 0.025, tireHalfW),
    new THREE.Vector2(rRim, tireHalfW * 0.76)
  ];
  const tireGeo = new THREE.LatheGeometry(pts, 40);
  tireGeo.rotateX(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireM);
  tire.userData.tireSurface = true;
  g.add(tire);

  // Heidenau-Längsrillen im Motorradreifen
  for (const gz of [-tireHalfW * 0.34, tireHalfW * 0.34]) {
    const gr = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.005, 0.003, 6, 36), grooveM);
    gr.position.z = gz;
    gr.userData.tireGroove = true;
    g.add(gr);
  }

  // Chrom-Tiefbettfelge + Ventil
  g.add(new THREE.Mesh(new THREE.TorusGeometry(rRim - 0.004, 0.0155, 12, 40), chromeM));
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.022, 8), darkAluM);
  valve.position.set(0, rRim - 0.024, 0);
  g.add(valve);

  // Verrippte Simson-Aluminium-Bremstrommel (Radnabe)
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.084, 24).rotateX(Math.PI / 2), aluM));
  for (let ri = -2; ri <= 2; ri++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.069, 0.0035, 6, 24), darkAluM);
    rib.position.z = ri * 0.013;
    g.add(rib);
  }
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.102, 22).rotateX(Math.PI / 2), aluM));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.145, 12).rotateX(Math.PI / 2), chromeM));

  // 32 exakt von Nabenflansch zu Felgenmitte gespannte Kreuzspeichen
  const UP = new THREE.Vector3(0, 1, 0);
  const rimInnerR = rRim - 0.008;
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const side = i % 2 === 0 ? 1 : -1;
    const cross = ((i >> 1) % 2 === 0 ? 1 : -1) * 0.22;
    const p0 = new THREE.Vector3(Math.cos(a) * 0.058, Math.sin(a) * 0.058, side * 0.024);
    const p1 = new THREE.Vector3(Math.cos(a + cross) * rimInnerR, Math.sin(a + cross) * rimInnerR, 0);
    const dir = p1.clone().sub(p0);
    const len = dir.length();
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, len, 5), chromeM);
    sp.position.copy(p0).add(p1).multiplyScalar(0.5);
    sp.quaternion.setFromUnitVectors(UP, dir.normalize());
    g.add(sp);
  }

  return g;
}
