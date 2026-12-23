// Fahrzeugmodell der Testfahrt: benannte Einzelteile aus assets/models/car.glb,
// beweglich über die Angaben in den GLB-extras (Räder, Lenkung, Pedale, Haube)
import * as THREE from '../vendor/three/three.module.min.js';

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const HOOD_OPEN = 1.0; // rad
const STEERING_RATIO = 4.2;

// Leuchten: [Teile, Farbe, Grundhelligkeit]
const LIGHTS = {
  head: [/^(headlight|daytime_light)_[lr]$/, 0xe8f1ff, 2.4],
  tail: [/^tail_light_(l|r|bar)$/, 0xff1a12, 0.7],
  brake: [/^brake_light_/, 0xff1a12, 0.15],
  reverse: [/^reverse_light_/, 0xffffff, 0]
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
    this.hood = 'closed';
    this.hoodAngle = 0;
    this.engineBay = new THREE.Box3(new THREE.Vector3(-1.94, 0.15, -0.5), new THREE.Vector3(-0.72, 0.8, 0.5));

    const root = gltf.scene.children[0];
    gltf.scene.updateMatrixWorld(true);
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
    this._materials();

    this.rest = new Map();
    for (const id of ['steering_wheel', 'shift_lever', 'handbrake_lever', 'pedal_clutch', 'pedal_brake', 'pedal_gas', 'hood']) {
      const o = this.parts.get(id);
      this.rest.set(id, o.quaternion.clone());
    }
  }

  _materials() {
    const byName = new Map();
    const swap = (o, make) => {
      const name = o.material.name;
      if (!byName.has(name)) byName.set(name, make(o.material));
      o.material = byName.get(name);
    };
    for (const o of this.parts.values()) {
      const { name } = o.material;
      if (name === 'lack') {
        swap(o, (m) => new THREE.MeshPhysicalMaterial({ name, color: m.color, metalness: 0.35, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.7 }));
      } else if (name === 'glas') {
        swap(o, () => new THREE.MeshPhysicalMaterial({ name, color: 0x0a1013, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.22, depthWrite: false, clearcoat: 1 }));
        o.castShadow = false;
      } else if (name === 'lichtglas') {
        swap(o, () => new THREE.MeshPhysicalMaterial({ name, color: 0xffffff, roughness: 0.02, transparent: true, opacity: 0.18, depthWrite: false, clearcoat: 1 }));
        o.castShadow = false;
      }
    }
    // Die Haube wird einzeln durchsichtig
    this.parts.get('hood').material = this.parts.get('hood').material.clone();
    for (const [name, [match, color, base]] of Object.entries(LIGHTS)) {
      const material = [...this.parts.values()].find((o) => match.test(o.userData.partId)).material.clone();
      material.emissive.setHex(color);
      material.emissiveIntensity = base;
      for (const [id, o] of this.parts) if (match.test(id)) o.material = material;
      this.lights[name] = material;
    }
    this.discs = this.parts.get('brake_disc_fl').material.clone();
    this.discs.emissive.setHex(0xff3c08);
    this.discs.emissiveIntensity = 0;
    for (const [id, o] of this.parts) if (id.startsWith('brake_disc_')) o.material = this.discs;
    const display = this.parts.get('center_screen').material;
    display.emissive.setHex(0x1d6fa8);
    display.emissiveIntensity = 0.5;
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
    // Bug liegt bei -X: Nicken dreht um Z, Wanken um X
    this.body.rotation.set(-car.roll, 0, -car.pitch);
    this.body.position.y = car.heave;

    const pose = (id, axis, angle) => this.parts.get(id).quaternion.copy(this.rest.get(id)).multiply(q.setFromAxisAngle(axis, angle));
    pose('steering_wheel', AXIS_Z, car.steerAngle * STEERING_RATIO);
    pose('shift_lever', AXIS_Y, gear === 0 ? 0 : gear % 2 ? 0.2 : -0.2);
    pose('handbrake_lever', AXIS_Y, handbrake ? -0.42 : 0);
    pose('pedal_gas', AXIS_Y, throttle * 0.22);
    pose('pedal_brake', AXIS_Y, brake * 0.18);
    pose('pedal_clutch', AXIS_Y, clutch * 0.26);

    this.lights.brake.emissiveIntensity = brake > 0.05 ? 3.4 : LIGHTS.brake[2];
    this.lights.reverse.emissiveIntensity = car.reversing ? 2.6 : 0;
    // Stahl glüht ab etwa 450 °C sichtbar
    this.discs.emissiveIntensity = Math.max(0, Math.min(2.4, (car.brakeTemp - 420) / 200));
    this.parts.get('intercooler').visible = Boolean(intercooler);
  }

  // closed | open | clear (durchsichtig)
  setHood(mode) {
    this.hood = mode;
    const m = this.parts.get('hood').material;
    m.transparent = mode === 'clear';
    m.opacity = mode === 'clear' ? 0.16 : 1;
    m.depthWrite = mode !== 'clear';
    m.needsUpdate = true;
  }

  animate(dt) {
    const target = this.hood === 'open' ? HOOD_OPEN : 0;
    this.hoodAngle += (target - this.hoodAngle) * Math.min(1, dt * 5);
    const o = this.parts.get('hood');
    o.quaternion.copy(this.rest.get('hood')).multiply(new THREE.Quaternion().setFromAxisAngle(AXIS_Y, -this.hoodAngle));
  }

  // Motor längs einbauen und nur so weit verkleinern, dass er in den Motorraum passt. Liefert die Außenmaße.
  mountEngine(object) {
    this.removeEngine();
    const holder = new THREE.Group();
    holder.add(object);
    object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object, true);
    const size = box.getSize(new THREE.Vector3());
    const room = this.engineBay.getSize(new THREE.Vector3()).multiplyScalar(0.98);
    const scale = Math.min(1, room.x / size.x, room.y / size.y, room.z / size.z);
    holder.scale.setScalar(scale);
    const center = box.getCenter(new THREE.Vector3()).multiplyScalar(scale);
    const bay = this.engineBay.getCenter(new THREE.Vector3());
    holder.position.set(bay.x - center.x, this.engineBay.min.y + 0.005 - box.min.y * scale, bay.z - center.z);
    this.body.add(holder);
    this.engine = holder;
    return new THREE.Box3(box.min.clone().multiplyScalar(scale).add(holder.position), box.max.clone().multiplyScalar(scale).add(holder.position));
  }

  removeEngine() {
    if (this.engine) this.body.remove(this.engine);
    this.engine = null;
  }
}
