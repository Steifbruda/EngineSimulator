// 3D-Testfahrt: verbindet Simulation, Fahrdynamik, Fahrzeug, Strecke, Kameras und Eingaben.
// Wird erst beim Öffnen des Tabs geladen und beim Verlassen mit dispose() vollständig abgebaut.
import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { EngineModel, loadEngineModel, loadGlb, modelMatches } from '../engine3d/engine-models.js?v=20270102e';
import { buildCustomEngineModel } from '../engine3d/custom-engine.js?v=20270102e';
import { TUNING_KITS, isStockPlan, loadTuning, planCustomTuning, planTuning } from '../engine3d/tuning-kits.js?v=20270102e';
import { disposeObjectTree } from '../engine3d/materials.js?v=20261227p';
import { CarDynamics, REVERSE_MS } from './car-dynamics.js?v=20261227p';
import { CarModel } from './car-model.js?v=20270102e';
import { DriveControls, applyDriveInput } from './controls.js?v=20261227p';
import { Effects } from './effects.js?v=20261227p';
import { RunTimer } from './run-timer.js?v=20261227p';
import { Track } from './track.js?v=20261227p';
import { TrackView } from './track-view.js?v=20270102e';
import { LEGACY_VEHICLE_ID, VEHICLES, getVehicleById, vehicleForPreset } from './vehicle-catalog.js?v=20261227p';
import { buildProceduralVehicle } from './procedural-vehicles.js?v=20270102d';

const GRIP = { asphalt: 1, curb: 0.92, grass: 0.55 };
export const CAMERAS = ['chase', 'hood', 'cockpit', 'orbit'];
export const HOODS = ['closed', 'open', 'clear'];
export { VEHICLES };

export class Drive3DView {
  // onTelemetry(werte) füllt das HUD, onStatus(text) meldet Laden und Hinweise, onAction(name) Tasten für die Oberfläche
  constructor(canvas, {
    onTelemetry = () => {},
    onStatus = () => {},
    onAction = () => {},
    onVehicleChange = () => {},
    shortcutsEnabled = () => true,
    vehicleId = 'auto',
    preset = null,
    espEnabled = true
  } = {}) {
    this.canvas = canvas;
    this.onTelemetry = onTelemetry;
    this.onStatus = onStatus;
    this.onVehicleChange = onVehicleChange;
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
    this.espEnabled = Boolean(espEnabled);
    this.selectedVehicleId = vehicleId || 'auto';
    this.activeVehicleSpec = null;
    this.carLoadToken = 0;
    this.engineLoadToken = 0;
    this._physics = null;
    this.lastPreset = preset;
    this.lastPresetId = preset ? preset.id : null;
    this.place = this.track.locate(0, 0);
    this._placeCar();

    const initialSpec = this.selectedVehicleId === 'auto' ? vehicleForPreset(preset) : getVehicleById(this.selectedVehicleId);
    this._loadVehicleSpec(initialSpec);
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

  setVehicle(id, preset = null, physics = null) {
    if (physics) this._physics = physics;
    this.selectedVehicleId = id || 'auto';
    if (preset) {
      this.lastPreset = preset;
      this.lastPresetId = preset.id;
    }
    if (this._physics) this._physics.extraDragN = 0;
    const spec = this.selectedVehicleId === 'auto'
      ? vehicleForPreset(this.lastPreset)
      : getVehicleById(this.selectedVehicleId);
    if (this.activeVehicleSpec && spec.id === this.activeVehicleSpec.id && this.car) {
      ++this.carLoadToken;
      if (!this.engine) this.engineKey = '';
      if (this.onStatus) this.onStatus('');
      this.onVehicleChange(spec, this.car);
      return;
    }
    this._loadVehicleSpec(spec);
  }

  async _loadVehicleSpec(spec) {
    const token = ++this.carLoadToken;
    ++this.engineLoadToken;
    if (!this.engine) this.engineKey = '';
    if (this._physics) this._physics.extraDragN = 0;
    const prevSpec = this.activeVehicleSpec;
    let loadedSpec = spec;
    this.onStatus(`Lädt ${spec.name}…`);

    let gltf = null;
    try {
      gltf = spec.procedural ? buildProceduralVehicle(spec.id) : await loadGlb(spec.file);
      if (!gltf) throw new Error(`Fahrzeugmodell ${spec.id} leer`);
    } catch (err) {
      console.warn(`[Testfahrt] Fahrzeugmodell ${spec.id} nicht ladbar:`, err);
      if (spec.id !== LEGACY_VEHICLE_ID && !this.disposed && token === this.carLoadToken) {
        const fallback = getVehicleById(LEGACY_VEHICLE_ID);
        try {
          gltf = await loadGlb(fallback.file);
          if (gltf) loadedSpec = fallback;
        } catch (err2) {
          console.warn('[Testfahrt] Fallback-Fahrzeug nicht ladbar:', err2);
        }
      }
      if (!gltf) {
        if (!this.disposed && token === this.carLoadToken) {
          this.activeVehicleSpec = this.car ? prevSpec : null;
          if (!this.engine) this.engineKey = '';
          this.onStatus('⚠️ Fahrzeugmodell konnte nicht geladen werden');
        }
        return;
      }
    }

    if (this.disposed || token !== this.carLoadToken) {
      disposeObjectTree(gltf.scene);
      return;
    }

    this.activeVehicleSpec = loadedSpec;
    ++this.engineLoadToken;
    if (this._physics) this._physics.extraDragN = 0;
    this._dropEngine();
    this.effects.clearFlames();
    if (this.car) {
      this.scene.remove(this.car.object);
      this.car.dispose();
      this.car = null;
    }

    this.car = new CarModel(gltf);
    this.car.setHood(this.hood);
    this.scene.add(this.car.object);
    const tips = this.car.getExhaustTips();
    const dirs = this.car.getExhaustDirs();
    for (let i = 0; i < tips.length; i++) {
      this.effects.addFlame(this.car.body, tips[i], dirs[i]);
    }
    this.engineKey = '';
    this.onStatus('');
    this.onVehicleChange(this.activeVehicleSpec, this.car);
  }

  _syncVehicle(physics) {
    const p = physics.preset;
    if (!p) return;
    this.lastPreset = p;
    if (this.selectedVehicleId !== 'auto') return;
    if (p.id === this.lastPresetId) return;
    this.lastPresetId = p.id;
    const spec = vehicleForPreset(p);
    if (!this.activeVehicleSpec || spec.id !== this.activeVehicleSpec.id || !this.car) {
      this._loadVehicleSpec(spec);
    } else {
      ++this.carLoadToken;
      if (!this.engine) this.engineKey = '';
      if (this.onStatus) this.onStatus('');
    }
  }

  // Motor der Werkstatt in den Motorraum setzen; eigene Motoren zeigen das Modell der nächstliegenden Bauart
  _syncEngine(physics) {
    if (!this.car) return;
    if (!this.car.hasHood && !this.car.hasOpenEngine) {
      ++this.engineLoadToken;
      this.engineKey = '';
      if (this.engine) this._dropEngine();
      return;
    }
    const p = physics.preset;
    const key = JSON.stringify([
      p.id, p.type, p.cylinders, p.boreMm, p.strokeMm, p.rodLengthMm, p.bankAngleDeg,
      Boolean(p.isTwoStroke), Boolean(p.isWEngine), p.fuelType || '', p.aspiration || '',
      physics.parts
    ]);
    if (key === this.engineKey) return;
    this.engineKey = key;
    const token = ++this.engineLoadToken;
    const { PRESETS, getDefaultPartsForPreset } = window.EngineSim;
    const exact = modelMatches(p.id, physics);
    if (!exact) {
      // Eigene / im Motorenbauer veränderte Motoren: echtes prozedurales 3D-EngineModel direkt in den Motorraum setzen!
      try {
        const stock = getDefaultPartsForPreset ? getDefaultPartsForPreset(p) : {};
        const model = new EngineModel(buildCustomEngineModel(p, physics.parts));
        model.isCustomProcedural = true;
        const plan = planCustomTuning(p, physics.parts, stock);
        model.pose(0);
        model.applyTuning({ plan, kits: [], units: {}, filter: null });
        this._dropEngine();
        this.engine = model;
        this.car.mountEngine(model.object);
        if (this.car.engine) {
          this.car.engine.visible = this.car.hasOpenEngine || this.hood !== 'closed' || Math.abs(this.car.hoodAngle) > 0.02;
        }
      } catch (err) {
        console.warn('[Testfahrt] Custom-Motor nicht erstellbar:', err);
      }
      return;
    }
    const id = p.id;
    const stock = PRESETS.find((x) => x.id === id);
    const plan = planTuning(id, physics.parts, getDefaultPartsForPreset(stock));
    this._loadEngine(id, plan, key, token);
  }

  _similar(p, presets) {
    const known = presets.filter((x) => x.id in TUNING_KITS);
    const score = (x) => (x.type === p.type ? 0 : 100) + (Boolean(x.isTwoStroke) === Boolean(p.isTwoStroke) ? 0 : 50) + Math.abs(x.cylinders - p.cylinders) * 10 + Math.abs(x.boreMm - p.boreMm) / 10;
    return known.reduce((a, b) => (score(b) < score(a) ? b : a)).id;
  }

  async _loadEngine(id, plan, key, token) {
    const disposeTuning = (tuning) => {
      if (!tuning) return;
      for (const kit of tuning.kits || []) if (kit) disposeObjectTree(kit);
      for (const unit of Object.values(tuning.units || {})) if (unit) disposeObjectTree(unit);
      if (tuning.filter) disposeObjectTree(tuning.filter);
    };

    const wantTuning = Boolean(plan && !isStockPlan(plan));
    const [engRes, tunRes] = await Promise.allSettled([
      loadEngineModel(id),
      wantTuning ? loadTuning(id, plan, loadGlb) : Promise.resolve(null)
    ]);

    const gltf = engRes.status === 'fulfilled' ? engRes.value : null;
    const tuning = tunRes.status === 'fulfilled' ? tunRes.value : null;

    if (engRes.status === 'rejected' || tunRes.status === 'rejected') {
      if (gltf && gltf.scene) disposeObjectTree(gltf.scene);
      disposeTuning(tuning);
      const err = engRes.status === 'rejected' ? engRes.reason : tunRes.reason;
      console.warn(`[Testfahrt] Motor ${id} nicht ladbar:`, err);
      if (token === this.engineLoadToken && this.engineKey === key) {
        this._dropEngine();
        // engineKey belassen, damit render() nicht mit 60 Hz endlos neu lädt; Wechsel von Motor/Teilen/Auto lädt neu.
      }
      return;
    }

    if (this.disposed || token !== this.engineLoadToken || this.engineKey !== key || !this.car || (!this.car.hasHood && !this.car.hasOpenEngine)) {
      if (gltf && gltf.scene) disposeObjectTree(gltf.scene);
      disposeTuning(tuning);
      return;
    }

    let model = null;
    let tuningApplied = false;
    try {
      model = new EngineModel(gltf);
      if (tuning) {
        model.applyTuning(tuning);
        tuningApplied = true;
      }
    } catch (err) {
      if (model) model.dispose();
      else if (gltf && gltf.scene) disposeObjectTree(gltf.scene);
      if (tuning && !tuningApplied) disposeTuning(tuning);
      console.warn(`[Testfahrt] Motor ${id} nicht ladbar:`, err);
      return;
    }

    this._dropEngine();
    this.engine = model;
    model.pose(0);
    this.car.mountEngine(model.object);
    if (this.car.engine) {
      this.car.engine.visible = this.car.hasOpenEngine || this.hood !== 'closed' || Math.abs(this.car.hoodAngle) > 0.02;
    }
  }

  _dropEngine() {
    if (!this.engine) return;
    if (this.car) this.car.removeEngine();
    this.engine.dispose();
    this.engine = null;
  }

  _massOverrideKg() {
    return this.selectedVehicleId !== 'auto' && this.activeVehicleSpec && this.activeVehicleSpec.fallbackMassKg > 0
      ? this.activeVehicleSpec.fallbackMassKg
      : 0;
  }

  _vehicleOverride() {
    if (this.selectedVehicleId === 'auto' || !this.activeVehicleSpec) return null;
    const spec = this.activeVehicleSpec;
    return {
      massKg: spec.fallbackMassKg,
      wheelRadius: spec.wheelRadius,
      aeroCdA: spec.aeroCdA,
      rollingResN: spec.rollingResN,
      tireMu: spec.tireMu,
      downforceK: spec.downforceK
    };
  }

  // Eingaben vor physics.step() übergeben; liefert die Gaspedalstellung
  applyInput(physics) {
    this._physics = physics;
    physics.driveMode = true;
    physics.tractionControl = this.espEnabled;
    physics.vehicleMassOverrideKg = this._massOverrideKg();
    physics.vehicleOverride = this._vehicleOverride();
    return applyDriveInput(physics, this.controls.state);
  }

  setEspEnabled(enabled) {
    this.espEnabled = Boolean(enabled);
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
    this._physics = physics;
    if (physics.dynoSweep.active) physics.stopDynoSweep();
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
    this._physics = physics;
    this.resize();
    const step = Math.min(0.05, Math.max(0.001, dt || 0.016));
    const simStep = step * (physics.timeScale || 1);
    const input = this.controls.state;
    const d = this.dynamics;

    const surface = this.track.surface(this.place.offset);
    const speed = physics.vehicleSpeedMs;
    const bump = surface === 'asphalt' ? 0 : Math.sin(d.x * 2.1 + d.z * 1.7) * Math.min(1, speed / 12) * (surface === 'curb' ? 0.012 : 0.022);
    const carWheelbase = this.car && this.car.wheelbase > 0 ? this.car.wheelbase : undefined;
    const carWheelRadius = this.car && this.car.wheelRadius > 0 ? this.car.wheelRadius : undefined;
    const carMassKg = this._massOverrideKg() || undefined;
    physics.vehicleMassOverrideKg = carMassKg || 0;
    physics.vehicleOverride = this._vehicleOverride();
    d.update(step, physics, { steer: input.steer, handbrake: input.handbrake, reverse: input.reverse, grip: GRIP[surface], bump, wheelbase: carWheelbase, wheelRadius: carWheelRadius, massKg: carMassKg, esp: this.espEnabled });
    this.track.constrain(d, physics);
    this.place = this.track.locate(d.x, d.z);
    this.timer.update(simStep, physics.vehicleSpeedMs, d.reversing ? 0 : d.distance);

    this._syncVehicle(physics);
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
        intercooler: Boolean(physics.hw && (physics.hw.hasTurbo || physics.hw.hasSuper)) && physics.parts.intercooler !== 'none'
      });
      this.car.animate(step);
      this._animateEngine(physics, step);
      this._emit(physics, d, input, simStep, surface);
    }
    this.effects.update(simStep, this.canvas.height);
    this._camera(step, speed);
    this.sun.position.set(d.x + 24, 44, d.z + 26);
    this.sun.target.position.set(d.x, 0, d.z);
    this.trackView.sky.position.set(this.camera.position.x, 0, this.camera.position.z);
    this.renderer.render(this.scene, this.camera);

    const { result, best } = this.timer;
    const latSlipHud = Math.max(0, Math.min(1, (Math.abs(d.slipAngle) - 0.11) / 0.35));
    const audioSlip = Math.max(d.slip, latSlipHud, surface === 'grass' && speed > 4 ? 0.35 : 0) * Math.min(1, speed / 3.5);
    physics.tireSlipAudio = audioSlip;
    physics.driveSurface = surface;
    this.onTelemetry({
      speedKmh: d.reversing ? REVERSE_MS * 3.6 : physics.vehicleSpeedKmh,
      distanceM: this.timer.distance,
      gear: d.reversing ? 'R' : physics.gear === 0 ? 'N' : String(physics.gear),
      rpm: physics.rpm,
      redlineRpm: (physics.ecu && physics.ecu.revLimiterRpm) || (physics.preset && physics.preset.redlineRpm) || 7000,
      boostBar: physics.boostBar,
      slip: Math.max(d.slip, latSlipHud, surface === 'grass' && speed > 4 ? 0.28 : 0),
      tcActive: Boolean(physics.tcActive),
      surface,
      x: d.x,
      z: d.z,
      heading: d.heading,
      trackPoints: this.track ? this.track.points : null,
      result,
      best
    });
  }

  _animateEngine(physics, step = 1 / 60) {
    if (!this.engine || !this.car || !this.car.engine) return;
    const dtScale = Math.max(0.05, Math.min(4, step * 60));
    // Unter der geschlossenen Haube nicht zeichnen und nicht bewegen (offene Motoren bleiben sichtbar)
    const visible = this.car.hasOpenEngine || this.hood !== 'closed' || Math.abs(this.car.hoodAngle) > 0.02;
    this.car.engine.visible = visible;
    const cycle = physics.getCycleDegrees();
    this.crankDeg += (((physics.crankAngleDeg - this.lastCrankDeg) % cycle) + cycle) % cycle;
    this.lastCrankDeg = physics.crankAngleDeg;
    const ts = (physics.timeScale || 1) * dtScale;
    const rpm = physics.rpm || 0;
    const redline = (physics.preset && physics.preset.redlineRpm) || 7000;
    const thr = Math.max(0, Math.min(1, physics.effectiveThrottle || 0));
    const boostMax = Math.max(0.5, (physics.hw && physics.hw.hardwareMaxBoostBar) || (physics.preset && physics.preset.maxBoostBar) || 1.2);
    const boostNorm = Math.max(0, Math.min(1, (physics.boostBar || 0) / boostMax));
    this.spin += (physics.turboSpool || 0) * 0.65 * ts;
    this.fanAngle = (this.fanAngle || 0) + (physics.ignitionOn ? ((physics.coolantTempC || 88) > 94 ? 0.34 : rpm > 120 ? 0.14 : 0.04) : 0) * ts;
    this.driveAngle = (this.driveAngle || 0) + (physics.gear !== 0 && (physics.clutchPedal || 0) < 0.85 ? (rpm / 3000) * 0.16 : 0) * ts;
    const starter = physics.starterActive ? 1 : 0;
    if (starter) this.starterAngle = (this.starterAngle || 0) + 0.38 * ts;
    const exhaustValve = Math.min(1, thr * 0.85 + Math.max(0, (rpm - 3500) / 5000) * 0.4);
    const exhaustFlow = Math.min(1.2, (rpm / Math.max(2000, redline * 0.45)) * (0.35 + thr * 0.85));
    const fuelPressureNorm = physics.ignitionOn ? Math.max(0, Math.min(1, 0.38 + boostNorm * 0.48 + thr * 0.14)) : 0;
    if (!visible) return;
    this.engine.pose(this.crankDeg, {
      throttle: thr,
      spin: this.spin,
      fanAngle: this.fanAngle,
      driveAngle: this.driveAngle,
      starter,
      starterAngle: this.starterAngle || 0,
      boostNorm,
      bovPulse: Math.max(0, Math.min(1, physics.bovPulse || 0)),
      wastegateOpen: Math.max(0, Math.min(1, physics.wastegateOpen || 0)),
      exhaustValve,
      exhaustFlow,
      fuelPressureNorm
    });
    this.engine.glow(
      physics.cylinderStates,
      physics.headerGlow,
      false,
      physics.preset && physics.preset.firingOffsetsDeg,
      Math.max(physics.exhaustFlame || 0, physics.backfirePulse || 0)
    );
    this.engine.setBlockHealth(physics.damageEnabled && physics.health ? physics.health.block : 100);
  }

  _emit(physics, d, input, dt, surface) {
    this.effects.setFlames(Math.max(physics.exhaustFlame || 0, physics.backfirePulse || 0));
    const chance = (perSecond) => Math.random() < perSecond * dt;
    const drift = () => new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8);
    const forward = new THREE.Vector3(-Math.cos(d.heading), 0, Math.sin(d.heading));
    const speed = physics.vehicleSpeedMs;

    this.car.object.updateMatrixWorld();
    const dtMode = physics.vehicleDrivetrain || 'rwd';
    const frontDriven = dtMode === 'fwd' || dtMode === 'awd';
    const rearDriven = dtMode === 'rwd' || dtMode === 'awd';
    const frontLock = physics.brakePedal > 0.9 && speed > 8 && Math.abs(d.lateralAccel) > 7;
    const handbrakeLocked = Boolean(input && input.handbrake && speed > 4);
    const rearSmoke = typeof d.rearSmoke === 'number'
      ? d.rearSmoke
      : (Math.abs(d.slipAngle) > 0.15 || handbrakeLocked || (d.slip > 0.04 && rearDriven) ? d.tireSmoke : 0);
    const frontSmoke = typeof d.frontSmoke === 'number'
      ? d.frontSmoke
      : (frontLock || (d.slip > 0.04 && frontDriven) ? d.tireSmoke : 0);

    const wheelSpots = [];
    this.car.getWheelWorldPositions('rear').forEach((p, idx) => wheelSpots.push([`r${idx}`, p, rearSmoke, true]));
    this.car.getWheelWorldPositions('front').forEach((p, idx) => wheelSpots.push([`f${idx}`, p, frontSmoke, frontDriven || frontLock]));

    for (const [key, p, smoke, canGrass] of wheelSpots) {
      if (smoke > 0.05) {
        this.effects.mark(key, p.x, p.z, d.heading);
        p.y = 0.12;
        if (chance(50 * smoke)) this.effects.puff(p, drift().addScaledVector(forward, speed * 0.12 - d.slip * 2.5), { size: 0.55, grow: 3.4, alpha: 0.32 * smoke + 0.1, tone: 0.86, life: 1.7 });
      } else {
        this.effects.liftMark(key);
      }
      if (canGrass && surface === 'grass' && speed > 5 && chance(18)) this.effects.puff(p.setY(0.1), drift(), { size: 0.4, grow: 2, alpha: 0.22, tone: 0.42, life: 0.9 });
    }

    // Ruß des Diesels bzw. blauer Dunst an den tatsächlichen Endrohren
    const soot = physics.smokeLevel || 0;
    if (soot > 0.12) {
      const black = physics.smokeTint === 'coal';
      const tips = this.car.getExhaustTips();
      const dirs = this.car.getExhaustDirs();
      for (let i = 0; i < tips.length; i++) {
        if (!chance(46 * soot)) continue;
        const p = tips[i].clone().applyMatrix4(this.car.body.matrixWorld);
        const exhaustVel = dirs[i].clone().transformDirection(this.car.body.matrixWorld).multiplyScalar(1.4);
        this.effects.puff(p, drift().addScaledVector(forward, speed * 0.25).add(exhaustVel), { size: 0.3, grow: 5, alpha: Math.min(0.75, soot * 0.8), tone: black ? 0.03 : 0.6, life: 1.5 });
      }
    }
  }

  _camera(dt, speed) {
    const d = this.dynamics;
    const cam = this.camera;
    const forward = new THREE.Vector3(-Math.cos(d.heading), 0, Math.sin(d.heading));
    const fov = (target) => { cam.fov += (target - cam.fov) * Math.min(1, dt * 4); };
    const anchors = this.car ? this.car.getCameraAnchors() : {
      cockpitEye: new THREE.Vector3(0.42, 1.07, 0.37),
      cockpitLook: new THREE.Vector3(-12, 0.72, 0.3),
      hoodEye: new THREE.Vector3(-0.55, 1.13, 0),
      hoodLook: new THREE.Vector3(-12, 0.6, 0),
      chaseDist: 5.6,
      chaseHeight: 1.95
    };

    if (this.cameraMode === 'chase') {
      // träge nachlaufend, Abstand und Sichtfeld wachsen mit dem Tempo
      const diff = Math.atan2(Math.sin(d.heading - this.chaseYaw), Math.cos(d.heading - this.chaseYaw));
      this.chaseYaw = this.snap ? d.heading : this.chaseYaw + diff * Math.min(1, dt * 4.5);
      const dist = anchors.chaseDist + Math.min(1.4, speed * 0.02);
      cam.position.set(d.x + Math.cos(this.chaseYaw) * dist, anchors.chaseHeight, d.z - Math.sin(this.chaseYaw) * dist);
      cam.lookAt(d.x + forward.x * 2.5, Math.max(0.75, anchors.chaseHeight * 0.44), d.z + forward.z * 2.5);
      fov(Math.min(82, 54 + speed * 0.36));
    } else if (this.cameraMode === 'orbit') {
      const move = new THREE.Vector3(d.x, 0.7, d.z).sub(this.orbit.target);
      this.orbit.target.add(move);
      cam.position.add(move);
      this.orbit.update();
    } else {
      const inside = this.cameraMode === 'cockpit';
      const eye = (inside ? anchors.cockpitEye : anchors.hoodEye).clone();
      const look = (inside ? anchors.cockpitLook : anchors.hoodLook).clone();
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
    ++this.carLoadToken;
    ++this.engineLoadToken;
    this._physics = null;
    this.controls.detach();
    this.orbit.dispose();
    if (physics) {
      physics.driveMode = false;
      physics.tractionControl = false;
      physics.tcActive = false;
      physics.tcLateralScale = 1.0;
      physics.driveGripScale = 1.0;
      physics.extraDragN = 0;
      physics.tireSlipAudio = 0;
      physics.driveSurface = 'asphalt';
      physics.vehicleMassOverrideKg = 0;
      physics.vehicleOverride = null;
      physics.brakePedal = 0;
      physics.clutchPedal = 0;
      physics.ecu.launchControl.activeHold = false;
    }
    this._dropEngine();
    if (this.effects && typeof this.effects.dispose === 'function') this.effects.dispose();
    if (this.car) {
      this.car.dispose();
      this.car = null;
    }
    if (this.trackView) this.trackView.dispose();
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
