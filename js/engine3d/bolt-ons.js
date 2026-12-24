// Anbauteile für die Detailmodelle, die es nicht als eigenen Blender-Umbausatz gibt:
// Wastegate und Schubumluft, Lachgas, Ölkühler und Trockensumpf, Benzindruckregler, Kat-Ersatzrohr.
// Jedes Teil wird an den echten Bauteilen des Modells vermessen und in Wurzelkoordinaten gebaut
// (Meter, X entlang der Kurbelwelle, Z nach oben). Die Seiten (Ansaug-/Abgasseite) ergeben sich
// aus den Teilen selbst, nicht aus Annahmen.
import * as THREE from '../vendor/three/three.module.min.js';
import { mergeGeometries } from '../vendor/three/BufferGeometryUtils.js';

const UP = new THREE.Vector3(0, 0, 1);
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

// Werkstoffe; "from" übernimmt das gleichnamige Material des Detailmodells, damit Glanz und Licht passen
const PALETTE = {
  abgas: { from: 'abgas', color: 0x8b8d91, metalness: 0.85, roughness: 0.42 },
  titan: { color: 0x8a93b8, metalness: 0.95, roughness: 0.3 },
  alu: { from: 'alu_glatt', color: 0xd5dbe2, metalness: 0.92, roughness: 0.18 },
  aluguss: { from: 'alu_guss', color: 0xa9b0b8, metalness: 0.75, roughness: 0.5 },
  stahl: { from: 'stahl', color: 0x9aa3ad, metalness: 0.9, roughness: 0.32 },
  dunkel: { from: 'stahl_dunkel', color: 0x2b2f35, metalness: 0.7, roughness: 0.45 },
  messing: { from: 'messing', color: 0xc8a24a, metalness: 0.9, roughness: 0.3 },
  gummi: { color: 0x15171a, metalness: 0.05, roughness: 0.75 },
  geflecht: { color: 0x7d858f, metalness: 0.8, roughness: 0.55 },
  rot: { color: 0xc81e1e, metalness: 0.65, roughness: 0.3 },
  blau: { color: 0x1d4ed8, metalness: 0.65, roughness: 0.3 },
  weiss: { color: 0xf5f5f4, metalness: 0, roughness: 0.5 }
};
const HOT = ['abgas', 'titan'];

// ---------- Vermessung (Ruhelage der Teile, unabhängig von Kurbelwinkel und Explosionsansicht) ----------

function partMatrix(part) {
  return new THREE.Matrix4().compose(part.pos, part.quat, part.scale);
}

function boxOf(parts) {
  const box = new THREE.Box3();
  for (const part of parts) {
    const g = part.obj.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    box.union(g.boundingBox.clone().applyMatrix4(partMatrix(part)));
  }
  return box;
}

// Halbe Ausdehnung einer Box entlang einer (waagerechten) Richtung
function halfAlong(box, dir) {
  const s = box.getSize(new THREE.Vector3());
  return (Math.abs(s.x * dir.x) + Math.abs(s.y * dir.y) + Math.abs(s.z * dir.z)) / 2;
}

// Achse der kleinsten bzw. größten Ausdehnung
function axisOf(box, smallest) {
  const s = box.getSize(new THREE.Vector3()).toArray();
  let best = 0;
  for (let i = 1; i < 3; i++) if (smallest ? s[i] < s[best] : s[i] > s[best]) best = i;
  return AXES[best].clone();
}

// Oberflächenpunkte eines Teils mit Normalen
function surface(part) {
  const g = part.obj.geometry;
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const m = partMatrix(part);
  const nm = new THREE.Matrix3().getNormalMatrix(m);
  const out = [];
  const step = Math.max(1, Math.floor(pos.count / 1500));
  for (let i = 0; i < pos.count; i += step) {
    const p = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m);
    const n = nor ? new THREE.Vector3().fromBufferAttribute(nor, i).applyMatrix3(nm).normalize() : UP.clone();
    out.push({ p, n });
  }
  return out;
}

// Teile mit gleichem Namen und Nummer: turbine_housing, turbine_housing_1 ...
function bySuffix(parts, base) {
  const map = new Map();
  for (const part of parts) {
    const m = new RegExp(`^${base}(_\\d+)?$`).exec(part.obj.userData.partId);
    if (m) map.set(m[1] || '', [...(map.get(m[1] || '') || []), part]);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
}

const horizontal = (v) => {
  const h = new THREE.Vector3(v.x, v.y, 0);
  return h.lengthSq() < 1e-8 ? new THREE.Vector3(0, -1, 0) : h.normalize();
};

// ---------- Geometrie ----------

// Lokales Achsenkreuz: lokale +Y zeigt in yDir, lokale +X möglichst in xHint
function frame(origin, yDir, xHint) {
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

const lathe = (profile, seg = 32) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const cyl = (r1, r2, h, seg = 24) => new THREE.CylinderGeometry(r2, r1, h, seg).translate(0, h / 2, 0);
const hex = (r, h) => new THREE.CylinderGeometry(r, r, h, 6).translate(0, h / 2, 0);
const torus = (R, r) => new THREE.TorusGeometry(R, r, 10, 28).rotateX(Math.PI / 2);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const tube = (points, r, seg = 10) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, 'centripetal'), Math.max(24, points.length * 12), r, seg, false);

// Sammelt die Geometrie einer Baugruppe je Werkstoff und erzeugt daraus wenige Meshes
class Assembly {
  constructor(model, partId, label, workshopGroup, dims, explode, hot = false) {
    Object.assign(this, { model, partId, label, workshopGroup, dims, explode, hot });
    this.geos = new Map();
  }

  add(geo, mat, matrix) {
    if (matrix) geo.applyMatrix4(matrix);
    if (!this.geos.has(mat)) this.geos.set(mat, []);
    this.geos.get(mat).push(geo);
    return this;
  }

  meshes() {
    const out = [];
    for (const [key, list] of this.geos) {
      const merged = mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
      for (const g of list) g.dispose();
      if (!merged) continue;
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material(this.model, key));
      mesh.name = `${this.partId}_${key}`;
      mesh.userData = {
        partId: `${this.partId}_${key}`,
        label: this.label,
        workshopGroup: this.workshopGroup,
        group: this.hot && HOT.includes(key) ? 'Abgas' : this.dims,
        explode: this.explode.toArray()
      };
      out.push(mesh);
    }
    return out;
  }
}

function material(model, key) {
  const spec = PALETTE[key];
  const source = spec.from && model.parts.find((p) => p.obj.material && p.obj.material.name === spec.from);
  const mat = source
    ? source.obj.material.clone()
    : new THREE.MeshStandardMaterial({ color: spec.color, metalness: spec.metalness, roughness: spec.roughness });
  mat.name = key;
  mat.side = THREE.DoubleSide;
  mat.transparent = false;
  mat.opacity = 1;
  mat.depthWrite = true;
  if (mat.emissive) mat.emissive.setHex(0);
  return mat;
}

// AN-Verschraubung mit Sechskant, Achse lokal +Y
function anFitting(asm, at, dir, color, r = 0.008) {
  asm.add(hex(r, r * 1.6), color, frame(at, dir));
  asm.add(cyl(r * 0.62, r * 0.62, r * 1.4), 'alu', frame(at.clone().addScaledVector(dir, r * 1.5), dir));
}

// ---------- Wastegate, Schubumluft, BOV ----------

function wastegates(model, option) {
  const turbines = bySuffix(model.parts, 'turbine_housing');
  if (!turbines.length) return null;
  const block = boxOf(model.parts.filter((p) => /^engine_block$/.test(p.obj.userData.partId)));
  const center = block.isEmpty() ? boxOf(model.parts).getCenter(new THREE.Vector3()) : block.getCenter(new THREE.Vector3());
  // Hindernisse: alle Teile außer Lader und Rohren direkt am Lader
  const obstacles = model.parts
    .filter((p) => !/^(turbine_|turbo_|compressor_|vband|wastegate|turbine_outlet)/.test(p.obj.userData.partId))
    .map((p) => boxOf([p]))
    .filter((b) => !b.isEmpty());
  const overlap = (b) => {
    let sum = 0;
    for (const o of obstacles) {
      const i = b.clone().intersect(o);
      if (!i.isEmpty()) {
        const s = i.getSize(new THREE.Vector3());
        sum += s.x * s.y * s.z;
      }
    }
    return sum;
  };
  const dual = option === 'dual_external_wg';
  const perTurbo = dual && turbines.length === 1 ? 2 : 1;
  const capColor = dual ? 'blau' : 'rot';
  const label = dual ? 'Dual 50mm V-Band Wastegates (ALS)' : 'Externes 44mm Wastegate (Screamer)';
  const meshes = [];
  turbines.forEach(([, parts], i) => {
    const tb = boxOf(parts);
    const tc = tb.getCenter(new THREE.Vector3());
    const inward = horizontal(center.clone().sub(tc));
    const outward = inward.clone().negate();
    const along = new THREE.Vector3().crossVectors(UP, inward).normalize();
    const scale = dual ? 1.12 : 1; // 50 statt 44 mm
    for (let k = 0; k < perTurbo; k++) {
      const offset = perTurbo === 2 ? (k - 0.5) * 0.085 : 0;
      const ts = tb.getSize(new THREE.Vector3());
      // Mögliche Plätze am Turbineneinlass; gewählt wird der mit den wenigsten Überschneidungen
      const candidates = [
        tc.clone().addScaledVector(inward, halfAlong(tb, inward) + 0.032).addScaledVector(UP, ts.z * 0.22),
        tc.clone().addScaledVector(inward, halfAlong(tb, inward) * 0.4).addScaledVector(UP, ts.z / 2 + 0.006),
        tc.clone().addScaledVector(UP, ts.z / 2 + 0.006),
        tc.clone().addScaledVector(along, halfAlong(tb, along) + 0.04).addScaledVector(UP, ts.z * 0.2),
        tc.clone().addScaledVector(along, -halfAlong(tb, along) - 0.04).addScaledVector(UP, ts.z * 0.2)
      ].map((p) => p.addScaledVector(along, offset));
      const route = (base, reach) => {
        const out = base.clone().addScaledVector(outward, 0.027 * scale).addScaledVector(UP, 0.02 * scale);
        return [
          out,
          out.clone().addScaledVector(outward, reach * 0.45),
          out.clone().addScaledVector(outward, reach * 0.9).addScaledVector(UP, 0.05),
          out.clone().addScaledVector(outward, reach).addScaledVector(UP, 0.17)
        ];
      };
      const pipeBox = (pts) => {
        const b = new THREE.Box3();
        for (let i = 1; i < pts.length; i++) b.union(new THREE.Box3().setFromPoints([pts[i - 1], pts[i]]).expandByScalar(0.018));
        return b;
      };
      let best = null;
      for (const base of candidates) {
        const body = new THREE.Box3().setFromCenterAndSize(base.clone().addScaledVector(UP, 0.045), new THREE.Vector3(0.08, 0.08, 0.09));
        for (const reach of [0.085, 0.13, 0.18, 0.24]) {
          const pts = route(base, reach);
          const score = overlap(body) * 3 + overlap(pipeBox(pts)) + reach * 1e-5;
          if (!best || score < best.score) best = { score, base, pts };
        }
      }
      const base = best.base;
      const asm = new Assembly(
        model,
        `wastegate_${i * perTurbo + k + 1}`,
        label,
        'turbo',
        'Ladedruck',
        outward.clone().multiplyScalar(0.12).addScaledVector(UP, 0.14),
        true
      );
      const f = frame(base, UP, outward);
      // Abzweig zum Ventilgehäuse: Rohr von unten, aus Richtung Krümmer bzw. Turbine
      const feed = tc.clone().sub(base);
      feed.z = Math.min(feed.z, -0.02);
      feed.normalize();
      asm.add(tube([base.clone().addScaledVector(feed, 0.07), base.clone().addScaledVector(feed, 0.03).addScaledVector(UP, -0.012), base.clone()], 0.017 * scale), 'abgas');
      // Ventilgehäuse aus Edelstahlguss mit V-Band-Flanschen
      asm.add(lathe([[0, 0], [0.021, 0], [0.023, 0.004], [0.029, 0.01], [0.029, 0.03], [0.034, 0.034], [0.034, 0.042], [0, 0.042]].map(([r, y]) => [r * scale, y * scale])), 'abgas', f);
      asm.add(torus(0.024 * scale, 0.0035), 'stahl', frame(base.clone().addScaledVector(UP, 0.003), UP));
      // Membrandose aus Alu, eloxierter Deckel, Druckanschlüsse
      asm.add(lathe([[0, 0], [0.039, 0], [0.041, 0.005], [0.041, 0.026], [0.037, 0.031], [0, 0.031]].map(([r, y]) => [r * scale, y * scale])), 'alu', frame(base.clone().addScaledVector(UP, 0.042 * scale), UP, outward));
      asm.add(cyl(0.031 * scale, 0.028 * scale, 0.011), capColor, frame(base.clone().addScaledVector(UP, 0.073 * scale), UP));
      for (const s of [-1, 1]) {
        asm.add(cyl(0.0032, 0.0032, 0.014), 'messing', frame(base.clone().addScaledVector(UP, 0.058 * scale).addScaledVector(along, s * 0.038 * scale), along.clone().multiplyScalar(s)));
      }
      // Screamer-Pipe: seitlicher Auslass, Bogen nach außen und oben, Titan
      const pipe = best.pts;
      asm.add(tube(pipe, 0.019 * scale), 'titan');
      asm.add(torus(0.0205 * scale, 0.003), 'titan', frame(pipe[3], UP));
      meshes.push(...asm.meshes());
    }
  });
  return { meshes };
}

function blowOff(model, option) {
  const pipes = bySuffix(model.parts, 'charge_pipe_cold').flatMap(([, p]) => p);
  if (!pipes.length) return null;
  const throttles = model.parts.filter((p) => /^throttle_body(_\d+)?$/.test(p.obj.userData.partId));
  const target = boxOf(throttles.length ? throttles : pipes).getCenter(new THREE.Vector3());
  // Ventil kurz vor der Drosselklappe, oben auf dem Rohr
  const points = pipes.flatMap(surface);
  let best = null;
  for (const s of points) {
    const d = s.p.distanceTo(target);
    if (d < 0.07 || d > 0.17) continue;
    const score = s.n.z * 2 - Math.abs(d - 0.11) * 4;
    if (!best || score > best.score) best = { ...s, score };
  }
  if (!best) {
    points.sort((a, b) => a.p.distanceTo(target) - b.p.distanceTo(target));
    best = points.slice(0, Math.max(1, points.length / 4)).sort((a, b) => b.n.z - a.n.z)[0];
  }
  const n = best.n.clone().addScaledVector(UP, 0.8).normalize();
  const at = best.p.clone().addScaledVector(n, -0.003);
  const side = new THREE.Vector3().crossVectors(n, AXES[0]);
  if (side.lengthSq() < 1e-4) side.crossVectors(n, AXES[1]);
  side.normalize();
  const labels = {
    open_bov: 'Offenes HKS / Tial Blow-Off Ventil',
    turbo_flutter: 'BOV-Delete (Blindstopfen, Compressor Flutter)',
    forged_diverter: 'Billet Kolben-Schubumluftventil'
  };
  const asm = new Assembly(model, 'bov', labels[option], 'turbo', 'Ladeluft', n.clone().multiplyScalar(0.11));
  // Aufgeschweißter Stutzen
  asm.add(cyl(0.017, 0.017, 0.012), 'alu', frame(at, n));
  const top = at.clone().addScaledVector(n, 0.012);
  if (option === 'turbo_flutter') {
    asm.add(cyl(0.0165, 0.0155, 0.01), 'alu', frame(top, n));
    asm.add(hex(0.0075, 0.005), 'stahl', frame(top.clone().addScaledVector(n, 0.01), n));
  } else if (option === 'open_bov') {
    asm.add(lathe([[0, 0], [0.019, 0], [0.023, 0.006], [0.023, 0.036], [0.02, 0.04], [0, 0.04]]), 'blau', frame(top, n, side));
    asm.add(cyl(0.017, 0.015, 0.012), 'dunkel', frame(top.clone().addScaledVector(n, 0.04), n));
    // offener Trompetenauslass zur Seite
    asm.add(lathe([[0.009, 0], [0.0105, 0.016], [0.0155, 0.028], [0.0145, 0.03], [0.0088, 0.016], [0.0075, 0]]), 'alu', frame(top.clone().addScaledVector(n, 0.016).addScaledVector(side, 0.018), side));
  } else {
    asm.add(lathe([[0, 0], [0.018, 0], [0.019, 0.004], [0.019, 0.034], [0, 0.034]]), 'alu', frame(top, n, side));
    asm.add(cyl(0.0195, 0.018, 0.01), 'dunkel', frame(top.clone().addScaledVector(n, 0.034), n));
    const barb = top.clone().addScaledVector(n, 0.014).addScaledVector(side, 0.018);
    asm.add(cyl(0.006, 0.006, 0.022), 'messing', frame(barb, side));
    const hoseStart = barb.clone().addScaledVector(side, 0.02);
    asm.add(tube([hoseStart, hoseStart.clone().addScaledVector(side, 0.03).addScaledVector(n, -0.02), hoseStart.clone().addScaledVector(side, 0.05).addScaledVector(n, -0.06)], 0.009), 'gummi');
  }
  return { meshes: asm.meshes() };
}

// ---------- Lachgas ----------

function solenoid(asm, at, color) {
  asm.add(cyl(0.015, 0.015, 0.048), color, frame(at, UP));
  asm.add(cyl(0.0165, 0.0165, 0.014), 'dunkel', frame(at.clone().addScaledVector(UP, 0.048), UP));
  asm.add(cyl(0.012, 0.012, 0.006), 'alu', frame(at.clone().addScaledVector(UP, -0.006), UP));
}

function nitrous(model, option) {
  const find = (re) => model.parts.filter((p) => re.test(p.obj.userData.partId));
  const throttles = find(/^throttle_body(_\d+)?$/);
  const injectors = bySuffix(model.parts, 'fuel_injector').length ? find(/^fuel_injector(_\d+)?$/) : [];
  const runners = find(/^intake_runner(_\d+)?$/);
  const manifold = find(/^intake_manifold(_\d+)?$/).concat(runners);
  const single = throttles.length === 1;
  const direct = option === 'nos_175' || option === 'nos_250' || (!single && throttles.length > 1);
  const plate = single && (option === 'nos_100' || option === 'nos_250');
  const dry = single && option === 'nos_50';
  if (direct && (!injectors.length || !manifold.length)) return null;
  if (!direct && !single) return null;

  const all = boxOf(model.parts);
  const center = all.getCenter(new THREE.Vector3());
  const labels = {
    nos_50: 'Dry-Shot Lachgas (+50 PS)',
    nos_100: 'NX Wet-Shot Lachgasplatte (+100 PS)',
    nos_175: 'Direct-Port Wet-Shot (+175 PS)',
    nos_250: 'Dual-Stage Pro Fogger (+250 PS)'
  };
  const asm = new Assembly(model, 'nitrous', labels[option], 'ignition', 'Lachgas', new THREE.Vector3(0, 0, 0.14));
  const lines = new Assembly(model, 'nitrous_lines', labels[option], 'ignition', 'Lachgas', new THREE.Vector3(0, 0, 0.14));

  let tb = null;
  let a = null;
  let s = null;
  if (single) {
    tb = boxOf(throttles);
    const tc = tb.getCenter(new THREE.Vector3());
    a = axisOf(tb, true);
    const towards = (manifold.length ? boxOf(manifold).getCenter(new THREE.Vector3()) : center).sub(tc);
    if (a.dot(towards) < 0) a.negate();
    s = new THREE.Vector3().crossVectors(UP, a).normalize();
    if (s.dot(tc.clone().sub(center)) < 0) s.negate();
  }

  // Magnetventile auf einem Halter neben der Drosselklappe (N2O blau, Kraftstoff rot)
  const valves = [];
  const mountValves = (origin, dirA, count, armTo) => {
    const hint = new THREE.Vector3().crossVectors(UP, dirA).normalize();
    const bracketLen = 0.045 * (count - 1) + 0.04;
    const mid = origin.clone().addScaledVector(dirA, (0.045 * (count - 1)) / 2);
    const plate = mid.clone().addScaledVector(UP, -0.008);
    asm.add(box(0.036, bracketLen, 0.004), 'alu', frame(plate, dirA, hint));
    if (armTo) {
      // Haltearm vom Blech bis an die Drosselklappe
      const arm = armTo.clone().sub(plate);
      const len = arm.length();
      asm.add(box(0.016, len, 0.004), 'alu', frame(plate.clone().addScaledVector(arm, 0.5), arm, UP));
    }
    for (let i = 0; i < count; i++) {
      const at = origin.clone().addScaledVector(dirA, 0.045 * i);
      solenoid(asm, at, i % 2 === 0 ? 'blau' : 'rot');
      valves.push(at.clone().addScaledVector(UP, 0.024));
    }
  };

  if (single) {
    const tc = tb.getCenter(new THREE.Vector3());
    const origin = tc.clone().addScaledVector(s, halfAlong(tb, s) + 0.055).addScaledVector(a, -0.035).addScaledVector(UP, -tb.getSize(new THREE.Vector3()).z * 0.25);
    const count = dry ? 1 : option === 'nos_250' ? 4 : 2;
    const anchor = tc.clone().addScaledVector(s, halfAlong(tb, s) - 0.004).addScaledVector(UP, -tb.getSize(new THREE.Vector3()).z * 0.25 - 0.008).addScaledVector(a, (0.045 * (count - 1)) / 2 - 0.035);
    mountValves(origin, a, count, anchor);
  }

  if (dry) {
    // Düse im Ansaugrohr vor der Drosselklappe
    const tc = tb.getCenter(new THREE.Vector3());
    const nozzle = tc.clone().addScaledVector(a, -(halfAlong(tb, a) + 0.03)).addScaledVector(UP, tb.getSize(new THREE.Vector3()).z * 0.42);
    asm.add(cyl(0.005, 0.005, 0.02), 'messing', frame(nozzle, UP));
    anFitting(asm, nozzle.clone().addScaledVector(UP, 0.02), UP, 'blau', 0.0065);
    const from = valves[0].clone().addScaledVector(s, -0.016);
    lines.add(tube([from, from.clone().addScaledVector(s, -0.02).addScaledVector(UP, 0.03), nozzle.clone().addScaledVector(UP, 0.06), nozzle.clone().addScaledVector(UP, 0.03)], 0.0045), 'geflecht');
  }

  if (plate) {
    // Platte zwischen Drosselklappe und Sammler, Rand sichtbar
    const tc = tb.getCenter(new THREE.Vector3());
    const size = tb.getSize(new THREE.Vector3());
    const pc = tc.clone().addScaledVector(a, halfAlong(tb, a));
    const wide = halfAlong(tb, s) * 2 * 1.16;
    // lokale X = oben, lokale Z = Querrichtung
    asm.add(box(size.z * 1.16, 0.012, wide), 'alu', frame(pc, a, UP));
    const edge = pc.clone().addScaledVector(s, wide / 2);
    anFitting(asm, edge.clone().addScaledVector(UP, 0.012), s, 'blau', 0.006);
    anFitting(asm, edge.clone().addScaledVector(UP, -0.012), s, 'rot', 0.006);
    valves.slice(0, 2).forEach((v, i) => {
      const to = edge.clone().addScaledVector(UP, i === 0 ? 0.012 : -0.012).addScaledVector(s, 0.02);
      lines.add(tube([v.clone().addScaledVector(s, -0.016), v.clone().addScaledVector(s, -0.03).addScaledVector(a, 0.02), to.clone().addScaledVector(s, 0.02), to], 0.0045), 'geflecht');
    });
  }

  if (direct) {
    // Verteilerblock oben auf dem Sammler, je Zylinder eine Düse im Saugrohr
    const mb = boxOf(manifold);
    const mc = mb.getCenter(new THREE.Vector3());
    const hub = new THREE.Vector3(mc.x, mc.y, mb.max.z + 0.022);
    asm.add(box(0.05, 0.022, 0.036), 'alu', frame(hub, UP));
    if (!single) {
      // vor der Saugrohrreihe, frei von Drosselklappen und Trichtern
      const origin = new THREE.Vector3(mb.min.x - 0.06, mc.y - 0.0225, mb.max.z - 0.01);
      mountValves(origin, AXES[1], 2, new THREE.Vector3(mb.min.x + 0.004, mc.y, mb.max.z - 0.018));
    }
    const groups = bySuffix(model.parts, 'fuel_injector');
    const skin = manifold.flatMap(surface).filter((s) => s.n.z > 0.55);
    for (const [suffix, parts] of groups) {
      const ic = boxOf(parts).getCenter(new THREE.Vector3());
      // Echte Direct-Port-Kits bohren die Düse oben in jedes Saugrohr, kurz vor der Einspritzdüse
      const own = runners.filter((p) => p.obj.userData.partId === `intake_runner${suffix}`);
      const candidates = (own.length ? own.flatMap(surface).filter((s) => s.n.z > 0.55) : skin).filter((s) => {
        const d = s.p.distanceTo(ic);
        return d > 0.035 && d < 0.11 && s.p.z > ic.z;
      });
      candidates.sort((a, b) => a.p.distanceTo(ic) - b.p.distanceTo(ic));
      const hit = candidates[0];
      if (!hit) continue;
      const nozzle = hit.p.clone();
      const n = hit.n.clone();
      asm.add(cyl(0.0045, 0.0045, 0.012), 'messing', frame(nozzle.clone().addScaledVector(n, -0.002), n));
      anFitting(asm, nozzle.clone().addScaledVector(n, 0.01), n, 'blau', 0.0055);
      const top = nozzle.clone().addScaledVector(n, 0.024);
      const mid = hub.clone().lerp(top, 0.5).addScaledVector(UP, 0.05);
      lines.add(tube([hub.clone().addScaledVector(UP, 0.011), mid, top], 0.0032, 8), 'geflecht');
    }
    valves.forEach((v) => {
      lines.add(tube([v.clone().addScaledVector(UP, 0.03), v.clone().lerp(hub, 0.5).addScaledVector(UP, 0.07), hub.clone().addScaledVector(UP, 0.011)], 0.0045), 'geflecht');
    });
  }
  return { meshes: [...asm.meshes(), ...lines.meshes()] };
}

// ---------- Ölkühler und Trockensumpf ----------

function oilCooler(model) {
  const find = (re) => model.parts.filter((p) => re.test(p.obj.userData.partId));
  const filter = find(/^oil_filter(_\d+)?$/);
  const pulley = find(/^crank_pulley$/);
  if (!filter.length || !pulley.length) return null;
  const pan = find(/^oil_pan$/);
  const cooler = find(/^intercooler_/);
  const block = find(/^engine_block$/);
  const center = boxOf(block.length ? block : model.parts).getCenter(new THREE.Vector3());

  const fb = boxOf(filter.slice(0, 1));
  const fc = fb.getCenter(new THREE.Vector3());
  const axis = axisOf(fb, false);
  if (axis.dot(center.clone().sub(fc)) < 0) axis.negate();
  const fs = fb.getSize(new THREE.Vector3());
  const len = Math.abs(fs.dot(axis));
  const radius = (fs.x + fs.y + fs.z - len) / 4;

  const asm = new Assembly(model, 'oil_cooler', 'Thermostat-Ölkühler mit AN-Leitungen', 'coolingOil', 'Schmierung', new THREE.Vector3(-0.14, 0, -0.06));
  const lines = new Assembly(model, 'oil_cooler_lines', 'Thermostat-Ölkühler mit AN-Leitungen', 'coolingOil', 'Schmierung', new THREE.Vector3(-0.07, 0, -0.03));

  // Sandwichplatte zwischen Filter und Block
  const plateC = fc.clone().addScaledVector(axis, len / 2 - 0.006);
  asm.add(cyl(radius * 1.14, radius * 1.14, 0.014, 32), 'alu', frame(plateC.clone().addScaledVector(axis, -0.007), axis));
  let out = AXES[0].clone().negate();
  out.addScaledVector(axis, -out.dot(axis));
  if (out.lengthSq() < 0.05) {
    out = UP.clone().negate();
    out.addScaledVector(axis, -out.dot(axis));
  }
  out.normalize();
  const perp = new THREE.Vector3().crossVectors(axis, out).normalize();
  const fittings = [-1, 1].map((k) => plateC.clone().addScaledVector(out, radius * 1.14).addScaledVector(perp, k * radius * 0.45));
  fittings.forEach((p, i) => anFitting(asm, p, out, i ? 'blau' : 'rot', 0.0085));

  // Kühler vorne unten vor der Riemenscheibe, unter einem vorhandenen Ladeluftkühler
  const pb = boxOf(pulley);
  const low = pan.length ? boxOf(pan).min.z : pb.min.z;
  const size = new THREE.Vector3(0.032, 0.2, 0.09);
  const core = new THREE.Vector3(pb.min.x - 0.07, THREE.MathUtils.clamp(fc.y * 0.55, -0.08, 0.08), low + 0.05);
  if (cooler.length) {
    const ib = boxOf(cooler);
    const mine = new THREE.Box3().setFromCenterAndSize(core, size.clone().add(new THREE.Vector3(0.01, 0.06, 0.01)));
    if (mine.intersectsBox(ib)) core.z = Math.min(core.z, ib.min.z - size.z / 2 - 0.012);
  }
  asm.add(box(size.x * 0.7, size.z, size.y), 'dunkel', frame(core, UP, AXES[0]));
  for (let i = 0; i < 10; i++) {
    const z = core.z - size.z / 2 + 0.006 + (i * (size.z - 0.012)) / 9;
    asm.add(box(size.x, 0.0035, size.y - 0.004), 'aluguss', frame(new THREE.Vector3(core.x, core.y, z), UP, AXES[0]));
  }
  const ports = [];
  for (const k of [-1, 1]) {
    const tank = new THREE.Vector3(core.x, core.y + k * (size.y / 2 + 0.008), core.z);
    asm.add(box(size.x + 0.006, size.z + 0.008, 0.016), 'alu', frame(tank, UP, AXES[0]));
    const port = tank.clone().add(new THREE.Vector3(size.x / 2 + 0.003, 0, k * 0.0));
    anFitting(asm, port, AXES[0], k < 0 ? 'rot' : 'blau', 0.0085);
    ports.push(port.clone().add(new THREE.Vector3(0.026, 0, 0)));
  }
  // Zwei Haltelaschen vom Kühler zur Stirnseite der Ölwanne
  if (pan.length) {
    const panFront = boxOf(pan).min.x;
    const back = core.x + size.x / 2;
    const len = Math.max(0.01, panFront - back);
    for (const k of [-1, 1]) {
      const strap = new THREE.Vector3(back + len / 2, core.y + k * size.y * 0.3, core.z - size.z / 2 + 0.012);
      asm.add(box(len, 0.012, 0.004), 'dunkel', frame(strap, UP, AXES[0]));
    }
  }

  fittings.forEach((f, i) => {
    const start = f.clone().addScaledVector(out, 0.026);
    const end = ports[fc.y > core.y ? 1 - i : i];
    const a = start.clone().addScaledVector(out, 0.05);
    const b = new THREE.Vector3((a.x + end.x) / 2, (a.y + end.y) / 2, Math.min(a.z, end.z) - 0.02);
    lines.add(tube([start, a, b, end.clone().add(new THREE.Vector3(0.04, 0, 0)), end], 0.0078), 'geflecht');
  });
  return { meshes: [...asm.meshes(), ...lines.meshes()] };
}

function drySump(model) {
  const find = (re) => model.parts.filter((p) => re.test(p.obj.userData.partId));
  const pan = find(/^oil_pan$/);
  const pulley = find(/^crank_pulley$/);
  if (!pan.length || !pulley.length) return null;
  const filter = find(/^oil_filter(_\d+)?$/);
  const pb = boxOf(pan);
  const pc = pb.getCenter(new THREE.Vector3());
  const fy = filter.length ? boxOf(filter).getCenter(new THREE.Vector3()).y - pc.y : 1;
  const side = fy >= 0 ? -1 : 1;
  const y = pc.y + side * (pb.getSize(new THREE.Vector3()).y / 2 + 0.034);
  const z = pc.z + 0.004;
  const front = boxOf(pulley).getCenter(new THREE.Vector3()).x;
  const asm = new Assembly(model, 'drysump_pump', '4-Stufen Trockensumpf-Pumpe', 'coolingOil', 'Schmierung', new THREE.Vector3(0, side * 0.12, -0.04));
  const lines = new Assembly(model, 'drysump_lines', '4-Stufen Trockensumpf-Pumpe', 'coolingOil', 'Schmierung', new THREE.Vector3(0, side * 0.06, -0.02));
  const start = new THREE.Vector3(front + 0.03, y, z);
  const length = Math.min(0.2, pb.getSize(new THREE.Vector3()).x * 0.5);
  asm.add(cyl(0.026, 0.026, length, 28), 'alu', frame(start, AXES[0]));
  for (let i = 0; i < 4; i++) {
    asm.add(cyl(0.029, 0.029, 0.01, 28), 'rot', frame(start.clone().add(new THREE.Vector3(0.03 + i * (length - 0.05) / 3, 0, 0)), AXES[0]));
  }
  asm.add(cyl(0.034, 0.034, 0.014, 32), 'dunkel', frame(new THREE.Vector3(front, y, z), AXES[0]));
  asm.add(cyl(0.008, 0.008, 0.03), 'stahl', frame(new THREE.Vector3(front, y, z), AXES[0]));
  const wall = pc.y + side * (pb.getSize(new THREE.Vector3()).y / 2);
  // Halteböcke zwischen Wannenwand und Pumpe
  for (const t of [0.25, 0.75]) {
    const gap = Math.abs(y - wall);
    const at = new THREE.Vector3(start.x + length * t, (y + wall) / 2, z);
    asm.add(box(0.022, gap, 0.03), 'aluguss', frame(at, AXES[1], AXES[0]));
  }
  for (let i = 1; i < 4; i++) {
    const x = start.x + 0.03 + (i * (length - 0.05)) / 3;
    const from = new THREE.Vector3(x, wall, pb.min.z + 0.02);
    const to = new THREE.Vector3(x, y, z - 0.026);
    lines.add(tube([from, from.clone().add(new THREE.Vector3(0, side * 0.012, -0.012)), to.clone().add(new THREE.Vector3(0, 0, -0.016)), to], 0.0072), 'geflecht');
  }
  return { meshes: [...asm.meshes(), ...lines.meshes()] };
}

// ---------- Benzindruckregler ----------

function pressureRegulator(model, option) {
  const rails = bySuffix(model.parts, 'fuel_rail');
  if (!rails.length) return null;
  const throttles = model.parts.filter((p) => /^throttle_body(_\d+)?$/.test(p.obj.userData.partId));
  const rb = boxOf(rails[0][1]);
  const rc = rb.getCenter(new THREE.Vector3());
  const axis = axisOf(rb, false);
  const half = Math.abs(rb.getSize(new THREE.Vector3()).dot(axis)) / 2;
  let sign = 1;
  if (throttles.length) {
    const tc = boxOf(throttles).getCenter(new THREE.Vector3());
    const plus = rc.clone().addScaledVector(axis, half).distanceTo(tc);
    const minus = rc.clone().addScaledVector(axis, -half).distanceTo(tc);
    sign = plus >= minus ? 1 : -1;
  }
  const dir = axis.clone().multiplyScalar(sign);
  const end = rc.clone().addScaledVector(dir, half);
  const color = { reg_40: 'alu', reg_rising: 'blau', reg_race_50: 'rot' }[option];
  const labels = { reg_40: 'Benzindruckregler 4,0 bar', reg_rising: 'Einstellbarer Benzindruckregler (1:1)', reg_race_50: 'Motorsport Billet-Benzindruckregler 5,0 bar' };
  const asm = new Assembly(model, 'fuel_pressure_regulator', labels[option], 'fuel', 'Kraftstoff', dir.clone().multiplyScalar(0.06).addScaledVector(UP, 0.1));
  const body = end.clone().addScaledVector(dir, 0.03).addScaledVector(UP, -0.012);
  asm.add(cyl(0.0055, 0.0055, 0.032), 'alu', frame(end.clone().addScaledVector(dir, -0.004), dir));
  asm.add(lathe([[0, 0], [0.015, 0], [0.017, 0.004], [0.017, 0.036], [0.014, 0.04], [0, 0.04]]), color, frame(body, UP, dir));
  asm.add(hex(0.008, 0.008), 'stahl', frame(body.clone().addScaledVector(UP, 0.04), UP));
  // Manometer seitlich mit Blickrichtung nach oben
  const gauge = body.clone().addScaledVector(dir, 0.026).addScaledVector(UP, 0.02);
  asm.add(cyl(0.0035, 0.0035, 0.02), 'messing', frame(body.clone().addScaledVector(UP, 0.02), dir));
  asm.add(cyl(0.017, 0.017, 0.011, 32), 'alu', frame(gauge, UP));
  asm.add(cyl(0.0145, 0.0145, 0.0015, 32), 'weiss', frame(gauge.clone().addScaledVector(UP, 0.011), UP));
  if (option !== 'reg_40') {
    const side = new THREE.Vector3().crossVectors(UP, dir).normalize();
    asm.add(cyl(0.003, 0.003, 0.016), 'messing', frame(body.clone().addScaledVector(UP, 0.03).addScaledVector(side, 0.016), side));
  }
  return { meshes: asm.meshes() };
}

// ---------- Kat-Ersatzrohr ----------

// Im Modell bildet das Downpipe-Teil das Katgehäuse, "catalyst" ist nur der Keramikblock darin.
// Beides weicht einem geraden Edelstahlrohr mit Flanschen auf derselben Achse.
function catless(model) {
  const downpipes = bySuffix(model.parts, 'downpipe');
  if (!downpipes.length) return null;
  const meshes = [];
  downpipes.forEach(([suffix, parts], i) => {
    const part = parts[0];
    const b = boxOf([part]);
    const axis = axisOf(b, false);
    const pts = surface(part).map((s) => s.p);
    const along = pts.map((p) => p.dot(axis));
    const lo = Math.min(...along);
    const hi = Math.max(...along);
    const len = hi - lo;
    // Rohrquerschnitt aus den Enden (dort sitzt nur Rohr, kein Katgehäuse)
    const end = (from, to) => {
      const ring = pts.filter((p, k) => along[k] >= from && along[k] <= to);
      const c = ring.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, ring.length));
      const r = ring.reduce((acc, p) => {
        const d = p.clone().sub(c);
        return acc + Math.sqrt(Math.max(0, d.lengthSq() - d.dot(axis) ** 2));
      }, 0) / Math.max(1, ring.length);
      return { c, r };
    };
    const a = end(lo, lo + len * 0.08);
    const z = end(hi - len * 0.08, hi);
    const r = Math.max(0.012, Math.min(a.r, z.r));
    const asm = new Assembly(model, `test_pipe${suffix || `_${i + 1}`}`, 'Catless Downpipe / Kat-Ersatzrohr', 'exhaust', 'Abgas', axis.clone().multiplyScalar(0.06), true);
    asm.add(tube([a.c, a.c.clone().lerp(z.c, 0.5), z.c], r, 20), 'abgas');
    for (const e of [a.c.clone().lerp(z.c, 0.03), z.c.clone().lerp(a.c, 0.03)]) {
      asm.add(cyl(r * 1.55, r * 1.55, 0.006, 24), 'abgas', frame(e.clone().addScaledVector(axis, -0.003), axis));
    }
    meshes.push(...asm.meshes());
  });
  return { meshes, hide: /^(catalyst|downpipe)(_\d+)?$/ };
}

const BUILDERS = {
  wastegate: (model, option) => (['open_bov', 'turbo_flutter', 'forged_diverter'].includes(option) ? blowOff(model, option) : wastegates(model, option)),
  nitrous,
  oilSystem: (model, option) => (option === 'oil_drysump' ? drySump(model) : oilCooler(model)),
  fuelRegulator: pressureRegulator,
  downpipe: catless
};

// Baut ein Anbauteil; null, wenn dem Modell die nötigen Befestigungspunkte fehlen
export function buildBoltOn(slot, option, model) {
  const build = BUILDERS[slot];
  if (!build) return null;
  try {
    return build(model, option);
  } catch (err) {
    console.warn(`[3D] Anbauteil ${slot}=${option} nicht darstellbar:`, err);
    return null;
  }
}
