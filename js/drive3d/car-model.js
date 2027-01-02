// Fahrzeugmodell der Testfahrt: unterstützt sowohl das prozedurale Serien-Coupé (car.glb)
// als auch konvertierte Detailmodelle (format === 'vehicle-v1').
import * as THREE from '../vendor/three/three.module.min.js';
import { disposeObjectTree } from '../engine3d/materials.js?v=20261227p';
import { refineLegacyTires, refineVehicle } from './vehicle-refinement.js?v=20270102e';
import { vehiclePaint } from './vehicle-finish.js?v=20270102e';
import { legacyRearOptics } from './vehicle-lamps.js?v=20270102e';

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const HOOD_OPEN = 1.0; // rad (Legacy car.glb)
const STEERING_RATIO = 4.2;
const MOUNTED_EXHAUST_RE = /^(exhaust_(manifold|mid|stubs|flange|pipe|tip)|muffler|downpipe|tailpipe|expansion_chamber|silencer|catalyst|test_pipe|lambda_sensor)/;

// Leuchten: [Teile, Farbe, Grundhelligkeit]
const LIGHTS = {
  head: [/^(headlight|daytime_light)_[lr]$/, 0xe8f1ff, 2.4],
  tail: [/^tail_light_(l|r|bar)$/, 0xff1a12, 0.7],
  brake: [/^brake_light_/, 0xff1a12, 0.15],
  reverse: [/^reverse_light_/, 0xffffff, 0]
};

const V1_LIGHT_CONFIG = {
  light_head: ['head', 0xe8f1ff, 1.6],
  light_tail: ['tail', 0xff1a12, 0.85],
  light_brake: ['brake', 0xff1a12, 0.18],
  light_reverse: ['reverse', 0xffffff, 0]
};

export class CarModel {
  constructor(gltf) {
    this.object = new THREE.Group();
    this.body = new THREE.Group(); // nickt und wankt
    this.axles = new THREE.Group(); // bleibt auf der Straße
    this.object.add(this.body, this.axles);
    this.parts = new Map();
    this.wheels = [];
    this.lights = {};
    this.rest = new Map();
    this.hood = 'closed';
    this.hoodAngle = 0;
    this.engine = null;

    const root = gltf.scene.children[0];
    gltf.scene.updateMatrixWorld(true);
    this.isV1 = Boolean(root && root.userData && root.userData.format === 'vehicle-v1');

    if (this.isV1) {
      this._initV1(root);
    } else {
      this._initLegacy(root);
    }
  }

  _initLegacy(root) {
    this.hasHood = true;
    this.hasOpenEngine = false;
    this.isBike = false;
    this.hoodAxis = AXIS_Y;
    this.hoodOpenRad = HOOD_OPEN;
    this.steerAxis = AXIS_Z.clone();
    this.steerRatio = STEERING_RATIO;
    this.engineBay = new THREE.Box3(new THREE.Vector3(-1.94, 0.15, -0.5), new THREE.Vector3(-0.72, 0.74, 0.5));

    const meshes = [];
    root.traverse((o) => {
      if (o.isMesh && o.userData.partId) meshes.push(o);
    });
    for (const o of meshes) {
      const k = o.userData.k || {};
      o.castShadow = true;
      o.receiveShadow = true;
      this.parts.set(o.userData.partId, o);
      (k.w ? this.axles : this.body).attach(o);
      if (k.w) this.wheels.push({ o, spin: Boolean(k.sp), steer: Boolean(k.st), pos: o.position.clone(), quat: o.quaternion.clone(), side: k.w[1] === 'l' ? 1 : -1 });
    }
    // Teile vor der Radmitte (Scheibe, Sattel) schwenken beim Lenken um die Radmitte, nicht um sich selbst
    for (const w of this.wheels) w.center = this.parts.get(`tire_${w.o.userData.partId.slice(-2)}`).position.clone();
    this.wheelRadius = root.userData.wheelRadius || 0.32;
    this.wheelbase = root.userData.wheelbase || 2.6;
    this._materialsLegacy();

    this.body.updateMatrixWorld(true);
    this._legacyExhaustTips = [];
    for (const side of ['l', 'r']) {
      const part = this.parts.get(`exhaust_tip_${side}`);
      if (!part) continue;
      const tip = new THREE.Box3().setFromObject(part);
      const c = tip.getCenter(new THREE.Vector3());
      const pt = new THREE.Vector3(tip.max.x, c.y, c.z);
      this.body.worldToLocal(pt);
      this._legacyExhaustTips.push(pt);
    }

    for (const id of ['steering_wheel', 'shift_lever', 'handbrake_lever', 'pedal_clutch', 'pedal_brake', 'pedal_gas', 'hood']) {
      const o = this.parts.get(id);
      this.rest.set(id, o.quaternion.clone());
    }
  }

  _initV1(root) {
    const meta = root.userData || {};
    const replacedMaterials = new Set();
    refineVehicle(root, replacedMaterials);
    this.meta = meta;
    this.hasHood = Boolean(meta.hasHood);
    this.hasOpenEngine = Boolean(meta.hasOpenEngine);
    this.isBike = Boolean(meta.isBike);
    this.wheelRadius = meta.wheelRadius || 0.34;
    this.wheelbase = meta.wheelbase || 2.6;
    this.hoodAxis = AXIS_Z;
    this.hoodOpenRad = typeof meta.hoodOpenRad === 'number' ? meta.hoodOpenRad : -0.82;
    this.steerAxis = new THREE.Vector3(...(meta.steerAxis || [0.92, 0.39, 0])).normalize();
    this.steerRatio = meta.steerRatio > 0 ? meta.steerRatio : STEERING_RATIO;
    this.engineBay = meta.engineBay
      ? new THREE.Box3(new THREE.Vector3(...meta.engineBay.min), new THREE.Vector3(...meta.engineBay.max))
      : new THREE.Box3(new THREE.Vector3(-1.85, 0.2, -0.42), new THREE.Vector3(-0.85, 0.85, 0.42));

    const wheelNodes = [];
    const caliperNodes = [];
    const children = [...root.children];

    for (const o of children) {
      const id = o.name;
      if (!id) continue;
      this.parts.set(id, o);

      // Schatten konfigurieren; reine Glas-Meshes werfen keine harten Schatten ins Cockpit
      o.traverse((child) => {
        if (!child.isMesh) return;
        const mats = [].concat(child.material || []);
        const allBlend = mats.length > 0 && mats.every((m) => m && m.transparent && m.opacity < 0.99);
        child.castShadow = !allBlend;
        child.receiveShadow = true;
      });

      if (id.startsWith('wheel_')) {
        this.axles.attach(o);
        wheelNodes.push({ id, o });
      } else if (id.startsWith('caliper_')) {
        this.axles.attach(o);
        caliperNodes.push({ id, o });
      } else {
        this.body.attach(o);
      }
    }

    const wheelCenterBySide = {};
    for (const { id, o } of wheelNodes) {
      const side = id.slice(-2);
      const center = o.position.clone();
      wheelCenterBySide[side] = center;
      this.wheels.push({
        o,
        spin: true,
        steer: side === 'fl' || side === 'fr',
        pos: o.position.clone(),
        quat: o.quaternion.clone(),
        center
      });
    }
    for (const { id, o } of caliperNodes) {
      const side = id.slice(-2);
      this.wheels.push({
        o,
        spin: false,
        steer: side === 'fl' || side === 'fr',
        pos: o.position.clone(),
        quat: o.quaternion.clone(),
        center: wheelCenterBySide[side] ? wheelCenterBySide[side].clone() : o.position.clone()
      });
    }

    if (this.parts.has('hood')) {
      const hoodObj = this.parts.get('hood');
      this.rest.set('hood', hoodObj.quaternion.clone());
      // Eigene Material-Klone für die Haube, um sie unabhängig transparent schalten zu können
      this.hoodMatRest = [];
      const cloneMat = (m) => {
        replacedMaterials.add(m);
        const c = m.clone();
        this.hoodMatRest.push({ m: c, transparent: c.transparent, opacity: c.opacity, depthWrite: c.depthWrite });
        return c;
      };
      hoodObj.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        child.material = Array.isArray(child.material) ? child.material.map(cloneMat) : cloneMat(child.material);
      });
    }

    for (const id of ['steering_wheel', 'shift_lever', 'handbrake_lever', 'pedal_gas', 'pedal_brake', 'pedal_clutch']) {
      if (this.parts.has(id)) {
        this.rest.set(id, this.parts.get(id).quaternion.clone());
      }
    }

    for (const [partName, [lightKey, color, defaultIntensity]] of Object.entries(V1_LIGHT_CONFIG)) {
      const obj = this.parts.get(partName);
      if (!obj) continue;
      const base = obj.userData.baseIntensity ?? defaultIntensity;
      let hasExplicitEmitters = false;
      obj.traverse((child) => {
        if (child.isMesh && child.userData && child.userData.lightEmitter) hasExplicitEmitters = true;
      });
      const list = [];
      const setup = (m, lightColor) => {
        replacedMaterials.add(m);
        const c = m.clone();
        c.emissive.setHex(lightColor);
        c.emissiveIntensity = base;
        list.push(c);
        return c;
      };
      obj.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        if (hasExplicitEmitters && !(child.userData && child.userData.lightEmitter)) return;
        const configure = (m) => setup(m, child.userData.lightColor ?? color);
        child.material = Array.isArray(child.material) ? child.material.map(configure) : configure(child.material);
      });
      if (list.length > 0) this.lights[lightKey] = { list, base };
    }

    this._disposeUnusedMaterials(replacedMaterials);
  }

  _materialsLegacy() {
    const byName = new Map();
    const replacedMaterials = new Set();
    const swap = (o, make) => {
      const name = o.material.name;
      if (!byName.has(name)) byName.set(name, make(o.material));
      replacedMaterials.add(o.material);
      o.material = byName.get(name);
    };
    for (const o of this.parts.values()) {
      const { name } = o.material;
      if (name === 'lack') {
        swap(o, (m) => vehiclePaint(m, 'metallic'));
      } else if (name === 'glas') {
        swap(o, () => new THREE.MeshPhysicalMaterial({ name, color: 0x0a1013, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.22, depthWrite: false, clearcoat: 1 }));
        o.castShadow = false;
      } else if (name === 'lichtglas') {
        swap(o, () => new THREE.MeshPhysicalMaterial({ name, color: 0xffffff, roughness: 0.02, transparent: true, opacity: 0.18, depthWrite: false, clearcoat: 1 }));
        o.castShadow = false;
      }
    }
    // Die Haube wird einzeln durchsichtig
    const hoodPart = this.parts.get('hood');
    replacedMaterials.add(hoodPart.material);
    hoodPart.material = hoodPart.material.clone();
    this.object.updateMatrixWorld(true);
    refineLegacyTires(this.parts, replacedMaterials);
    legacyRearOptics(this.parts, replacedMaterials);
    for (const [name, [match, color, base]] of Object.entries(LIGHTS)) {
      const material = [...this.parts.values()].find((o) => match.test(o.userData.partId)).material.clone();
      material.emissive.setHex(name === 'tail' || name === 'brake' ? 0xb00715 : color);
      material.emissiveIntensity = base;
      for (const [id, o] of this.parts) {
        if (match.test(id)) {
          replacedMaterials.add(o.material);
          o.material = material;
        }
      }
      this.lights[name] = { list: [material], base };
    }
    this.discs = this.parts.get('brake_disc_fl').material.clone();
    this.discs.emissive.setHex(0xff3c08);
    this.discs.emissiveIntensity = 0;
    for (const [id, o] of this.parts) {
      if (id.startsWith('brake_disc_')) {
        replacedMaterials.add(o.material);
        o.material = this.discs;
      }
    }
    const display = this.parts.get('center_screen').material;
    display.emissive.setHex(0x1d6fa8);
    display.emissiveIntensity = 0.5;
    this._disposeUnusedMaterials(replacedMaterials);
  }

  _disposeUnusedMaterials(candidates) {
    if (!candidates || candidates.size === 0) return;
    const TEX_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap'];
    const inUse = new Set();
    const inUseTex = new Set();
    this.object.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        inUse.add(m);
        for (const slot of TEX_SLOTS) if (m[slot]) inUseTex.add(m[slot]);
      }
    });
    const disposedTex = new Set();
    for (const m of candidates) {
      if (m && !inUse.has(m) && typeof m.dispose === 'function') {
        for (const slot of TEX_SLOTS) {
          const tex = m[slot];
          if (tex && !inUseTex.has(tex) && !disposedTex.has(tex) && typeof tex.dispose === 'function') {
            disposedTex.add(tex);
            tex.dispose();
          }
        }
        m.dispose();
      }
    }
  }

  _setLight(key, intensity) {
    const entry = this.lights[key];
    if (!entry) return;
    for (const m of entry.list) m.emissiveIntensity = intensity;
  }

  // car: Zustand aus CarDynamics, input: Pedale und Ausstattung
  update(car, { brake = 0, throttle = 0, clutch = 0, handbrake = false, gear = 0, intercooler = false } = {}) {
    const q = new THREE.Quaternion();
    const turn = new THREE.Quaternion().setFromAxisAngle(AXIS_Y, car.steerAngle);
    const roll = new THREE.Quaternion().setFromAxisAngle(AXIS_Z, car.wheelAngle);
    const offset = new THREE.Vector3();
    for (const w of this.wheels) {
      w.o.quaternion.copy(w.quat);
      if (w.spin) w.o.quaternion.premultiply(roll);
      w.o.position.copy(w.pos);
      if (w.steer) {
        w.o.quaternion.premultiply(turn);
        w.o.position.copy(offset.copy(w.pos).sub(w.center).applyQuaternion(turn).add(w.center));
      }
    }

    // Bug liegt bei -X: Nicken dreht um Z, Wanken um X (Motorrad legt sich inkl. Rädern in die Kurve)
    const lean = this.isBike ? Math.max(-0.48, Math.min(0.48, car.roll * 4.5)) : -car.roll;
    this.body.rotation.set(lean, 0, -car.pitch);
    this.body.position.y = car.heave;
    this.axles.rotation.x = this.isBike ? lean : 0;

    const pose = (id, axis, angle) => {
      const o = this.parts.get(id);
      const rest = this.rest.get(id);
      if (o && rest) o.quaternion.copy(rest).multiply(q.setFromAxisAngle(axis, angle));
    };

    if (!this.isV1) {
      pose('steering_wheel', AXIS_Z, car.steerAngle * STEERING_RATIO);
      pose('shift_lever', AXIS_Y, gear === 0 ? 0 : gear % 2 ? 0.2 : -0.2);
      pose('handbrake_lever', AXIS_Y, handbrake ? -0.42 : 0);
      pose('pedal_gas', AXIS_Y, throttle * 0.22);
      pose('pedal_brake', AXIS_Y, brake * 0.18);
      pose('pedal_clutch', AXIS_Y, clutch * 0.26);
      if (this.discs) this.discs.emissiveIntensity = Math.max(0, Math.min(2.4, (car.brakeTemp - 420) / 200));
      if (this.parts.has('intercooler')) this.parts.get('intercooler').visible = Boolean(intercooler);
    } else {
      if (this.parts.has('steering_wheel')) pose('steering_wheel', this.steerAxis, car.steerAngle * this.steerRatio);
      if (this.parts.has('shift_lever')) pose('shift_lever', AXIS_Y, gear === 0 ? 0 : gear % 2 ? 0.2 : -0.2);
      if (this.parts.has('handbrake_lever')) pose('handbrake_lever', AXIS_Y, handbrake ? -0.42 : 0);
      if (this.parts.has('pedal_gas')) pose('pedal_gas', AXIS_Y, throttle * 0.22);
      if (this.parts.has('pedal_brake')) pose('pedal_brake', AXIS_Y, brake * 0.18);
      if (this.parts.has('pedal_clutch')) pose('pedal_clutch', AXIS_Y, clutch * 0.26);
      if (this.discs) this.discs.emissiveIntensity = Math.max(0, Math.min(2.4, (car.brakeTemp - 420) / 200));
    }

    const braking = brake > 0.05;
    if (this.lights.brake) {
      this._setLight('brake', braking ? 3.4 : this.lights.brake.base);
    } else if (this.lights.tail) {
      this._setLight('tail', braking ? 3.2 : this.lights.tail.base);
    }
    this._setLight('reverse', car.reversing ? 2.6 : 0);
  }

  // closed | open | clear (durchsichtig)
  setHood(mode) {
    this.hood = mode;
    const hoodObj = this.parts.get('hood');
    if (!hoodObj) return;
    if (!this.isV1) {
      const m = hoodObj.material;
      m.transparent = mode === 'clear';
      m.opacity = mode === 'clear' ? 0.16 : 1;
      m.depthWrite = mode !== 'clear';
      m.needsUpdate = true;
      return;
    }
    for (const entry of this.hoodMatRest || []) {
      const { m, transparent, opacity, depthWrite } = entry;
      if (mode === 'clear') {
        m.transparent = true;
        m.opacity = Math.min(opacity, 0.16);
        m.depthWrite = false;
      } else {
        m.transparent = transparent;
        m.opacity = opacity;
        m.depthWrite = depthWrite;
      }
      m.needsUpdate = true;
    }
  }

  animate(dt) {
    if (!this.hasHood) return;
    const o = this.parts.get('hood');
    const rest = this.rest.get('hood');
    if (!o || !rest) return;
    const target = this.hood === 'open' ? this.hoodOpenRad : 0;
    this.hoodAngle += (target - this.hoodAngle) * Math.min(1, dt * 5);
    o.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromAxisAngle(this.hoodAxis, this.hoodAngle));
  }

  // Radpositionen für Rauch- & Bremsspuren (unterstützt 4-Rad-PKW und 2-Rad-Motorrad)
  getWheelWorldPositions(axle = 'rear') {
    const ids = this.isV1
      ? axle === 'front' ? ['wheel_fl', 'wheel_fr'] : ['wheel_rl', 'wheel_rr']
      : axle === 'front' ? ['tire_fl', 'tire_fr'] : ['tire_rl', 'tire_rr'];
    const out = [];
    for (const id of ids) {
      const o = this.parts.get(id);
      if (o) out.push(o.getWorldPosition(new THREE.Vector3()));
    }
    return out;
  }

  // Lokale Endrohr-Positionen in Koordinaten von this.body
  getExhaustTips() {
    if (this.isV1) {
      let tips = this.meta && Array.isArray(this.meta.exhaustTips) ? this.meta.exhaustTips : [[2.1, 0.28, 0.45], [2.1, 0.28, -0.45]];
      // Korrektur für motorrad.glb: Endrohr-Metadaten sitzen 50 cm hinter dem Endtopf
      if (this.isBike && tips.length === 1 && tips[0][0] > 0.65 && Math.abs(tips[0][2] + 0.18) < 0.05 && this.meta && this.meta.id === 'motorrad') {
        tips = [[0.24, 0.34, -0.18]];
      }
      // Korrektur für 4-Rohr-Modelle (nur linke +Z-Seite in GLB-Metadaten eingetragen): rechte -Z-Endrohre spiegeln
      if (
        !this.isBike &&
        tips.length === 2 &&
        tips[0][2] > 0.25 &&
        tips[1][2] > 0.25 &&
        ['supersportwagen', 'coupe', 'limousine'].includes(this.meta && this.meta.id)
      ) {
        tips = [...tips, ...tips.map(([x, y, z]) => [x, y, -z])];
      }
      return tips.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    }
    if (this._legacyExhaustTips) {
      return this._legacyExhaustTips.map((p) => p.clone());
    }
    this.body.updateMatrixWorld(true);
    const out = [];
    for (const side of ['l', 'r']) {
      const part = this.parts.get(`exhaust_tip_${side}`);
      if (!part) continue;
      const tip = new THREE.Box3().setFromObject(part);
      const c = tip.getCenter(new THREE.Vector3());
      const pt = new THREE.Vector3(tip.max.x, c.y, c.z);
      this.body.worldToLocal(pt);
      out.push(pt);
    }
    return out;
  }

  // Lokale Ausströmrichtungen der Endrohre in Koordinaten von this.body (Standard: +X nach hinten)
  getExhaustDirs() {
    const tips = this.getExhaustTips();
    const dirs = this.isV1 && this.meta && Array.isArray(this.meta.exhaustDirs) ? this.meta.exhaustDirs : null;
    return tips.map((_, i) => {
      const d = dirs && dirs[i];
      const mirrored = !d && dirs && dirs.length === 2 && tips.length === 4 ? dirs[i - 2] : null;
      const v = d
        ? new THREE.Vector3(d[0], d[1], d[2])
        : mirrored
        ? new THREE.Vector3(mirrored[0], mirrored[1], -mirrored[2])
        : new THREE.Vector3(1, 0, 0);
      return v.lengthSq() > 1e-6 ? v.normalize() : new THREE.Vector3(1, 0, 0);
    });
  }

  // Kamera-Ankerpunkte für Cockpit-, Hauben- und Verfolgerkamera
  getCameraAnchors() {
    if (this.isV1 && this.meta && this.meta.cameras) {
      const c = this.meta.cameras;
      const hoodEye = c.hoodEye && c.cockpitEye && c.hoodEye[0] > c.cockpitEye[0]
        ? new THREE.Vector3(-2.05, c.hoodEye[1] - 0.06, c.hoodEye[2])
        : new THREE.Vector3(...c.hoodEye);
      return {
        cockpitEye: new THREE.Vector3(...c.cockpitEye),
        cockpitLook: new THREE.Vector3(...c.cockpitLook),
        hoodEye,
        hoodLook: new THREE.Vector3(...c.hoodLook),
        chaseDist: c.chaseDist || 5.6,
        chaseHeight: c.chaseHeight || 1.95
      };
    }
    return {
      cockpitEye: new THREE.Vector3(0.42, 1.07, 0.37),
      cockpitLook: new THREE.Vector3(-12, 0.72, 0.3),
      hoodEye: new THREE.Vector3(-0.55, 1.13, 0),
      hoodLook: new THREE.Vector3(-12, 0.6, 0),
      chaseDist: 5.6,
      chaseHeight: 1.95
    };
  }

  // Motor einbauen und nur so weit verkleinern, dass er in den Motorraum passt. Liefert die Außenmaße.
  mountEngine(object) {
    this.removeEngine();
    const hiddenParts = [];
    if (this.meta && this.meta.hideMountedExhaust) {
      object.traverse((o) => {
        if (!o.visible) return;
        const d = o.userData;
        const pid = d && d.partId;
        const isExhaust = (d && d.group === 'Abgas') || (pid && MOUNTED_EXHAUST_RE.test(pid));
        if (isExhaust && !(d && d.group === 'Ventiltrieb')) {
          o.visible = false;
          hiddenParts.push(o);
        }
      });
    }
    this._hiddenMountedParts = hiddenParts;
    const fb = this.body.getObjectByName('fallback_engine');
    if (fb) fb.visible = false;

    const holder = new THREE.Group();
    const rotY = this.meta && typeof this.meta.engineRotY === 'number' ? this.meta.engineRotY : 0;
    if (rotY) {
      const pivot = new THREE.Group();
      pivot.rotation.y = rotY;
      pivot.add(object);
      holder.add(pivot);
    } else {
      holder.add(object);
    }
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3();
    holder.traverse((o) => {
      if (o.isMesh && o.visible) box.expandByObject(o);
    });
    if (box.isEmpty()) box.setFromObject(holder, true);
    const size = box.getSize(new THREE.Vector3());
    const room = this.engineBay.getSize(new THREE.Vector3()).multiplyScalar(0.98);
    const scale = Math.min(1, room.x / Math.max(0.01, size.x), room.y / Math.max(0.01, size.y), room.z / Math.max(0.01, size.z));
    holder.scale.setScalar(scale);
    const center = box.getCenter(new THREE.Vector3()).multiplyScalar(scale);
    const bay = this.engineBay.getCenter(new THREE.Vector3());
    holder.position.set(bay.x - center.x, this.engineBay.min.y + 0.005 - box.min.y * scale, bay.z - center.z);
    this.body.add(holder);
    this.engine = holder;
    return new THREE.Box3(box.min.clone().multiplyScalar(scale).add(holder.position), box.max.clone().multiplyScalar(scale).add(holder.position));
  }

  removeEngine() {
    if (this._hiddenMountedParts) {
      for (const o of this._hiddenMountedParts) o.visible = true;
      this._hiddenMountedParts = null;
    }
    const fb = this.body && this.body.getObjectByName('fallback_engine');
    if (fb) fb.visible = true;
    if (this.engine) this.body.remove(this.engine);
    this.engine = null;
  }

  dispose() {
    this.removeEngine();
    disposeObjectTree(this.object);
  }
}
