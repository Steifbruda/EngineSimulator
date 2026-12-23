import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';

function createAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#262b33';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle grain
  for (let i = 0; i < 6500; i++) {
    const v = 30 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // Edge lines
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(24, 0, 8, 512);
  ctx.fillRect(480, 0, 8, 512);
  // Dashed center line
  ctx.fillStyle = '#facc15';
  ctx.fillRect(252, 24, 8, 120);
  ctx.fillRect(252, 280, 8, 120);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 280);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCurbTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 64, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 260);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Drive3DView {
  constructor(canvas, onTelemetry) {
    this.canvas = canvas;
    this.onTelemetry = onTelemetry || (() => {});
    this.disposed = false;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1628);
    this.scene.fog = new THREE.FogExp2(0x0b1628, 0.0042);

    this.camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 650);
    this.cameraMode = 'chase'; // chase | hood | cockpit | orbit
    this.hoodOpen = false;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enabled = false;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = 2.4;
    this.controls.maxDistance = 18;

    // Vehicle dynamics state
    this.carX = 0;
    this.carZ = 0;
    this.carYaw = 0;
    this.steerAngle = 0;
    this.steerInput = 0;
    this.wheelSpin = 0;
    this.pitch = 0;
    this.roll = 0;
    this.prevSpeedMs = 0;
    this.brakeGlow = 0;
    this.distanceM = 0;

    // Run timers
    this.timerArmed = true;
    this.runActive = false;
    this.runTime = 0;
    this.t0100 = null;
    this.t100200 = null;
    this.tQuarter = null;
    this.quarterTrapKmh = null;
    this.t100Mark = null;

    // Particle pools
    this.particles = [];
    this.particleGeo = new THREE.SphereGeometry(0.18, 6, 6);

    this._buildLights();
    this._buildTrack();
    this._buildCar();
    this._setCameraImmediate();
  }

  _buildLights() {
    const hemi = new THREE.HemisphereLight(0xcbe8ff, 0x1e293b, 1.05);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 2.3);
    sun.position.set(28, 46, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 140;
    sun.shadow.camera.left = -25;
    sun.shadow.camera.right = 25;
    sun.shadow.camera.top = 25;
    sun.shadow.camera.bottom = -25;
    this.scene.add(sun);
    this.sunLight = sun;

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rim.position.set(-20, 12, -16);
    this.scene.add(rim);
  }

  _buildTrack() {
    const trackLen = 1400;
    const roadTex = createAsphaltTexture();
    const curbTex = createCurbTexture();

    // Ground grass/runoff
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(420, trackLen + 200),
      new THREE.MeshStandardMaterial({ color: 0x16241b, roughness: 0.96 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.02, -trackLen / 2 + 80);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Asphalt straight
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(14, trackLen),
      new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85, metalness: 0.05 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -trackLen / 2 + 60);
    road.receiveShadow = true;
    this.scene.add(road);

    // Curbs & guardrails
    const curbMat = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.8 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.35 });
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, trackLen), curbMat);
      curb.position.set(side * 7.3, 0.03, -trackLen / 2 + 60);
      curb.receiveShadow = true;
      this.scene.add(curb);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, trackLen), railMat);
      rail.position.set(side * 9.8, 0.65, -trackLen / 2 + 60);
      this.scene.add(rail);
    }

    // Distance marker arches (Start 0m, 100m, 200m, 300m, 402.3m 1/4 Mile, 600m)
    const addArch = (zDist, colorHex) => {
      const z = -zDist;
      const g = new THREE.Group();
      const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
      const bannerMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.35,
        roughness: 0.4
      });
      const left = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.2, 0.4), postMat);
      left.position.set(-8.2, 2.6, 0);
      const right = left.clone();
      right.position.x = 8.2;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.7, 0.5), bannerMat);
      bar.position.set(0, 5.0, 0);
      g.add(left, right, bar);
      g.position.z = z;
      this.scene.add(g);
    };
    addArch(0, 0x22c55e);
    addArch(100, 0x38bdf8);
    addArch(200, 0x38bdf8);
    addArch(300, 0xf59e0b);
    addArch(402.3, 0xef4444); // 1/4 Mile finish
    addArch(600, 0x38bdf8);
    addArch(800, 0x38bdf8);

    // Streetlight poles along straight
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
    for (let d = -20; d <= 1000; d += 60) {
      for (const side of [-1, 1]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 7.5, 6), poleMat);
        pole.position.set(side * 10.6, 3.75, -d);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.15, 0.3), lampMat);
        lamp.position.set(side * 10.1, 7.5, -d);
        this.scene.add(pole, lamp);
      }
    }

    // Slalom cones past 430m for handling section
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });
    for (let i = 0; i < 14; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 8), coneMat);
      cone.position.set(i % 2 === 0 ? -2.2 : 2.2, 0.32, -(440 + i * 28));
      this.scene.add(cone);
    }
  }

  _buildCar() {
    this.carRoot = new THREE.Group();
    this.bodyPivot = new THREE.Group(); // Pitches & rolls
    this.carRoot.add(this.bodyPivot);

    const paintMat = new THREE.MeshPhysicalMaterial({
      color: 0xea580c,
      metalness: 0.68,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6, metalness: 0.4 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      metalness: 0.2,
      roughness: 0.05,
      transparent: true,
      opacity: 0.68
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.15 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x7dd3fc, emissiveIntensity: 2.2 });
    this.brakeLightMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 0.4 });
    this.reverseLightMat = new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0xf8fafc, emissiveIntensity: 0.0 });
    this.intercoolerMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.25 });

    // Lower chassis & bumpers
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.46, 4.32), paintMat);
    chassis.position.set(0, 0.52, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.bodyPivot.add(chassis);

    // Side skirts & rear diffuser
    const skirtL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 2.2), darkMat);
    skirtL.position.set(-0.95, 0.30, 0);
    const skirtR = skirtL.clone();
    skirtR.position.x = 0.95;
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 0.45), darkMat);
    splitter.position.set(0, 0.28, -2.02);
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.18, 0.32), darkMat);
    diffuser.position.set(0, 0.32, 2.08);
    this.bodyPivot.add(skirtL, skirtR, splitter, diffuser);

    // Sculpted fenders / wheel arches
    for (const sx of [-0.90, 0.90]) {
      for (const sz of [-1.32, 1.32]) {
        const arch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.96), paintMat);
        arch.position.set(sx, 0.66, sz);
        this.bodyPivot.add(arch);
      }
    }

    // Cabin / Greenhouse
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.46, 1.75), glassMat);
    cabin.position.set(0, 0.98, 0.18);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.09, 1.48), paintMat);
    roof.position.set(0, 1.24, 0.22);
    roof.castShadow = true;
    this.bodyPivot.add(cabin, roof);

    // Front openable hood (pivots near windshield!)
    this.hoodPivot = new THREE.Group();
    this.hoodPivot.position.set(0, 0.76, -0.62);
    const hoodMesh = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.07, 1.50), paintMat);
    hoodMesh.position.set(0, 0, -0.75);
    hoodMesh.castShadow = true;
    this.hoodPivot.add(hoodMesh);
    this.bodyPivot.add(this.hoodPivot);

    // Engine bay visible under hood!
    const bayBox = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 1.22), darkMat);
    bayBox.position.set(0, 0.56, -1.32);
    this.engineBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.34, 0.88),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.32 })
    );
    this.engineBlock.position.set(0, 0.64, -1.32);
    this.valveCover = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.10, 0.84),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.55, roughness: 0.28 })
    );
    this.valveCover.position.set(0, 0.82, -1.32);
    this.blowerMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.34, 0.56),
      chromeMat
    );
    this.blowerMesh.position.set(0, 0.92, -1.32);
    this.blowerMesh.visible = false;
    this.bodyPivot.add(bayBox, this.engineBlock, this.valveCover, this.blowerMesh);

    // Front grille + visible intercooler when turbocharged
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.22, 0.08), darkMat);
    grille.position.set(0, 0.42, -2.16);
    this.icMesh = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 0.06), this.intercoolerMat);
    this.icMesh.position.set(0, 0.42, -2.17);
    this.bodyPivot.add(grille, this.icMesh);

    // Rear GT Spoiler
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.06, 0.34), darkMat);
    wing.position.set(0, 1.04, 1.98);
    const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.18), darkMat);
    strutL.position.set(-0.56, 0.88, 1.96);
    const strutR = strutL.clone();
    strutR.position.x = 0.56;
    this.bodyPivot.add(wing, strutL, strutR);

    // Side mirrors
    for (const sx of [-0.94, 0.94]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.15), paintMat);
      m.position.set(sx, 0.84, -0.45);
      this.bodyPivot.add(m);
    }

    // Headlights, Taillights, Brake & Reverse lights
    for (const sx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.08), headMat);
      hl.position.set(sx, 0.60, -2.16);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.08), this.brakeLightMat);
      tl.position.set(sx, 0.60, 2.16);
      this.bodyPivot.add(hl, tl);
    }
    const revL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.08), this.reverseLightMat);
    revL.position.set(0, 0.44, 2.17);
    this.bodyPivot.add(revL);

    // Interior (Dashboard, Steering Wheel, Seats, Shifter)
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.28, 0.42), darkMat);
    dash.position.set(0, 0.78, -0.38);
    this.steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.024, 8, 18), darkMat);
    this.steeringWheel.position.set(-0.36, 0.86, -0.14);
    this.steeringWheel.rotation.x = -0.35;
    const seatL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.14), darkMat);
    seatL.position.set(-0.36, 0.78, 0.52);
    const seatR = seatL.clone();
    seatR.position.x = 0.36;
    const consoleM = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 1.0), darkMat);
    consoleM.position.set(0, 0.56, 0.10);
    this.bodyPivot.add(dash, this.steeringWheel, seatL, seatR, consoleM);

    // Dual Exhaust Tips + Flame Cones
    this.exhaustFlames = [];
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.9 });
    for (const sx of [-0.56, 0.56]) {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.22, 12), chromeMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(sx, 0.29, 2.22);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.65, 8), flameMat);
      flame.rotation.x = Math.PI / 2;
      flame.position.set(sx, 0.29, 2.55);
      flame.visible = false;
      this.bodyPivot.add(tip, flame);
      this.exhaustFlames.push(flame);
    }

    // 4 Detailed Wheels + Glowing Brake Discs + Calipers
    this.wheels = [];
    this.brakeDiscMats = [];
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.88, roughness: 0.22 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.4 });
    const wheelCoords = [
      { x: -0.92, z: -1.32, front: true },
      { x: 0.92, z: -1.32, front: true },
      { x: -0.92, z: 1.32, front: false },
      { x: 0.92, z: 1.32, front: false }
    ];
    for (const wc of wheelCoords) {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wc.x, 0.34, wc.z);
      const spinGroup = new THREE.Group();

      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.26, 20), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.27, 10), rimMat);
      rim.rotation.z = Math.PI / 2;
      spinGroup.add(tire, rim);

      const discMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.85,
        roughness: 0.3,
        emissive: 0xff4500,
        emissiveIntensity: 0
      });
      this.brakeDiscMats.push(discMat);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 16), discMat);
      disc.rotation.z = Math.PI / 2;
      disc.position.x = wc.x < 0 ? 0.05 : -0.05;
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.09), caliperMat);
      caliper.position.set(wc.x < 0 ? 0.06 : -0.06, 0.06, -0.14);

      steerPivot.add(spinGroup, disc, caliper);
      this.carRoot.add(steerPivot);
      this.wheels.push({ steerPivot, spinGroup, front: wc.front });
    }

    this.scene.add(this.carRoot);
  }

  _spawnParticle(pos, vel, colorHex, size, life) {
    if (this.particles.length > 70) {
      const old = this.particles.shift();
      this.scene.remove(old.mesh);
    }
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.55 });
    const mesh = new THREE.Mesh(this.particleGeo, mat);
    mesh.position.copy(pos);
    mesh.scale.setScalar(size);
    this.scene.add(mesh);
    this.particles.push({ mesh, vel, life, maxLife: life, size });
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    this.controls.enabled = mode === 'orbit';
    if (mode === 'orbit') {
      this.controls.target.set(this.carX, 0.75, this.carZ);
    }
    this._setCameraImmediate();
  }

  setHoodOpen(open) {
    this.hoodOpen = Boolean(open);
  }

  setSteerInput(val) {
    this.steerInput = Math.max(-1, Math.min(1, val));
  }

  resetRun() {
    this.carX = 0;
    this.carZ = 0;
    this.carYaw = 0;
    this.steerAngle = 0;
    this.pitch = 0;
    this.roll = 0;
    this.distanceM = 0;
    this.prevSpeedMs = 0;
    this.brakeGlow = 0;
    this.timerArmed = true;
    this.runActive = false;
    this.runTime = 0;
    this.t0100 = null;
    this.t100200 = null;
    this.tQuarter = null;
    this.quarterTrapKmh = null;
    this.t100Mark = null;
    this._setCameraImmediate();
  }

  _setCameraImmediate() {
    if (this.cameraMode === 'chase') {
      this.camera.position.set(this.carX + Math.sin(this.carYaw) * 6.8, 2.35, this.carZ + Math.cos(this.carYaw) * 6.8);
      this.camera.lookAt(this.carX, 0.85, this.carZ - 2.0);
    } else if (this.cameraMode === 'orbit') {
      this.camera.position.set(this.carX + 4.2, 2.2, this.carZ + 4.6);
      this.controls.target.set(this.carX, 0.75, this.carZ);
      this.controls.update();
    }
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = Math.max(10, parent.clientWidth);
    const h = Math.max(10, parent.clientHeight);
    if (this.canvas.width !== Math.round(w * this.renderer.getPixelRatio()) || this.canvas.height !== Math.round(h * this.renderer.getPixelRatio())) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  }

  render(physics, dt) {
    if (this.disposed) return;
    this.resize();
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    const speedMs = Math.max(0, physics.vehicleSpeedMs || 0);
    const speedKmh = speedMs * 3.6;
    const accelMs2 = (speedMs - this.prevSpeedMs) / safeDt;
    this.prevSpeedMs = speedMs;

    // Steering & lateral movement (bounded to straightaway width)
    const targetSteer = -this.steerInput * Math.max(0.14, 0.42 - speedKmh * 0.0011);
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, safeDt * 10);
    const yawRate = speedMs > 0.2 ? (speedMs / 2.64) * Math.tan(this.steerAngle) * 0.75 : 0;
    this.carYaw = Math.max(-0.42, Math.min(0.42, this.carYaw + yawRate * safeDt));
    // Gently recenter yaw when steer released
    if (Math.abs(this.steerInput) < 0.05) {
      this.carYaw *= Math.max(0, 1 - safeDt * 1.4);
    }

    const dx = -Math.sin(this.carYaw) * speedMs * safeDt;
    const dz = -Math.cos(this.carYaw) * speedMs * safeDt;
    this.carX = Math.max(-5.8, Math.min(5.8, this.carX + dx));
    this.carZ += dz;
    this.distanceM = Math.max(0, -this.carZ);

    // Loop seamlessly past 1200m so user never runs off road
    if (this.carZ < -1200) {
      this.carZ = 0;
      this.distanceM = 0;
    }

    // Acceleration Timers (0-100, 100-200, 1/4 Mile)
    if (!this.runActive && this.timerArmed && speedKmh > 1.0 && physics.gear > 0) {
      this.runActive = true;
      this.timerArmed = false;
      this.runTime = 0;
    }
    if (this.runActive) {
      this.runTime += safeDt;
      if (this.t0100 === null && speedKmh >= 100) {
        this.t0100 = this.runTime;
        this.t100Mark = this.runTime;
      }
      if (this.t100200 === null && this.t100Mark !== null && speedKmh >= 200) {
        this.t100200 = this.runTime - this.t100Mark;
      }
      if (this.tQuarter === null && this.distanceM >= 402.3) {
        this.tQuarter = this.runTime;
        this.quarterTrapKmh = speedKmh;
      }
    }
    if (speedKmh < 0.5 && this.distanceM < 2) {
      this.timerArmed = true;
    }

    // Wheel spin & steering visuals
    const wheelR = physics.hw && physics.hw.wheelRadius ? physics.hw.wheelRadius : 0.34;
    this.wheelSpin -= (speedMs / Math.max(0.15, wheelR)) * safeDt;
    for (const w of this.wheels) {
      w.spinGroup.rotation.x = this.wheelSpin;
      if (w.front) w.steerPivot.rotation.y = this.steerAngle;
    }
    if (this.steeringWheel) this.steeringWheel.rotation.z = this.steerAngle * 3.8;

    // Suspension pitch & roll
    const targetPitch = Math.max(-0.045, Math.min(0.045, -accelMs2 * 0.0042));
    const targetRoll = Math.max(-0.055, Math.min(0.055, -this.steerAngle * Math.min(1, speedKmh / 90) * 0.14));
    this.pitch += (targetPitch - this.pitch) * Math.min(1, safeDt * 8);
    this.roll += (targetRoll - this.roll) * Math.min(1, safeDt * 8);

    this.carRoot.position.set(this.carX, 0, this.carZ);
    this.carRoot.rotation.y = this.carYaw;
    this.bodyPivot.rotation.x = this.pitch;
    this.bodyPivot.rotation.z = this.roll;

    // Hood open/close animation
    const targetHood = this.hoodOpen ? 1.05 : 0;
    this.hoodPivot.rotation.x += (targetHood - this.hoodPivot.rotation.x) * Math.min(1, safeDt * 8);

    // Hardware visual sync (Intercooler for Turbo, Blower for Supercharger)
    if (this.icMesh) this.icMesh.visible = Boolean(physics.hw && physics.hw.hasTurbo);
    if (this.blowerMesh) this.blowerMesh.visible = Boolean(physics.hw && physics.hw.hasSuper);

    // Brake lights & brake disc glow
    const braking = physics.brakePedal > 0.1;
    this.brakeLightMat.emissiveIntensity = braking ? 3.2 : 0.45;
    this.brakeGlow = braking && speedKmh > 25 ? Math.min(1.0, this.brakeGlow + safeDt * 1.4) : Math.max(0, this.brakeGlow - safeDt * 0.6);
    for (const dm of this.brakeDiscMats) {
      dm.emissiveIntensity = this.brakeGlow * 2.2;
    }

    // Exhaust flames on pops/bangs/ALS
    const flameAmp = Math.max(physics.exhaustFlame || 0, physics.backfirePulse || 0);
    for (const fl of this.exhaustFlames) {
      fl.visible = flameAmp > 0.25;
      if (fl.visible) {
        const sc = 0.6 + flameAmp * 1.1 + Math.random() * 0.35;
        fl.scale.set(1, sc, 1);
      }
    }

    // Diesel Rolling Coal smoke & Rear Tire Burnout smoke
    if (physics.smokeLevel > 0.35 && physics.smokeTint === 'black' && Math.random() < physics.smokeLevel * 0.55) {
      const pPos = new THREE.Vector3(this.carX + (Math.random() > 0.5 ? 0.56 : -0.56), 0.32, this.carZ + 2.3);
      this._spawnParticle(pPos, new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.8 + Math.random() * 0.6, speedMs * 0.18), 0x111827, 0.8 + physics.smokeLevel * 0.9, 1.1);
    }
    if ((physics.launchCutActive || (physics.effectiveThrottle > 0.85 && speedKmh < 40 && physics.gear === 1)) && Math.random() < 0.45) {
      for (const sx of [-0.92, 0.92]) {
        const tPos = new THREE.Vector3(this.carX + sx, 0.12, this.carZ + 1.32);
        this._spawnParticle(tPos, new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.7 + Math.random() * 0.5, 0.8), 0xe2e8f0, 0.9, 0.95);
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= safeDt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        pt.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      pt.mesh.position.addScaledVector(pt.vel, safeDt);
      const frac = pt.life / pt.maxLife;
      pt.mesh.material.opacity = frac * 0.45;
      pt.mesh.scale.setScalar(pt.size * (1.8 - frac * 0.8));
    }

    // Keep shadow camera following car
    this.sunLight.position.set(this.carX + 28, 46, this.carZ + 18);
    this.sunLight.target.position.set(this.carX, 0, this.carZ);
    this.sunLight.target.updateMatrixWorld();

    // Update camera
    if (this.cameraMode === 'chase') {
      const fovTarget = Math.min(78, 56 + speedKmh * 0.08);
      this.camera.fov += (fovTarget - this.camera.fov) * Math.min(1, safeDt * 4);
      this.camera.updateProjectionMatrix();
      const desired = new THREE.Vector3(
        this.carX + Math.sin(this.carYaw) * 6.8,
        2.35,
        this.carZ + Math.cos(this.carYaw) * 6.8
      );
      this.camera.position.lerp(desired, Math.min(1, safeDt * 6.5));
      this.camera.lookAt(this.carX - Math.sin(this.carYaw) * 3.0, 0.85, this.carZ - Math.cos(this.carYaw) * 3.0);
    } else if (this.cameraMode === 'hood') {
      this.camera.fov = 66;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(
        this.carX - Math.sin(this.carYaw) * 0.35,
        1.16,
        this.carZ - Math.cos(this.carYaw) * 0.35
      );
      this.camera.lookAt(this.carX - Math.sin(this.carYaw) * 20, 0.9, this.carZ - Math.cos(this.carYaw) * 20);
    } else if (this.cameraMode === 'cockpit') {
      this.camera.fov = 70;
      this.camera.updateProjectionMatrix();
      const offX = -0.36;
      const offZ = 0.16;
      this.camera.position.set(
        this.carX + offX * Math.cos(this.carYaw) + offZ * Math.sin(this.carYaw),
        1.04,
        this.carZ - offX * Math.sin(this.carYaw) + offZ * Math.cos(this.carYaw)
      );
      this.camera.lookAt(this.carX - Math.sin(this.carYaw) * 18, 0.88, this.carZ - Math.cos(this.carYaw) * 18);
    } else {
      this.controls.target.set(this.carX, 0.75, this.carZ);
      this.controls.update();
    }

    this.renderer.render(this.scene, this.camera);

    this.onTelemetry({
      speedKmh,
      distanceM: this.distanceM,
      t0100: this.t0100,
      t100200: this.t100200,
      tQuarter: this.tQuarter,
      quarterTrapKmh: this.quarterTrapKmh
    });
  }

  dispose() {
    this.disposed = true;
    for (const pt of this.particles) {
      this.scene.remove(pt.mesh);
      pt.mesh.material.dispose();
    }
    this.particles = [];
    this.particleGeo.dispose();
    this.controls.dispose();
    this.renderer.dispose();
  }
}
