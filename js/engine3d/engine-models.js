// Detailmodelle: ein GLB je Preset, jedes Motorteil ist ein eigener Knoten.
// Die Teile bewegen sich nicht über fertige Clips, sondern werden hier aus dem
// Kurbelwinkel der Simulation berechnet (Kinematikdaten stehen in den GLB-extras).
import * as THREE from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/three/meshopt_decoder.module.js';

// Preset-ID -> Anzahl Einzelteile
export const ENGINE_MODELS = {
  'i4-sport': 204,
  'i6-classic': 295,
  'v8-crossplane': 287,
  'v8-flatplane': 364,
  'v10-supercar': 437,
  'v12-exotic': 510,
  'v6-tt': 323,
  'boxer-4': 231,
  'wankel-13b': 90,
  'single-450': 89,
  'radial-5': 183,
  'i4-diesel': 216,
  '2t-250-single': 60,
  '2t-500-twin': 101,
  '2t-750-triple': 142,
  'v6-tdi': 299,
  'v8-diesel-hd': 370,
  'r6-truck-diesel': 290,
  'i5-turbo': 257,
  'boxer-6': 291,
  '2t-50-moped': 53,
  '2t-125-kart': 53,
  'i3-10-turbo': 181,
  'i4-16-vtec': 204,
  'i4-20-wrc': 219,
  'v6-32-busso': 291,
  'v8-40-biturbo': 396,
  'v10-84-viper': 344,
  'w12-60-tt': 554,
  'w16-80-quad': 718,
  'wankel-26b': 144,
  'radial-7': 243,
  'i4-1000-superbike': 214,
  'v2-90-ltwin': 138,
  'i6-32-na-itb': 298,
  'boxer-6-turbo': 323,
  'v8-62-supercharged': 370,
  'v10-30-f1': 471,
  'v12-35-f1': 552,
  'wankel-20b-3rotor': 132,
  '2t-500-v4-gp': 183,
  'r6-30-triturbo-diesel': 314,
  'tdi-19-pd': 216,
  'radial-9': 303,
  'airsal-88-minarelli': 53,
  'toyota-2jz-gte': 312,
  'bmw-s65b40': 390,
  'honda-k20a2': 204,
  'subaru-ej257': 231,
  'vw-19-tdi-alh': 216,
  'vw-20-tdi-ea288': 216,
  'nissan-rb26dett': 312,
  'mitsubishi-4g63t': 219,
  'bmw-s54b32': 298,
  'bmw-b58b30': 295,
  'audi-25-tfsi-daza': 257,
  'vw-vr6-28-aaa': 286,
  'vw-20-tfsi-ea888': 219,
  'honda-f20c': 204,
  'mercedes-m156-62': 364,
  'porsche-991-gt3-40': 291,
  'cummins-59-6bt': 290,
  'ferrari-f140-63-v12': 510
};

const MODEL_BASE = './assets/models/engines/';
const RAD = Math.PI / 180;
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const q = new THREE.Quaternion();
const v = new THREE.Vector3();

let loader = null;
export function loadEngineModel(id) {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader.loadAsync(`${MODEL_BASE}${encodeURIComponent(id)}.glb`);
}

// Passt das Modell noch zum Motor, oder wurde er im Baukasten/in der Werkstatt umgebaut?
export function modelMatches(id, physics) {
  if (!Object.prototype.hasOwnProperty.call(ENGINE_MODELS, id)) return false;
  const stock = ((window.EngineSim && window.EngineSim.PRESETS) || []).find((x) => x.id === id);
  const p = physics.preset;
  if (!stock) return true;
  return ['type', 'cylinders', 'boreMm', 'strokeMm', 'rodLengthMm', 'bankAngleDeg'].every((k) => stock[k] === p[k]);
}

// Höhe des Kolbenbolzens entlang der Zylinderachse (mm) und Pleuelwinkel (rad)
function sliderCrank(c, deg) {
  const th = deg * RAD + (c.rk ? 0 : c.T);
  if (c.rk) {
    // Sternmotor: Nebenpleuel am Hauptpleuel angelenkt
    const ph = Math.asin((c.r * Math.sin(th)) / c.Lm);
    const ky = c.r * Math.sin(th) + c.rk * Math.sin(c.b - ph);
    const kz = c.r * Math.cos(th) + c.rk * Math.cos(c.b - ph);
    const y = ky * Math.cos(c.b) - kz * Math.sin(c.b);
    const z = ky * Math.sin(c.b) + kz * Math.cos(c.b);
    const h = z + Math.sqrt(c.L * c.L - y * y);
    return [h, Math.atan2(y, h - z)];
  }
  const x = c.r * Math.sin(th) - c.y0;
  const z = c.r * Math.cos(th);
  const h = z + Math.sqrt(c.L * c.L - x * x);
  return [h, Math.atan2(x, h - z)];
}

// Ventilhub 0..1; k.p = Kurbelwinkel der Nockenspitze nach Zünd-OT, k.d = Öffnungsdauer (Nockenwinkel)
function valveLift(deg, k, fire) {
  const a = ((((deg - fire - k.p + 360) % 720) + 720) % 720 - 360) / 2;
  return Math.abs(a) < k.d / 2 ? Math.cos((Math.PI * a) / k.d) ** 2 : 0;
}

export class EngineModel {
  constructor(gltf) {
    this.object = gltf.scene;
    this.info = {};
    this.parts = [];
    this.housingMats = [];
    this.hotMats = [];
    this.flames = [];
    this.spin = 0;

    const housing = new Map();
    const hot = new Map();
    const own = (map, list, mat) => {
      if (!map.has(mat)) {
        map.set(mat, mat.clone());
        list.push(map.get(mat));
      }
      return map.get(mat);
    };
    let root = null;
    this.object.traverse((o) => {
      const d = o.userData || {};
      if (d.meta) {
        this.info = d;
        root = o;
      }
      if (!o.isMesh || !d.partId) return;
      d.dims = d.group || '';
      if (d.housing) o.material = own(housing, this.housingMats, o.material);
      else if (d.group === 'Abgas' && o.material.name !== 'keramik') o.material = own(hot, this.hotMats, o.material);
      this.parts.push({
        obj: o,
        k: d.k || null,
        pos: o.position.clone(),
        quat: o.quaternion.clone(),
        scale: o.scale.clone(),
        explode: new THREE.Vector3().fromArray(d.explode || [0, 0, 0])
      });
    });
    this.cyl = (this.info.meta && this.info.meta.cyl) || [];
    this.ref = this.cyl.map((c) => (c.r ? sliderCrank(c, 0) : null));
    if (root) this._addFlames(root);
  }

  // Leuchtscheibe im Brennraum über jedem Kolben
  _addFlames(root) {
    for (const part of this.parts) {
      if (!part.k || part.k.t !== 'pis' || !/^piston_\d+$/.test(part.obj.userData.partId)) continue;
      const box = new THREE.Box3().setFromBufferAttribute(part.obj.geometry.attributes.position);
      const r = Math.max(box.max.x, box.max.y) * part.scale.x * 0.94;
      const geo = new THREE.CylinderGeometry(r, r, 0.004, 24).rotateX(Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0, depthWrite: false });
      const mesh = new THREE.Mesh(geo, mat);
      const c = this.cyl[part.k.c];
      mesh.quaternion.setFromAxisAngle(AXIS_X, -c.b);
      mesh.position
        .set(0, Math.sin(c.b), Math.cos(c.b))
        .multiplyScalar(box.max.z * part.scale.x + 0.003)
        .add(part.pos)
        .addScaledVector(v.set(0, Math.sin(c.b), Math.cos(c.b)), (c.r + c.L + (c.rk || 0) - this.ref[part.k.c][0]) * 0.001);
      mesh.visible = false;
      mesh.raycast = () => {};
      root.add(mesh);
      this.flames.push({ mesh, cyl: part.k.c });
    }
  }

  setTransparent(on) {
    for (const m of this.housingMats) {
      m.transparent = on;
      m.opacity = on ? 0.22 : 1;
      m.depthWrite = !on;
      m.needsUpdate = true;
    }
  }

  // deg: fortlaufender Kurbelwinkel, explode 0..1, throttle 0..1, spin: Laderwinkel (rad)
  pose(deg, { explode = 0, throttle = 0, spin = 0 } = {}) {
    const cr = deg * RAD;
    for (const { obj, k, pos, quat, scale, explode: ex } of this.parts) {
      obj.position.copy(pos);
      if (k) {
        const c = this.cyl[k.c];
        switch (k.t) {
          case 'rot':
            obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(k.a === 'Y' ? AXIS_Y : AXIS_X, -cr * k.r));
            break;
          case 'pis':
          case 'rod': {
            const [h, ph] = sliderCrank(c, deg);
            const [h0, ph0] = this.ref[k.c];
            const d = (h - h0) * 0.001;
            obj.position.y += Math.sin(c.b) * d;
            obj.position.z += Math.cos(c.b) * d;
            if (k.t === 'rod') obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(AXIS_X, ph - ph0));
            break;
          }
          case 'val':
            obj.position.add(v.set(0, 0, -k.l * valveLift(deg, k, c.fire)).applyQuaternion(quat));
            break;
          case 'spr':
            obj.scale.z = scale.z * (1 - k.l * valveLift(deg, k, c.fire));
            break;
          case 'rock':
            obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(k.a === 'Y' ? AXIS_Y : AXIS_X, k.l * valveLift(deg, k, c.fire)));
            break;
          case 'orb': {
            // Wankelläufer: Mittelpunkt auf dem Exzenter, Eigendrehung 1/3
            const a = cr + k.T;
            obj.position.y += (Math.sin(a) - Math.sin(k.T)) * k.e;
            obj.position.z += (Math.cos(a) - Math.cos(k.T)) * k.e;
            obj.quaternion.copy(q.setFromAxisAngle(AXIS_X, -cr / 3)).premultiply(quat);
            break;
          }
          case 'thr':
            obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(AXIS_X, throttle * 75 * RAD));
            break;
          case 'sl':
            obj.position.add(v.set(0, 0, k.l * throttle).applyQuaternion(quat));
            break;
          case 'spin':
            obj.quaternion.copy(quat).multiply(q.setFromAxisAngle(AXIS_X, spin));
            break;
          default:
        }
      }
      if (explode > 0.001) obj.position.addScaledVector(ex, explode);
    }
  }

  // Gehäuse einfärben, wenn der Block Schaden genommen hat
  setBlockHealth(hp) {
    for (const m of this.housingMats) {
      m.emissive.setHex(hp < 30 ? 0xef4444 : 0xf59e0b);
      m.emissiveIntensity = hp < 30 ? 0.32 : hp < 65 ? 0.18 : 0;
    }
  }

  // Zündblitze und glühende Abgasteile
  glow(cylinderStates, headerGlow, showFlames) {
    for (const f of this.flames) {
      const st = cylinderStates && cylinderStates[f.cyl];
      const i = showFlames && st ? Math.min(0.95, st.flameIntensity || 0) : 0;
      f.mesh.visible = i > 0.02;
      f.mesh.material.opacity = i;
    }
    const g = Math.max(0, Math.min(1, headerGlow || 0));
    for (const m of this.hotMats) {
      m.emissive.setRGB(g, g * 0.3, g * 0.03);
      m.emissiveIntensity = g * 1.6;
    }
  }
}
