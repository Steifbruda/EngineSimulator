// 3D-Testfahrt: verbindet Simulation, Fahrdynamik, Fahrzeug, Strecke, Kameras und Eingaben.
// Wird erst beim Öffnen des Tabs geladen und beim Verlassen mit dispose() vollständig abgebaut.
import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { EngineModel, loadEngineModel, loadGlb, modelMatches } from '../engine3d/engine-models.js?v=20261224p';
import { TUNING_KITS, isStockPlan, loadTuning, planTuning } from '../engine3d/tuning-kits.js?v=20261224p';
import { disposeObjectTree } from '../engine3d/materials.js?v=20261224h';
import { CarDynamics, REVERSE_MS } from './car-dynamics.js?v=20261224q';
import { CarModel } from './car-model.js?v=20261224q';
import { DriveControls } from './controls.js?v=20261224q';
import { Effects } from './effects.js?v=20261224q';
import { RunTimer } from './run-timer.js?v=20261224q';
import { Track } from './track.js?v=20261224q';
import { TrackView } from './track-view.js?v=20261224q';

const CAR_FILE = './assets/models/car.glb';
const GRIP = { asphalt: 1, curb: 0.92, grass: 0.55 };
export const CAMERAS = ['chase', 'hood', 'cockpit', 'orbit'];
export const HOODS = ['closed', 'open', 'clear'];

export class Drive3DView {
  // onTelemetry(werte) füllt das HUD, onStatus(text) meldet Laden und Hinweise, onAction(name) Tasten für die Oberfläche
  constructor(canvas, { onTelemetry = () => {}, onStatus = () => {}, onAction = () => {}, shortcutsEnabled = () => true } = {}) {
    this.canvas = canvas;
    this.onTelemetry = onTelemetry;
    this.onStatus = onStatus;
    this.disposed = false;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xcfdde6, 260, 1300);
    this.camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.08, 3200);
    this.cameraMode = 'chase';
    this.chaseYaw = 0;
    this.orbit = new OrbitControls(this.camera, canvas);
    this.orbit.enableDamping = true;
    this.orbit.maxPolarAngle = Math.PI * 0.495;
    this.orbit.minDistance = 1.6;
    this.orbit.maxDistance = 26;
    this.orbit.enabled = false;

    this.track = new Track();
    this.trackView = new TrackView(this.track);
    this.scene.add(this.trackView.group);
    this._lights();
    this.effects = new Effects(this.scene);

    this.controls = new DriveControls(onAction, shortcutsEnabled);
    this.controls.attach(window);
    this.dynamics = new CarDynamics();
    this.timer = new RunTimer();
    this.car = null;
    this.engine = null;
    this.engineKey = '';
    this.crankDeg = 0;
    this.lastCrankDeg = 0;
    this.spin = 0;
    this.hood = 'closed';
    this.place = this.track.locate(0, 0);
    this._placeCar();
    this._loadCar();
  }

  _lights() {
    this.scene.add(new THREE.HemisphereLight(0xd6e8f7, 0x59664a, 0.9));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { near: 5, far: 120, left: -14, right: 14, top: 14, bottom: -14 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun, sun.target);
    this.sun = sun;

    // Himmel spiegelt sich im Lack
    const studio = new THREE.Scene();
    studio.add(new THREE.Mesh(this.trackView.sky.geometry, this.trackView.sky.material));
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.env = pmrem.fromScene(studio, 0, 1, 2000);
    pmrem.dispose();
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = 0.75;
  }

  async _loadCar() {
    this.onStatus('Lädt Fahrzeug…');
    let gltf = null;
    try {
      gltf = await loadGlb(CAR_FILE);
    } catch (err) {
      console.warn('[Testfahrt] Fahrzeugmodell nicht ladbar:', err);
      if (!this.disposed) this.onStatus('⚠️ Fahrzeugmodell konnte nicht geladen werden');
      return;
    }
    if (this.disposed) {
      disposeObjectTree(gltf.scene);
      return;
    }
    this.car = new CarModel(gltf);
    this.car.setHood(this.hood);
    this.scene.add(this.car.object);
    for (const side of ['l', 'r']) {
      const tip = new THREE.Box3().setFromObject(this.car.parts.get(`exhaust_tip_${side}`));
      const c = tip.getCenter(new THREE.Vector3());
      this.effects.addFlame(this.car.body, new THREE.Vector3(tip.max.x, c.y, c.z));
    }
    this.onStatus('');
  }

  // Motor der Werkstatt in den Motorraum setzen; eigene Motoren zeigen das Modell der nächstliegenden Bauart
  _syncEngine(physics) {
    if (!this.car) return;
    const p = physics.preset;
    const key = JSON.stringify([p.id, p.type, p.cylinders, p.boreMm, p.strokeMm, physics.parts]);
    if (key === this.engineKey) return;
    this.engineKey = key;
    const { PRESETS, getDefaultPartsForPreset } = window.EngineSim;
    const exact = modelMatches(p.id, physics);
    const id = exact ? p.id : this._similar(p, PRESETS);
    const stock = PRESETS.find((x) => x.id === id);
    const plan = exact ? planTuning(id, physics.parts, getDefaultPartsForPreset(stock)) : null;
    this._loadEngine(id, plan, key);
  }

  _similar(p, presets) {
    const known = presets.filter((x) => x.id in TUNING_KITS);
    const score = (x) => (x.type === p.type ? 0 : 100) + (Boolean(x.isTwoStroke) === Boolean(p.isTwoStroke) ? 0 : 50) + Math.abs(x.cylinders - p.cylinders) * 10 + Math.abs(x.boreMm - p.boreMm) / 10;
    return known.reduce((a, b) => (score(b) < score(a) ? b : a)).id;
  }

  async _loadEngine(id, plan, key) {
    let model = null;
    try {
      const [gltf, tuning] = await Promise.all([loadEngineModel(id), plan && !isStockPlan(plan) ? loadTuning(id, plan, loadGlb) : null]);
      model = new EngineModel(gltf);
      if (tuning) model.applyTuning(tuning);
    } catch (err) {
      console.warn(`[Testfahrt] Motor ${id} nicht ladbar:`, err);
      return;
    }
    if (this.disposed || this.engineKey !== key) {
      disposeObjectTree(model.object);
      return;
    }
    this._dropEngine();
    this.engine = model;
    model.pose(0);
    this.car.mountEngine(model.object);
  }

  _dropEngine() {
    if (!this.engine) return;
    this.car.removeEngine();
    this.engine.dispose();
    this.engine = null;
  }

  // Pedale und Launch Control vor physics.step() übergeben; liefert die Gaspedalstellung
  applyInput(physics) {
    const s = this.controls.state;
    physics.driveMode = true;
    physics.brakePedal = s.brake;
    physics.clutchPedal = s.clutch;
    physics.ecu.launchControl.activeHold = s.launch;
    // Automatik legt beim Gasgeben die Fahrstufe ein
    if (physics.autoShift && physics.gear === 0 && s.throttle > 0 && !s.reverse && physics.ignitionOn && physics.rpm > 400) physics.requestShift(1);
    // Rückwärts rollt das Auto nur aus dem Leerlauf an
    if (s.reverse && physics.gear !== 0 && physics.vehicleSpeedMs < 0.3) physics.requestShift(0);
    return s.throttle;
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    this.orbit.enabled = mode === 'orbit';
    if (mode === 'orbit') {
      const d = this.dynamics;
      this.orbit.target.set(d.x, 0.7, d.z);
      const a = d.heading + 0.75;
      this.camera.position.set(d.x - Math.cos(a) * 5.4, 2.1, d.z + Math.sin(a) * 5.4);
      this.camera.fov = 42;
    }
    this.chaseYaw = this.dynamics.heading;
  }

  setHood(mode) {
    this.hood = mode;
    if (this.car) this.car.setHood(mode);
  }

  // Zurück an die Startlinie
  resetRun(physics) {
    physics.vehicleSpeedMs = 0;
    physics.vehicleSpeedKmh = 0;
    physics.extraDragN = 0;
    physics.requestShift(0);
    this.timer.reset();
    this.effects.clear();
    this._placeCar();
  }

  _placeCar() {
    const p = this.track.at(0);
    // Bug steht an der Startlinie
    this.dynamics.reset({ x: p.x + 2.4, z: p.z, heading: p.heading });
    this.setCameraMode(this.cameraMode);
    this.snap = true;
  }

  resize() {
    const w = Math.max(10, this.canvas.clientWidth);
    const h = Math.max(10, this.canvas.clientHeight);
    const dpr = this.renderer.getPixelRatio();
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
  }

  render(physics, dt) {
    if (this.disposed) return;
    this.resize();
    const step = Math.min(0.05, Math.max(0.001, dt || 0.016));
    const simStep = step * (physics.timeScale || 1);
    const input = this.controls.state;
    const d = this.dynamics;

    const surface = this.track.surface(this.place.offset);
    const speed = physics.vehicleSpeedMs;
    const bump = surface === 'asphalt' ? 0 : Math.sin(d.x * 2.1 + d.z * 1.7) * Math.min(1, speed / 12) * (surface === 'curb' ? 0.012 : 0.022);
    d.update(step, physics, { steer: input.steer, handbrake: input.handbrake, reverse: input.reverse, grip: GRIP[surface], bump });
    this.track.constrain(d, physics);
    this.place = this.track.locate(d.x, d.z);
    this.timer.update(simStep, physics.vehicleSpeedMs, d.reversing ? 0 : d.distance);

    this._syncEngine(physics);
    if (this.car) {
      this.car.object.position.set(d.x, 0, d.z);
      this.car.object.rotation.y = d.heading;
      this.car.update(d, {
        brake: physics.brakePedal,
        throttle: physics.throttleInput,
        clutch: physics.clutchPedal,
        handbrake: input.handbrake,
        gear: physics.gear,
        intercooler: Boolean(physics.hw && physics.hw.hasTurbo) && physics.parts.intercooler !== 'none'
      });
      this.car.animate(step);
      this._animateEngine(physics);
      this._emit(physics, d, input, simStep, surface);
    }
    this.effects.update(simStep, this.canvas.height);
    this._camera(step, speed);
    this.sun.position.set(d.x + 24, 44, d.z + 26);
    this.sun.target.position.set(d.x, 0, d.z);
    this.trackView.sky.position.set(this.camera.position.x, 0, this.camera.position.z);
    this.renderer.render(this.scene, this.camera);

    const { result, best } = this.timer;
    this.onTelemetry({
      speedKmh: d.reversing ? REVERSE_MS * 3.6 : physics.vehicleSpeedKmh,
      distanceM: this.timer.distance,
      gear: d.reversing ? 'R' : physics.gear === 0 ? 'N' : String(physics.gear),
      rpm: physics.rpm,
      boostBar: physics.boostBar,
      slip: Math.max(d.slip, Math.min(1, Math.abs(d.slipAngle) / 0.5), surface === 'grass' && speed > 3 ? 0.3 : 0),
      surface,
      result,
      best
    });
  }

  _animateEngine(physics) {
    if (!this.engine) return;
    // Unter der geschlossenen Haube nicht zeichnen und nicht bewegen
    const visible = this.hood !== 'closed' || this.car.hoodAngle > 0.02;
    this.car.engine.visible = visible;
    const cycle = physics.getCycleDegrees();
    this.crankDeg += (((physics.crankAngleDeg - this.lastCrankDeg) % cycle) + cycle) % cycle;
    this.lastCrankDeg = physics.crankAngleDeg;
    this.spin += (physics.turboSpool || 0) * 0.65 * (physics.timeScale || 1);
    if (!visible) return;
    this.engine.pose(this.crankDeg, { throttle: Math.max(0, Math.min(1, physics.effectiveThrottle || 0)), spin: this.spin });
    this.engine.glow(physics.cylinderStates, physics.headerGlow, false);
    this.engine.setBlockHealth(physics.damageEnabled && physics.health ? physics.health.block : 100);
  }

  _emit(physics, d, input, dt, surface) {
    this.effects.setFlames(Math.max(physics.exhaustFlame || 0, physics.backfirePulse || 0));
    const at = (id) => this.car.parts.get(id).getWorldPosition(new THREE.Vector3());
    const chance = (perSecond) => Math.random() < perSecond * dt;
    const drift = () => new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8);
    const forward = new THREE.Vector3(-Math.cos(d.heading), 0, Math.sin(d.heading));
    const speed = physics.vehicleSpeedMs;

    this.car.object.updateMatrixWorld();
    const front = physics.brakePedal > 0.9 && speed > 8 && Math.abs(d.lateralAccel) > 7;
    for (const w of ['rl', 'rr', ...(front ? ['fl', 'fr'] : [])]) {
      const p = at(`tire_${w}`);
      if (d.tireSmoke > 0.05) {
        this.effects.mark(w, p.x, p.z, d.heading);
        p.y = 0.12;
        if (chance(50 * d.tireSmoke)) this.effects.puff(p, drift().addScaledVector(forward, speed * 0.12 - d.slip * 2.5), { size: 0.55, grow: 3.4, alpha: 0.32 * d.tireSmoke + 0.1, tone: 0.86, life: 1.7 });
      } else this.effects.liftMark(w);
      if (surface === 'grass' && speed > 5 && chance(18)) this.effects.puff(p.setY(0.1), drift(), { size: 0.4, grow: 2, alpha: 0.22, tone: 0.42, life: 0.9 });
    }
    // Ruß des Diesels bzw. blauer Dunst, Stärke kommt aus der Simulation
    const soot = physics.smokeLevel || 0;
    if (soot > 0.12) {
      const black = physics.smokeTint === 'coal';
      for (const side of ['l', 'r']) {
        if (!chance(46 * soot)) continue;
        const p = new THREE.Vector3(2.3, 0.31, side === 'l' ? 0.47 : -0.47).applyMatrix4(this.car.object.matrixWorld);
        this.effects.puff(p, drift().addScaledVector(forward, speed * 0.25 - 1.4), { size: 0.3, grow: 5, alpha: Math.min(0.75, soot * 0.8), tone: black ? 0.03 : 0.6, life: 1.5 });
      }
    }
  }

  _camera(dt, speed) {
    const d = this.dynamics;
    const cam = this.camera;
    const forward = new THREE.Vector3(-Math.cos(d.heading), 0, Math.sin(d.heading));
    const fov = (target) => { cam.fov += (target - cam.fov) * Math.min(1, dt * 4); };
    if (this.cameraMode === 'chase') {
      // träge nachlaufend, Abstand und Sichtfeld wachsen mit dem Tempo
      const diff = Math.atan2(Math.sin(d.heading - this.chaseYaw), Math.cos(d.heading - this.chaseYaw));
      this.chaseYaw = this.snap ? d.heading : this.chaseYaw + diff * Math.min(1, dt * 4.5);
      const dist = 5.6 + Math.min(1.4, speed * 0.02);
      cam.position.set(d.x + Math.cos(this.chaseYaw) * dist, 1.95, d.z - Math.sin(this.chaseYaw) * dist);
      cam.lookAt(d.x + forward.x * 2.5, 0.85, d.z + forward.z * 2.5);
      fov(Math.min(82, 54 + speed * 0.36));
    } else if (this.cameraMode === 'orbit') {
      const move = new THREE.Vector3(d.x, 0.7, d.z).sub(this.orbit.target);
      this.orbit.target.add(move);
      cam.position.add(move);
      this.orbit.update();
    } else {
      const inside = this.cameraMode === 'cockpit';
      const eye = new THREE.Vector3(inside ? 0.42 : -0.55, inside ? 1.07 : 1.13, inside ? 0.37 : 0);
      const look = new THREE.Vector3(-12, inside ? 0.72 : 0.6, inside ? 0.3 : 0);
      const pose = this.car ? this.car.body : null;
      if (pose) {
        this.car.object.updateMatrixWorld(true);
        eye.applyMatrix4(pose.matrixWorld);
        look.applyMatrix4(pose.matrixWorld);
      } else {
        eye.set(d.x, 1.1, d.z);
        look.copy(eye).add(forward);
      }
      cam.position.copy(eye);
      cam.lookAt(look);
      fov(inside ? 66 : Math.min(80, 60 + speed * 0.25));
    }
    this.snap = false;
    cam.updateProjectionMatrix();
  }

  dispose(physics) {
    if (this.disposed) return;
    this.disposed = true;
    this.controls.detach();
    this.orbit.dispose();
    if (physics) {
      physics.driveMode = false;
      physics.extraDragN = 0;
      physics.brakePedal = 0;
      physics.clutchPedal = 0;
      physics.ecu.launchControl.activeHold = false;
    }
    this._dropEngine();
    this.scene.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry) o.geometry.dispose();
      for (const m of [].concat(o.material || [])) {
        if (m.map) m.map.dispose();
        m.dispose();
      }
    });
    this.sun.shadow.dispose();
    this.env.dispose();
    this.renderer.dispose();
  }
}
