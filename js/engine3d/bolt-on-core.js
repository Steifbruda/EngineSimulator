// Gemeinsame Werkzeuge für alle Anbauteile (bolt-ons*.js): Vermessung der Detailmodelle,
// Grundkörper, Werkstoffe und das Zusammenfassen der Geometrie zu wenigen Meshes.
// Koordinaten: Wurzel des Detailmodells, Meter, X entlang der Kurbelwelle (vorne = -X, Schwungrad = +X), Z nach oben.
import * as THREE from '../vendor/three/three.module.min.js';
import { mergeGeometries } from '../vendor/three/BufferGeometryUtils.js';

export { THREE };
export const UP = new THREE.Vector3(0, 0, 1);
export const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
export const X = AXES[0];

// Werkstoffe; "from" übernimmt das gleichnamige Material des Detailmodells, damit Glanz und Licht passen
export const PALETTE = {
  abgas: { from: 'abgas', color: 0x8b8d91, metalness: 0.85, roughness: 0.42 },
  titan: { color: 0x8a93b8, metalness: 0.95, roughness: 0.3 },
  chrom: { color: 0xe6e9ed, metalness: 1, roughness: 0.08 },
  edelstahl: { color: 0xc4c9cf, metalness: 1, roughness: 0.2 },
  alu: { from: 'alu_glatt', color: 0xd5dbe2, metalness: 0.92, roughness: 0.18 },
  aluguss: { from: 'alu_guss', color: 0xa9b0b8, metalness: 0.75, roughness: 0.5 },
  stahl: { from: 'stahl', color: 0x9aa3ad, metalness: 0.9, roughness: 0.32 },
  dunkel: { from: 'stahl_dunkel', color: 0x2b2f35, metalness: 0.7, roughness: 0.45 },
  schwarz: { color: 0x17191c, metalness: 0.35, roughness: 0.6 },
  kunststoff: { color: 0x1d1f22, metalness: 0.05, roughness: 0.62 },
  carbon: { color: 0x202326, metalness: 0.55, roughness: 0.22 },
  messing: { from: 'messing', color: 0xc8a24a, metalness: 0.9, roughness: 0.3 },
  kupfer: { color: 0xb8733e, metalness: 0.95, roughness: 0.3 },
  gummi: { color: 0x15171a, metalness: 0.05, roughness: 0.75 },
  geflecht: { color: 0x7d858f, metalness: 0.8, roughness: 0.55 },
  kern: { color: 0x6f757c, metalness: 0.8, roughness: 0.48 },
  rot: { color: 0xc81e1e, metalness: 0.65, roughness: 0.3 },
  blau: { color: 0x1d4ed8, metalness: 0.65, roughness: 0.3 },
  gelb: { color: 0xeab308, metalness: 0.5, roughness: 0.35 },
  gruen: { color: 0x15803d, metalness: 0.55, roughness: 0.35 },
  orange: { color: 0xea580c, metalness: 0.55, roughness: 0.35 },
  silikon_blau: { color: 0x1e40af, metalness: 0.05, roughness: 0.55 },
  silikon_rot: { color: 0xb91c1c, metalness: 0.05, roughness: 0.55 },
  weiss: { color: 0xf5f5f4, metalness: 0, roughness: 0.5 },
  milchig: { color: 0xe5e7eb, metalness: 0, roughness: 0.35 },
  filter_rot: { color: 0xb91c1c, metalness: 0.1, roughness: 0.85 }
};
export const HOT = ['abgas', 'titan', 'edelstahl'];

// ---------- Vermessung (Ruhelage der Teile, unabhängig von Kurbelwinkel und Explosionsansicht) ----------

export function partMatrix(part) {
  return new THREE.Matrix4().compose(part.pos, part.quat, part.scale);
}

export function boxOf(parts) {
  const box = new THREE.Box3();
  for (const part of parts) {
    const g = part.obj.geometry;
    if (!g) continue;
    if (!g.boundingBox) g.computeBoundingBox();
    box.union(g.boundingBox.clone().applyMatrix4(partMatrix(part)));
  }
  return box;
}

export const centerOf = (box) => box.getCenter(new THREE.Vector3());
export const sizeOf = (box) => box.getSize(new THREE.Vector3());

// Halbe Ausdehnung einer Box entlang einer Richtung
export function halfAlong(box, dir) {
  const s = sizeOf(box);
  return (Math.abs(s.x * dir.x) + Math.abs(s.y * dir.y) + Math.abs(s.z * dir.z)) / 2;
}

// Achse der kleinsten bzw. größten Ausdehnung
export function axisOf(box, smallest) {
  const s = sizeOf(box).toArray();
  let best = 0;
  for (let i = 1; i < 3; i++) if (smallest ? s[i] < s[best] : s[i] > s[best]) best = i;
  return AXES[best].clone();
}

// Oberflächenpunkte eines Teils mit Normalen
export function surface(part, max = 1500) {
  const g = part.obj.geometry;
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const m = partMatrix(part);
  const nm = new THREE.Matrix3().getNormalMatrix(m);
  const out = [];
  const limit = max > 0 ? max : 1500;
  const step = Math.max(1, Math.floor(pos.count / limit));
  for (let i = 0; i < pos.count; i += step) {
    const p = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m);
    const n = nor ? new THREE.Vector3().fromBufferAttribute(nor, i).applyMatrix3(nm).normalize() : UP.clone();
    out.push({ p, n });
  }
  return out;
}

// Teile mit gleichem Namen und Nummer: turbine_housing, turbine_housing_1, intake_cam_sprocket_1_1 ...
export function bySuffix(parts, base) {
  const map = new Map();
  const re = new RegExp(`^${base}((?:_\\d+)*)$`);
  for (const part of parts) {
    const m = re.exec(part.obj.userData.partId);
    if (m) map.set(m[1] || '', [...(map.get(m[1] || '') || []), part]);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export const find = (model, re) => model.parts.filter((p) => re.test(p.obj.userData.partId));
export const has = (model, re) => model.parts.some((p) => re.test(p.obj.userData.partId));

export const horizontal = (v) => {
  const h = new THREE.Vector3(v.x, v.y, 0);
  return h.lengthSq() < 1e-8 ? new THREE.Vector3(0, -1, 0) : h.normalize();
};

// Eckdaten eines Motors: Gesamtbox, Kurbelachse, Block, Vorder- und Hinterkante
export function engineFrame(model) {
  const all = boxOf(model.parts);
  const crank = find(model, /^(crankshaft|eccentric_shaft|crankshaft_front|crankshaft_rear|crank_journal)(_\d+)*$/);
  const cb = crank.length ? boxOf(crank) : all;
  const cc = centerOf(cb);
  const blockParts = find(model, /^(engine_block|crankcase|crankcase_left|crankcase_right|rotor_housing|side_housing_[a-z]+)(_\d+)*$/);
  const core = blockParts.length ? boxOf(blockParts) : all.clone();
  const rearParts = find(model, /^(flywheel|pressure_plate|clutch_disc|ring_gear|torque_converter_[a-z]+)$/);
  const rear = rearParts.length ? boxOf(rearParts).max.x : core.max.x;
  const pan = find(model, /^oil_pan$/);
  const bottom = pan.length ? boxOf(pan).min.z : core.min.z;
  const size = sizeOf(all);
  return {
    all,
    core,
    center: centerOf(all),
    crankY: cc.y,
    crankZ: cc.z,
    front: all.min.x,
    rear,
    bottom,
    top: all.max.z,
    size,
    // Maßstab gegenüber einem 2-Liter-Reihenvierer (Länge ~0,65 m)
    k: THREE.MathUtils.clamp(Math.max(size.x, size.y, size.z) / 0.7, 0.45, 1.6)
  };
}

// Hindernisse für die Platzsuche: Boxen aller Teile außer den ausgenommenen
export function obstacles(model, except) {
  return model.parts
    .filter((p) => !(except && except.test(p.obj.userData.partId)))
    .map((p) => boxOf([p]))
    .filter((b) => !b.isEmpty());
}

export function overlapVolume(box, list) {
  let sum = 0;
  for (const o of list) {
    const i = box.clone().intersect(o);
    if (!i.isEmpty()) {
      const s = sizeOf(i);
      sum += s.x * s.y * s.z;
    }
  }
  return sum;
}

// Ende eines rohrförmigen Teils: Mittelpunkt und Radius des Rohrquerschnitts am Ende, das am weitesten von "from" weg liegt
export function pipeEnd(parts, from, { preferLowZ = false } = {}) {
  const pts = parts.flatMap((p) => surface(p).map((s) => s.p));
  if (!pts.length) return null;
  const axis = axisOf(boxOf(parts), false);
  const along = pts.map((p) => p.dot(axis));
  const lo = Math.min(...along);
  const hi = Math.max(...along);
  const len = Math.max(1e-4, hi - lo);
  const ring = (a, b) => {
    const sel = pts.filter((p, k) => along[k] >= a && along[k] <= b);
    const c = sel.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, sel.length));
    const r = sel.reduce((acc, p) => {
      const d = p.clone().sub(c);
      return acc + Math.sqrt(Math.max(0, d.lengthSq() - d.dot(axis) ** 2));
    }, 0) / Math.max(1, sel.length);
    return { c, r };
  };
  const a = ring(lo, lo + len * 0.08);
  const b = ring(hi - len * 0.08, hi);
  const far =
    preferLowZ && Math.abs(axis.z) > 0.7
      ? (a.c.z <= b.c.z ? a : b)
      : (a.c.distanceTo(from) > b.c.distanceTo(from) ? a : b);
  const near = far === a ? b : a;
  const dir = far.c.clone().sub(near.c);
  if (dir.lengthSq() < 1e-8) dir.copy(axis);
  return { p: far.c, r: far.r, dir: dir.normalize(), other: near.c };
}

// Punkt der Oberfläche, der einem Ziel am nächsten liegt (um den halben Querschnitt nach innen versetzt)
export function nearestOn(parts, target, inset = 0) {
  let best = null;
  for (const part of parts) {
    for (const s of surface(part, 900)) {
      const d = s.p.distanceToSquared(target);
      if (!best || d < best.d) best = { d, p: s.p, n: s.n };
    }
  }
  if (!best) return null;
  return { p: best.p.clone().addScaledVector(best.n, -inset), n: best.n.clone() };
}

// ---------- Geometrie ----------

// Lokales Achsenkreuz: lokale +Y zeigt in yDir, lokale +X möglichst in xHint
export function frame(origin, yDir, xHint) {
  const y = yDir.clone().normalize();
  let x = (xHint || AXES[0]).clone();
  x.addScaledVector(y, -x.dot(y));
  if (x.lengthSq() < 1e-6) {
    x = Math.abs(y.x) < 0.9 ? AXES[0].clone() : AXES[1].clone();
    x.addScaledVector(y, -x.dot(y));
  }
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, y).normalize();
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(origin);
}

// Achsenkreuz aus drei Richtungen: lokale X/Y/Z = ax/ay/az (werden orthonormalisiert)
export function basis(origin, ax, ay) {
  const x = ax.clone().normalize();
  const y = ay.clone().addScaledVector(x, -ay.dot(x)).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(origin);
}

export const lathe = (profile, seg = 32) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), seg);
export const cyl = (r1, r2, h, seg = 24) => new THREE.CylinderGeometry(r2, r1, h, seg).translate(0, h / 2, 0);
export const hex = (r, h) => new THREE.CylinderGeometry(r, r, h, 6).translate(0, h / 2, 0);
export const torus = (R, r, seg = 28) => new THREE.TorusGeometry(R, r, 10, seg).rotateX(Math.PI / 2);
export const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
export const sphere = (r, seg = 18) => new THREE.SphereGeometry(r, seg, Math.max(8, seg >> 1));
export const tube = (points, r, seg = 10) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, 'centripetal'), Math.max(24, points.length * 12), r, seg, false);
// Quader mit abgerundeten Ecken im Grundriss (lokal X × Y), Höhe z entlang lokaler Z, Mitte im Ursprung
export function roundBox(x, y, z, rad = 0.004) {
  const r = Math.max(1e-4, Math.min(rad, x / 2 - 1e-4, y / 2 - 1e-4));
  const shape = new THREE.Shape();
  const w = x / 2 - r;
  const h = y / 2 - r;
  shape.moveTo(-w, -y / 2);
  shape.lineTo(w, -y / 2);
  shape.quadraticCurveTo(x / 2, -y / 2, x / 2, -h);
  shape.lineTo(x / 2, h);
  shape.quadraticCurveTo(x / 2, y / 2, w, y / 2);
  shape.lineTo(-w, y / 2);
  shape.quadraticCurveTo(-x / 2, y / 2, -x / 2, h);
  shape.lineTo(-x / 2, -h);
  shape.quadraticCurveTo(-x / 2, -y / 2, -w, -y / 2);
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1e-4, z), bevelEnabled: false, curveSegments: 5 });
  g.translate(0, 0, -z / 2);
  return g;
}
// Elliptischer Zylinder (Topf) entlang lokaler +Y, Querschnitt rx × rz
export const ovalCyl = (rx, rz, h, seg = 28) => new THREE.CylinderGeometry(1, 1, h, seg).scale(rx, 1, rz).translate(0, h / 2, 0);

// Rohr von a nach b als Zylinder (gerade Strecke)
export function rod(a, b, r, seg = 16) {
  const d = b.clone().sub(a);
  const len = d.length();
  if (len < 1e-5) return null;
  return { geo: cyl(r, r, len, seg), m: frame(a, d) };
}

// ---------- Baugruppen ----------

// Sammelt die Geometrie einer Baugruppe je Werkstoff und erzeugt daraus wenige Meshes
export class Assembly {
  constructor(model, partId, label, workshopGroup, dims, explode, hot = false, opts = {}) {
    Object.assign(this, { model, partId, label, workshopGroup, dims, explode: explode || new THREE.Vector3(), hot, opts });
    this.geos = new Map();
  }

  add(geo, mat, matrix) {
    if (!geo) return this;
    if (matrix) geo.applyMatrix4(matrix);
    if (!this.geos.has(mat)) this.geos.set(mat, []);
    this.geos.get(mat).push(geo);
    return this;
  }

  // Gerade Strecke als Rohr
  rod(a, b, r, mat, seg = 16) {
    const s = rod(a, b, r, seg);
    if (s) this.add(s.geo, mat, s.m);
    return this;
  }

  tube(points, r, mat, seg = 10) {
    const clean = points.filter((p, i) => i === 0 || p.distanceToSquared(points[i - 1]) > 1e-8);
    if (clean.length >= 2) this.add(tube(clean, r, seg), mat);
    return this;
  }

  meshes() {
    const out = [];
    const single = this.geos.size === 1;
    for (const [key, list] of this.geos) {
      const normalized = list.map((g) => (g.index ? g.toNonIndexed() : g));
      const merged = mergeGeometries(normalized);
      for (let i = 0; i < list.length; i++) {
        if (normalized[i] !== list[i]) normalized[i].dispose();
        list[i].dispose();
      }
      if (!merged) continue;
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      const isName = typeof key === 'string';
      const mat = isName ? material(this.model, key) : key;
      const keyName = isName ? key : mat.name || 'tag';
      const id = this.opts.exactId && single ? this.partId : `${this.partId}_${keyName}`;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = id;
      mesh.userData = {
        partId: id,
        label: this.label,
        workshopGroup: this.workshopGroup,
        group: this.hot && isName && HOT.includes(key) && !this.dims ? 'Abgas' : this.dims,
        hot: Boolean(this.hot && isName && HOT.includes(key)),
        explode: this.explode.toArray()
      };
      if (this.opts.housing && isName && !HOT.includes(key)) mesh.userData.housing = 1;
      out.push(mesh);
    }
    return out;
  }
}

export function material(model, key) {
  const spec = PALETTE[key] || PALETTE.stahl;
  const source = spec.from && model && model.parts.find((p) => p.obj.material && p.obj.material.name === spec.from);
  const mat = source
    ? source.obj.material.clone()
    : new THREE.MeshStandardMaterial({ color: spec.color, metalness: spec.metalness, roughness: spec.roughness });
  mat.name = key;
  mat.side = THREE.DoubleSide;
  mat.transparent = false;
  mat.opacity = 1;
  mat.depthWrite = true;
  mat.vertexColors = false;
  mat.normalMap = null;
  if (mat.normalScale) mat.normalScale.set(1, 1);
  if (mat.emissive) mat.emissive.setHex(0);
  return mat;
}

// Typenschild mit Text (Canvas-Textur); null ohne DOM
export function tagMaterial(text, { bg = '#d4d8dd', fg = '#111827', w = 256, h = 96, name = 'schild' } = {}) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = fg;
  g.lineWidth = 6;
  g.strokeRect(5, 5, w - 10, h - 10);
  g.fillStyle = fg;
  let size = 58;
  g.font = `bold ${size}px Arial, sans-serif`;
  while (g.measureText(text).width > w - 28 && size > 18) {
    size -= 4;
    g.font = `bold ${size}px Arial, sans-serif`;
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: tex, metalness: 0.35, roughness: 0.45, side: THREE.DoubleSide });
  m.name = name;
  return m;
}

// Schild flach auf einer Fläche: Normale n, Textoberkante zeigt nach "up"
export function addTag(asm, text, at, n, up, w = 0.05, opts) {
  const mat = tagMaterial(text, opts);
  const nn = n.clone().normalize();
  let u = up.clone().addScaledVector(nn, -up.dot(nn));
  if (u.lengthSq() < 1e-6) u = Math.abs(nn.z) < 0.9 ? UP.clone() : X.clone();
  u.normalize();
  const right = new THREE.Vector3().crossVectors(u, nn).normalize();
  const m = new THREE.Matrix4().makeBasis(right, u, nn).setPosition(at.clone().addScaledVector(nn, 0.0012));
  const h = w * 0.375;
  asm.add(new THREE.PlaneGeometry(w, h), mat || 'alu', m);
  return asm;
}

// AN-Verschraubung mit Sechskant, Achse lokal +Y
export function anFitting(asm, at, dir, color, r = 0.008) {
  asm.add(hex(r, r * 1.6), color, frame(at, dir));
  asm.add(cyl(r * 0.62, r * 0.62, r * 1.4), 'alu', frame(at.clone().addScaledVector(dir, r * 1.5), dir));
}

// Schlauchschelle als Ring um eine Achse
export function clamp(asm, at, dir, r, mat = 'stahl') {
  asm.add(torus(r * 1.08, Math.max(0.0012, r * 0.12)), mat, frame(at, dir));
}

// Erzeugt ein einzelnes animiertes Teil mit lokalem Drehpunkt/Ursprung pos & quat
export function animatedPart(model, { partId, label, workshopGroup, dims, explode, pos, quat, k, hot = false, exactId = true }, buildFn) {
  const asm = new Assembly(model, partId, label, workshopGroup, dims, explode, hot, { exactId });
  buildFn(asm);
  const meshes = asm.meshes();
  const qRot = quat ? quat.clone() : new THREE.Quaternion();
  for (const m of meshes) {
    if (pos) m.position.copy(pos);
    m.quaternion.copy(qRot);
    if (k) m.userData.k = k;
  }
  return meshes;
}

// Lüfterrad mit feststehendem Rahmen in asm und animiertem Flügelrad als eigenständigem Mesh
export function fanMeshes(model, { asm, partId, label, workshopGroup, dims, explode, at, dir, R, blades = 7, mat = 'kunststoff' }) {
  asm.add(torus(R, R * 0.025, 40), mat, frame(at.clone().addScaledVector(dir, R * 0.09), dir));
  const quat = new THREE.Quaternion().setFromRotationMatrix(frame(new THREE.Vector3(), dir));
  return animatedPart(model, {
    partId,
    label,
    workshopGroup,
    dims,
    explode,
    pos: at.clone(),
    quat,
    k: { t: 'fan', ax: [0, 1, 0] }
  }, (fAsm) => {
    fAsm.add(cyl(R * 0.22, R * 0.22, R * 0.18, 24), mat);
    for (let i = 0; i < blades; i++) {
      const g = box(R * 0.7, R * 0.02, R * 0.26);
      g.translate(R * 0.55, 0, 0);
      g.rotateX(0.35);
      g.rotateY((i / blades) * Math.PI * 2);
      g.translate(0, R * 0.09, 0);
      fAsm.add(g, mat);
    }
  });
}

// Lüfterrad: Nabe und schräg gestellte Flügel um Achse dir
export function fan(asm, at, dir, R, blades = 7, mat = 'kunststoff') {
  asm.add(cyl(R * 0.22, R * 0.22, R * 0.18, 24), mat, frame(at, dir));
  const f = frame(at.clone().addScaledVector(dir, R * 0.09), dir);
  for (let i = 0; i < blades; i++) {
    const g = box(R * 0.7, R * 0.02, R * 0.26);
    g.translate(R * 0.55, 0, 0);
    g.rotateX(0.35);
    g.rotateY((i / blades) * Math.PI * 2);
    asm.add(g, mat, f);
  }
  asm.add(torus(R, R * 0.025, 40), mat, frame(at.clone().addScaledVector(dir, R * 0.09), dir));
}

// Kühlerblock mit Lamellen: Mitte c, Netzfläche w (lokal X) × h (lokal Z), Tiefe d entlang n
export function radiatorCore(asm, c, n, side, w, h, d, finMat = 'kern', step = 0.011) {
  const up = new THREE.Vector3().crossVectors(n, side).normalize();
  const m = basis(c, side, up);
  asm.add(box(w, h, d * 0.6), 'dunkel', m);
  const rows = Math.max(4, Math.round(h / step));
  for (let i = 0; i <= rows; i++) {
    const z = -h / 2 + (i * h) / rows;
    asm.add(box(w, 0.0016, d), finMat, basis(c.clone().addScaledVector(up, z), side, up));
  }
  return up;
}

// Optionen und Bezeichnungen aus dem Werkstattkatalog
export function optName(slot, option, fallback = '') {
  const es = typeof window !== 'undefined' ? window.EngineSim : globalThis.EngineSim;
  if (!es || !es.PART_CATEGORIES) return fallback || option;
  for (const cat of es.PART_CATEGORIES) {
    for (const s of cat.slots) {
      if (s.slotId !== slot) continue;
      const hit = s.options.find((o) => o.id === option);
      if (hit) return hit.name;
    }
  }
  return fallback || option;
}

export function optData(slot, option) {
  const es = typeof window !== 'undefined' ? window.EngineSim : globalThis.EngineSim;
  if (!es || !es.PART_CATEGORIES) return null;
  for (const cat of es.PART_CATEGORIES) {
    for (const s of cat.slots) {
      if (s.slotId !== slot) continue;
      return s.options.find((o) => o.id === option) || null;
    }
  }
  return null;
}

// Einheit (Lader, Filter, Vergaser aus assets/models/parts/units) an einer Aufnahme klonen.
// at: { position, quaternion, scale }; liefert die Meshes in Wurzelkoordinaten
export function placeUnit(unit, at, { suffix = '', label = '', explode = [0, 0, 0] } = {}) {
  const out = [];
  const turn = new THREE.Matrix4().makeRotationFromQuaternion(at.quaternion);
  const v = new THREE.Vector3();
  unit.traverse((src) => {
    if (!src.isMesh) return;
    const o = src.clone();
    o.geometry = src.geometry.clone();
    o.material = Array.isArray(src.material) ? src.material.map((m) => m.clone()) : src.material.clone();
    o.userData = { ...src.userData, partId: (src.userData.partId || src.name) + suffix, label: (src.userData.label || src.name) + label };
    o.position.multiplyScalar(at.scale).applyQuaternion(at.quaternion).add(at.position);
    o.quaternion.premultiply(at.quaternion);
    o.scale.multiplyScalar(at.scale);
    v.fromArray(src.userData.explode || [0, 0, 0]).applyMatrix4(turn);
    o.userData.explode = [v.x + explode[0], v.y + explode[1], v.z + explode[2]];
    if (src.userData.k && src.userData.k.t === 'sl') o.userData.k = { ...src.userData.k, l: src.userData.k.l * at.scale };
    out.push(o);
  });
  return out;
}

// Ruhebox einer Einheit in ihren eigenen Koordinaten (für Anschlusspunkte)
export function unitBox(unit, re) {
  const box3 = new THREE.Box3();
  unit.updateMatrixWorld(true);
  const root = new THREE.Matrix4();
  // Koordinaten relativ zum Elternknoten der Teile (Z-oben), wie placeUnit sie verwendet
  unit.traverse((src) => {
    if (!src.isMesh || (re && !re.test(src.userData.partId || src.name))) return;
    if (!src.geometry.boundingBox) src.geometry.computeBoundingBox();
    root.compose(src.position, src.quaternion, src.scale);
    box3.union(src.geometry.boundingBox.clone().applyMatrix4(root));
  });
  return box3;
}

// Teile des Modells als eigenständige Kopien mit neuer Lage (zum Vergrößern/Verschieben vorhandener Teile)
export function cloneParts(parts, place, { suffix = '_neu', label = '' } = {}) {
  return parts.map((part) => {
    const o = part.obj.clone();
    o.geometry = part.obj.geometry.clone();
    o.material = part.obj.material.clone();
    const t = place(part);
    o.position.copy(t.position);
    o.quaternion.copy(t.quaternion || part.quat);
    o.scale.copy(t.scale);
    o.userData = {
      ...part.obj.userData,
      partId: part.obj.userData.partId + suffix,
      label: (part.obj.userData.label || '') + label,
      explode: part.explode.toArray()
    };
    if (part.obj.userData.k && part.obj.userData.k.t === 'sl' && t.lScale) o.userData.k = { ...part.obj.userData.k, l: part.obj.userData.k.l * t.lScale };
    return o;
  });
}

// Gleichmäßig um einen Ankerpunkt skalierte Kopien
export function scaledClones(parts, anchor, s, opts) {
  return cloneParts(
    parts,
    (part) => ({
      position: part.pos.clone().sub(anchor).multiplyScalar(s).add(anchor),
      scale: part.scale.clone().multiplyScalar(s),
      lScale: s
    }),
    opts
  );
}

// Material einer Kopie neu einfärben
export function refinish(meshes, re, color, metalness, roughness) {
  for (const o of meshes) {
    if (re && !re.test(o.userData.partId)) continue;
    o.material.color.setHex(color);
    if (metalness !== undefined) o.material.metalness = metalness;
    if (roughness !== undefined) o.material.roughness = roughness;
  }
  return meshes;
}

// Ziel für Ansaugluft: Drosselklappe, Vergaser, Luftfilter oder Ansaugtrakt (in dieser Reihenfolge)
export function intakeTarget(model) {
  const pick = (re) => find(model, re);
  const fr = engineFrame(model);
  const out = (parts, kind) => {
    const b = boxOf(parts);
    const c = centerOf(b);
    return { parts, box: b, c, kind, away: horizontal(c.clone().sub(new THREE.Vector3(c.x, fr.crankY, fr.crankZ))) };
  };
  let p = pick(/^throttle_body(_\d+)?$/);
  if (p.length) return out(p.slice(0, 1), 'throttle');
  p = pick(/^(carb_air_scoop)$/);
  if (p.length) return out(p, 'scoop');
  p = pick(/^air_filter(_\d+)?$/);
  if (p.length) return out(p.slice(0, 1), 'filter');
  p = pick(/^(carb_body|carburetor_body)(_\d+)?$/);
  if (p.length) return out(p.slice(0, 1), 'carb');
  p = pick(/^(intake_manifold|intake_runner|intake_rubber|intake_pipe|induction_elbow)(_\d+)?$/);
  if (p.length) return out(p.slice(0, 1), 'manifold');
  return null;
}

// Turbinenauslässe: Ende des Auslassrohrs, sonst axial am Turbinengehäuse (Seite des Turbinenrads)
export function turbineOutlets(model) {
  const fr = engineFrame(model);
  const from = centerOf(fr.core);
  const out = [];
  const pipes = bySuffix(model.parts, 'turbine_outlet_pipe');
  if (pipes.length) {
    for (const [, parts] of pipes) {
      const e = pipeEnd(parts, from);
      if (e) {
        e.r = THREE.MathUtils.clamp(e.r || 0.025, 0.016, 0.045);
        out.push(e);
      }
    }
    return out;
  }
  for (const [suffix, parts] of bySuffix(model.parts, 'turbine_housing')) {
    const b = boxOf(parts);
    const c = centerOf(b);
    const shaft = find(model, new RegExp(`^turbo_shaft${suffix}$`));
    const wheel = find(model, new RegExp(`^turbine_wheel${suffix}$`));
    const center = find(model, new RegExp(`^turbo_center_housing${suffix}$`));
    const axis = shaft.length ? axisOf(boxOf(shaft), false) : X.clone();
    if (wheel.length && center.length) {
      const d = centerOf(boxOf(wheel)).sub(centerOf(boxOf(center)));
      if (axis.dot(d) < 0) axis.negate();
    }
    const s = sizeOf(b);
    const r = THREE.MathUtils.clamp(Math.min(s.x, s.y, s.z) * 0.32, 0.018, 0.04);
    out.push({ p: c.clone().addScaledVector(axis, halfAlong(b, axis)), dir: axis, r });
  }
  return out;
}

// Austrittspunkte der Abgasanlage (Ende Downpipe/Testrohr, sonst Turbinenauslass oder Krümmer)
export function exhaustOutlets(model) {
  const fr = engineFrame(model);
  const from = centerOf(fr.core);
  const groups = new Map();
  for (const part of model.parts) {
    const id = part.obj.userData.partId;
    let m = /^test_pipe(_\d+)?_abgas$/.exec(id);
    if (m) {
      groups.set(`t${m[1] || ''}`, [...(groups.get(`t${m[1] || ''}`) || []), part]);
      continue;
    }
    m = /^downpipe_cat_(\d+)_[a-z]+$/.exec(id);
    if (m) {
      groups.set(`c${m[1]}`, [...(groups.get(`c${m[1]}`) || []), part]);
      continue;
    }
    m = /^downpipe(_\d+)?$/.exec(id);
    if (m) groups.set(`d${m[1] || ''}`, [...(groups.get(`d${m[1] || ''}`) || []), part]);
  }
  let sets = [...groups.values()];
  if (!sets.length) {
    const retro = model.parts.filter((p) => /^turbo_feed/.test(p.obj.userData.partId || '') && Array.isArray(p.obj.userData.exhaustOutlets) && p.obj.userData.exhaustOutlets.length);
    if (retro.length) {
      return retro.flatMap((p) => p.obj.userData.exhaustOutlets.map((o) => ({
        p: new THREE.Vector3().fromArray(o.p),
        dir: new THREE.Vector3().fromArray(o.dir).normalize(),
        r: THREE.MathUtils.clamp(o.r || 0.025, 0.016, 0.05)
      }))).sort((a, b) => a.p.y - b.p.y);
    }
  }
  if (!sets.length) sets = bySuffix(model.parts, 'turbine_outlet_pipe').map(([, p]) => p);
  if (!sets.length) {
    const t = turbineOutlets(model);
    if (t.length) return t.sort((a, b) => a.p.y - b.p.y);
  }
  if (!sets.length) sets = bySuffix(model.parts, 'exhaust_tailpipe').map(([, p]) => p);
  if (!sets.length) {
    const ring = find(model, /^exhaust_collector_ring$/);
    if (ring.length) {
      const b = boxOf(ring);
      const c = centerOf(b);
      return [{
        p: new THREE.Vector3(b.max.x, c.y, b.min.z + 0.03 * fr.k),
        dir: new THREE.Vector3(0.35, 0, -1).normalize(),
        r: THREE.MathUtils.clamp(0.03 * fr.k, 0.018, 0.045)
      }];
    }
  }
  if (!sets.length) sets = bySuffix(model.parts, 'exhaust_manifold').map(([, p]) => p);
  const out = [];
  for (const parts of sets) {
    const e = pipeEnd(parts, from, { preferLowZ: true });
    if (!e) continue;
    e.r = THREE.MathUtils.clamp(e.r || 0.025, 0.016, 0.05);
    out.push(e);
  }
  return out.sort((a, b) => a.p.y - b.p.y);
}
