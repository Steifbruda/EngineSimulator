// Qualm, Ruß, Auspuffflammen und Reifenspuren
import * as THREE from '../vendor/three/three.module.min.js';

const MAX_PUFFS = 240;
const MAX_MARKS = 900;

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.puffs = [];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_PUFFS * 3), 3));
    geo.setAttribute('look', new THREE.BufferAttribute(new Float32Array(MAX_PUFFS * 3), 3)); // Größe, Deckkraft, Helligkeit
    this.smoke = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { height: { value: 800 } },
      vertexShader: `attribute vec3 look; varying vec2 vLook; uniform float height;
        void main() { vLook = look.yz; vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = look.x * height * projectionMatrix[1][1] / max(0.4, -p.z) * 0.5; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec2 vLook;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = vLook.x * smoothstep(1.0, 0.1, d);
          if (a < 0.004) discard; gl_FragColor = vec4(vec3(vLook.y), a); }`
    }));
    this.smoke.frustumCulled = false;
    scene.add(this.smoke);

    this.marks = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 0.2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x08090a, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }),
      MAX_MARKS
    );
    this.marks.count = 0;
    this.marks.frustumCulled = false;
    this.nextMark = 0;
    this.lastMark = new Map();
    scene.add(this.marks);

    this.flameMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.flames = [];
  }

  // Zweischichtige Auspuffflammen hängen an den Endrohren und bewegen sich mit der Karosserie
  addFlame(parent, position, direction) {
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.65, 14, 1, true).rotateZ(-Math.PI / 2).translate(0.325, 0, 0), this.flameMat);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.36, 12, 1, true).rotateZ(-Math.PI / 2).translate(0.18, 0, 0), this.flameCoreMat);
    const group = new THREE.Group();
    group.position.copy(position);
    if (direction) {
      const dir = direction.clone().normalize();
      if (dir.lengthSq() > 1e-6) {
        group.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
      }
    }
    group.visible = false;
    group.add(outer, inner);
    parent.add(group);
    this.flames.push(group);
  }

  setFlames(strength) {
    for (const f of this.flames) {
      f.visible = strength > 0.15;
      f.scale.set(0.5 + strength * (0.9 + Math.random() * 0.5), 0.8 + strength * 0.5, 0.8 + strength * 0.5);
    }
  }

  clearFlames() {
    for (const f of this.flames) {
      if (f.parent) f.parent.remove(f);
      if (f.geometry) f.geometry.dispose();
      for (const ch of f.children || []) {
        if (ch.geometry) ch.geometry.dispose();
      }
    }
    this.flames = [];
  }

  puff(position, velocity, { size = 0.5, grow = 1.6, alpha = 0.4, tone = 0.9, life = 1.2 } = {}) {
    if (this.puffs.length >= MAX_PUFFS) this.puffs.shift();
    this.puffs.push({ p: position.clone(), v: velocity.clone(), size, grow, alpha, tone, life, age: 0 });
  }

  mark(id, x, z, heading) {
    const last = this.lastMark.get(id);
    const step = last ? Math.hypot(x - last.x, z - last.z) : 0;
    if (!last || step > 3) {
      this.lastMark.set(id, { x, z });
      return;
    }
    if (step < 0.35) return;
    const m = new THREE.Matrix4().makeRotationY(Math.atan2(-(z - last.z), x - last.x));
    m.scale(new THREE.Vector3(step + 0.04, 1, 1)).setPosition((x + last.x) / 2, 0.016, (z + last.z) / 2);
    this.marks.setMatrixAt(this.nextMark, m);
    this.nextMark = (this.nextMark + 1) % MAX_MARKS;
    this.marks.count = Math.min(MAX_MARKS, this.marks.count + 1);
    this.marks.instanceMatrix.needsUpdate = true;
    this.lastMark.set(id, { x, z });
  }

  liftMark(id) {
    this.lastMark.delete(id);
  }

  update(dt, height) {
    const pos = this.smoke.geometry.attributes.position;
    const look = this.smoke.geometry.attributes.look;
    this.puffs = this.puffs.filter((q) => (q.age += dt) < q.life);
    this.puffs.forEach((q, i) => {
      q.p.addScaledVector(q.v, dt);
      q.v.multiplyScalar(Math.max(0, 1 - dt * 1.4));
      const f = q.age / q.life;
      pos.setXYZ(i, q.p.x, q.p.y, q.p.z);
      look.setXYZ(i, q.size * (1 + q.grow * f), q.alpha * (1 - f) * Math.min(1, f * 8), q.tone);
    });
    this.smoke.geometry.setDrawRange(0, this.puffs.length);
    this.smoke.material.uniforms.height.value = height;
    pos.needsUpdate = true;
    look.needsUpdate = true;
  }

  clear() {
    this.puffs = [];
    if (this.marks) this.marks.count = 0;
    this.nextMark = 0;
    this.lastMark.clear();
  }

  dispose() {
    this.clear();
    this.clearFlames();
    if (this.smoke) {
      if (this.smoke.parent) this.smoke.parent.remove(this.smoke);
      if (this.smoke.geometry) this.smoke.geometry.dispose();
      if (this.smoke.material) this.smoke.material.dispose();
      this.smoke = null;
    }
    if (this.marks) {
      if (this.marks.parent) this.marks.parent.remove(this.marks);
      if (typeof this.marks.dispose === 'function') this.marks.dispose();
      if (this.marks.geometry) this.marks.geometry.dispose();
      if (this.marks.material) this.marks.material.dispose();
      this.marks = null;
    }
    if (this.flameMat) {
      this.flameMat.dispose();
      this.flameMat = null;
    }
    if (this.flameCoreMat) {
      this.flameCoreMat.dispose();
      this.flameCoreMat = null;
    }
  }
}
