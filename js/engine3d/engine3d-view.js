import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { EngineModel, loadEngineModel, loadGlb, modelMatches } from './engine-models.js?v=20270102e';
import { addEngineSection, updateEngineSection } from './engine-section.js?v=20270102e';
import { buildCustomEngineModel } from './custom-engine.js?v=20270102e';
import { cameraFacing, focusPart, isStockPlan, loadTuning, planCustomTuning, planTuning } from './tuning-kits.js?v=20270102e';
import { disposeObjectTree } from './materials.js?v=20261227p';

// Werkstatt-Kategorien (js/parts.js) zu den Baugruppen der prozeduralen Ansicht
const WORKSHOP_GROUP = { block: 'internals', cooling: 'coolingOil', intercooler: 'intercooling' };
const GRID_Y = -1.6;
const SECTION_INTERIOR_LAYER = 1;

function isVisibleInTree(obj, stopAt) {
  let cur = obj;
  for (; cur && cur !== stopAt; cur = cur.parent) {
    if (!cur.visible) return false;
  }
  return cur === stopAt;
}

function tagGroup(obj, partId, label, group, dims = '') {
  obj.name = partId;
  obj.userData.partId = partId;
  obj.userData.label = label;
  obj.userData.workshopGroup = group;
  obj.userData.dims = dims;
  obj.traverse((ch) => {
    if (ch !== obj && ch.userData && ch.userData.partId) return;
    ch.userData.partId = partId;
    ch.userData.label = label;
    ch.userData.workshopGroup = group;
    ch.userData.dims = dims;
  });
  return obj;
}

export class Engine3DView {
  constructor(canvas, onSelectPart, onLoadStatus, onSectionMode = () => {}) {
    this.canvas = canvas;
    this.onSelectPart = onSelectPart || (() => {});
    this.onLoadStatus = typeof onLoadStatus === 'function' ? onLoadStatus : () => {};
    this.onSectionMode = onSectionMode;
    this.explode = 0;
    this.transparent = true;
    this.clipping = false;
    this.engineSignature = '';
    this.disposed = false;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 120);
    this.camera.position.set(5.6, 3.8, 6.2);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(0, 0.9, 0);
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 28;

    // Studio lighting rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 1.05);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(6, 10, 7);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.05);
    rim.position.set(-7, 5, -6);
    this.scene.add(rim);
    const warm = new THREE.DirectionalLight(0xfb923c, 0.65);
    warm.position.set(4, 2, -5);
    this.scene.add(warm);
    for (const light of [hemi, key, rim, warm]) light.layers.enable(SECTION_INTERIOR_LAYER);

    this.grid = new THREE.GridHelper(18, 18, 0x334155, 0x1e293b);
    this.grid.position.y = GRID_Y;
    this.scene.add(this.grid);

    this.envTarget = this._createEnvironment();
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.mats = null;
    this.anim = null;
    this.explodeTargets = [];
    this.turboSpinAngle = 0;
    this.fanAngle = 0;
    this.driveAngle = 0;
    this.starterAngle = 0;
    this._prevRpm = 0;
    this._torqueRoll = 0;
    this._isolatedPartId = null;

    // Detailmodell zum Preset (assets/models/engines/<id>.glb), wird bei Bedarf nachgeladen
    this.model = null;
    this.tuningKey = ''; // zuletzt angeforderter Umbau
    this.crankDeg = 0;
    this.lastCrankDeg = 0;
    this.home = null;

    this.raycaster = new THREE.Raycaster();
    this.raycaster.layers.enable(SECTION_INTERIOR_LAYER);
    this.pointerDownPos = { x: 0, y: 0 };
    this._onPointerDown = (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    this._onPointerUp = (e) => {
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return; // Drag, not click
      const rect = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(ndc, this.camera);
      const hits = this.raycaster.intersectObjects(this.root.children, true);
      if (hits.length > 0) {
        const hit = hits.find((h) => {
          const part = h.object.userData.sectionSurface ? h.object.parent : h.object;
          if (!isVisibleInTree(h.object, this.root) || !part.userData.label) return false;
          if (this.clipping && !h.object.layers.isEnabled(SECTION_INTERIOR_LAYER) && this.clipPlane.distanceToPoint(h.point) < 0) {
            return false;
          }
          return true;
        });
        if (hit) {
          const d = (hit.object.userData.sectionSurface ? hit.object.parent : hit.object).userData;
          this.onSelectPart({
            partId: d.partId,
            label: d.label,
            workshopGroup: WORKSHOP_GROUP[d.workshopGroup] || d.workshopGroup,
            dims: d.dims || ''
          });
        }
      }
    };
    canvas.addEventListener('pointerdown', this._onPointerDown);
    canvas.addEventListener('pointerup', this._onPointerUp);
  }

  // Einfaches Lichtstudio als Reflexionsumgebung, sonst wirken Metallteile schwarz
  _createEnvironment() {
    const studio = new THREE.Scene();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const add = (color, intensity, pos, size, side = THREE.FrontSide) => {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...pos);
      mesh.scale.set(...size);
      studio.add(mesh);
    };
    add(0x64748b, 0.55, [0, 0, 0], [20, 12, 20], THREE.BackSide);
    add(0xffffff, 9, [0, 5.6, 0], [9, 0.2, 6]);
    add(0xffffff, 5, [-9.4, 1, 3], [0.2, 5, 6]);
    add(0xdbeafe, 4, [4, 1, 9.4], [6, 4, 0.2]);
    add(0xfed7aa, 3, [9.4, 0, -4], [0.2, 4, 5]);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const target = pmrem.fromScene(studio, 0.03);
    pmrem.dispose();
    disposeObjectTree(studio);
    return target;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width));
    const h = Math.max(120, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.renderer.getPixelRatio() !== dpr) this.renderer.setPixelRatio(dpr);
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  }

  resetView() {
    const home = this.sectionActive && this.model.sectionProfile.normal ? this._sectionHome() || this.home : this.home;
    if (home) {
      this.camera.position.copy(home.position);
      this.controls.target.copy(home.target);
    } else {
      this.camera.position.set(5.6, 3.8, 6.2);
      this.controls.target.set(0, 0.9, 0);
    }
    this.controls.update();
  }

  _sectionHome() {
    const box = new THREE.Box3();
    for (const { cap } of this.model.section.faces) {
      if (cap.visible && isVisibleInTree(cap, this.root)) box.expandByObject(cap);
    }
    if (box.isEmpty()) return null;

    const { normal } = this.model.sectionProfile;
    const direction = normal.x ? new THREE.Vector3(-1, 0.22, 0.31)
      : normal.y ? new THREE.Vector3(-0.25, 1, 0.34)
      : new THREE.Vector3(-0.48, 0.29, 1);
    direction.normalize();
    const right = new THREE.Vector3().crossVectors(this.camera.up, direction).normalize();
    const up = new THREE.Vector3().crossVectors(direction, right);
    const size = box.getSize(new THREE.Vector3());
    const target = box.getCenter(new THREE.Vector3());
    const extent = ({ x, y, z }) => (Math.abs(x) * size.x + Math.abs(y) * size.y + Math.abs(z) * size.z) * 0.5;
    const vertical = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const horizontal = vertical * this.camera.aspect;
    const distance = Math.max(2.2, extent(direction) + 1.32 * Math.max(extent(right) / horizontal, extent(up) / vertical));
    return { target, position: target.clone().addScaledVector(direction, distance) };
  }

  setExplode(val) {
    this.explode = Math.max(0, Math.min(1, Number(val) || 0));
  }

  setAutoRotate(enabled) {
    this.autoRotate = Boolean(enabled);
    if (this.controls) {
      this.controls.autoRotate = this.autoRotate;
      this.controls.autoRotateSpeed = 1.6;
    }
  }

  setTransparent(flag) {
    this.transparent = Boolean(flag);
    if (this.model) this.model.setTransparent(this.transparent && !this.sectionActive);
    if (!this.mats) return;
    this.mats.block.opacity = this.transparent ? 0.30 : 0.96;
    this.mats.block.depthWrite = !this.transparent;
    this.mats.head.opacity = this.transparent ? 0.34 : 0.96;
    this.mats.head.depthWrite = !this.transparent;
    this.mats.liner.opacity = this.transparent ? 0.38 : 0.94;
    this.mats.liner.depthWrite = !this.transparent;
  }

  _disposeMats() {
    if (!this.mats) return;
    for (const mat of Object.values(this.mats)) {
      if (mat && typeof mat.dispose === 'function') mat.dispose();
    }
    this.mats = null;
  }

  _signature(physics) {
    const p = physics.preset;
    const hw = physics.hw || {};
    const engine = [p.id, p.type, p.cylinders, p.boreMm, p.strokeMm, p.rodLengthMm, p.bankAngleDeg];
    // Das GLB-Detailmodell zeigt Umbauten selbst (_updateTuning), nur die prozedurale Ansicht baut bei Architektur-/Aufladungswechsel neu
    if (this.model && !this.model.isCustomProcedural) return engine.join('|');
    const isTwin = hw.isTwinTurbo || hw.turboVisualKind === 'twin' || hw.turboVisual === 'twin';
    return [
      ...engine,
      Boolean(p.isTwoStroke) ? '2T' : '4T',
      p.fuelType || '',
      p.isWEngine ? 'W' : (p._uiArch || p.category || ''),
      (p.firingOffsetsDeg || []).join(','),
      (p.crankThrowsDeg || []).join(','),
      hw.hasTurbo ? 'T' : 'N',
      isTwin ? 'twin' : (hw.turboVisualKind || hw.turboVisual || ''),
      hw.hasSuper ? 'S' : '',
      p.aspiration || ''
    ].join('|');
  }

  // Tauscht die prozedurale Ansicht gegen das Detailmodell, sobald es geladen ist
  async _loadModel(id, signature) {
    let gltf = null;
    this.onLoadStatus('Lädt 3D-Modell…');
    try {
      gltf = await loadEngineModel(id);
    } catch (err) {
      console.warn(`[3D] Modell ${id} nicht ladbar, prozedurale Ansicht bleibt aktiv:`, err);
      if (this.engineSignature === signature) this.onLoadStatus('');
      return;
    }
    if (this.disposed || this.engineSignature !== signature) {
      disposeObjectTree(gltf.scene);
      return;
    }
    this.onLoadStatus('');
    const model = new EngineModel(gltf);
    if (this.model) this.model.dispose();
    disposeObjectTree(this.root);
    this._disposeMats();
    this.root.clear();
    this.explodeTargets = [];
    this._isolatedPartId = null;
    this.model = model;
    this.engineSignature = signature.split('|').slice(0, 7).join('|');
    this.tuningKey = '';
    this.crankDeg = this.lastCrankDeg;
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.5;
    const box = new THREE.Box3().setFromObject(model.object);
    const size = box.getSize(new THREE.Vector3());
    const scale = 5.2 / Math.max(size.x, size.y, size.z);
    model.object.scale.setScalar(scale);
    this.root.add(model.object);
    if (this.explode > 0) model.pose(this.crankDeg, { explode: this.explode * 0.7 });
    this._syncSection();
    this._frameModel();
    this.resetView();
  }

  // Grundansicht auf das Modell in seinem aktuellen Umbauzustand einstellen
  _frameModel() {
    const box = new THREE.Box3().setFromObject(this.model.object);
    const size = box.getSize(new THREE.Vector3());
    const zoom = Math.max(1, Math.max(size.x, size.y, size.z) / 5.2);
    this.grid.position.y = box.min.y - 0.15;
    const target = box.getCenter(new THREE.Vector3());
    this.home = { target, zoom, position: target.clone().add(new THREE.Vector3(-4.8, 3.3, 5.9).multiplyScalar(zoom)) };
  }

  // Hält das Detailmodell auf dem Stand der Werkstatt
  _updateTuning(physics) {
    const sim = window.EngineSim;
    if (!physics.parts) return;
    if (this.model && this.model.isCustomProcedural) {
      const key = JSON.stringify(physics.parts);
      if (key === this.tuningKey) return;
      const stock = sim.getDefaultPartsForPreset ? sim.getDefaultPartsForPreset(physics.preset) : {};
      const plan = planCustomTuning(physics.preset, physics.parts, stock);
      this.tuningKey = key;
      try {
        this.model.pose(this.crankDeg);
        this.model.applyTuning({ plan, kits: [], units: {}, filter: null });
        this.model.appliedParts = { ...physics.parts };
        if (this._isolatedPartId) this.isolatePart(this._isolatedPartId);
      } catch (err) {
        console.warn('[3D] Custom-Umbau nicht darstellbar:', err);
      }
      this.onLoadStatus('');
      return;
    }
    const stockPreset = sim.PRESETS.find((x) => x.id === physics.preset.id);
    if (!stockPreset) return;
    const key = JSON.stringify(physics.parts);
    if (key === this.tuningKey) return;
    const stock = sim.getDefaultPartsForPreset(stockPreset);
    // Verglichen wird mit dem Stand am Modell: ein noch ladender Umbau zählt nicht als eingebaut
    const before = this.model.appliedParts || stock;
    const parts = { ...physics.parts };
    const changed = Object.keys(parts).filter((slot) => parts[slot] !== before[slot]);
    this.tuningKey = key;
    this._applyTuning(stockPreset.id, planTuning(stockPreset.id, parts, stock), parts, !this.model.appliedParts, changed);
  }

  async _applyTuning(id, plan, parts, first, changed) {
    const model = this.model;
    const request = (this.tuningRequest = (this.tuningRequest || 0) + 1);
    const current = () => !this.disposed && this.model === model && this.tuningRequest === request;
    const visual = JSON.stringify([plan.kits, plan.carb, plan.carbCount, plan.filter, plan.finish, plan.tints, plan.tintOptions, plan.hide, plan.boltOns]);
    if (visual !== (model.tuning || JSON.stringify([[], null, 1, null, null, [], {}, [], []]))) {
      if (!isStockPlan(plan)) this.onLoadStatus('Lädt Umbauteile…');
      try {
        const tuning = await loadTuning(id, plan, this._loadGlb || loadGlb);
        if (!current()) {
          for (const kit of tuning.kits || []) disposeObjectTree(kit);
          for (const unit of Object.values(tuning.units || {})) disposeObjectTree(unit);
          if (tuning.filter) disposeObjectTree(tuning.filter);
          return;
        }
        model.pose(this.crankDeg);
        model.applyTuning(tuning);
        model.tuning = visual;
        if (this._isolatedPartId) this.isolatePart(this._isolatedPartId);
        this._lookAt(changed, first);
      } catch (err) {
        console.warn(`[3D] Umbauteile für ${id} nicht ladbar:`, err);
        if (current()) this.onLoadStatus('⚠️ Umbauteile konnten nicht geladen werden');
        return;
      }
    }
    if (!current()) return;
    model.appliedParts = parts;
    this.onLoadStatus(this._tuningHint(plan));
  }

  _tuningHint(plan) {
    const slots = window.EngineSim.PART_CATEGORIES.flatMap((c) => c.slots);
    const names = (ids) => ids.map((id) => (slots.find((s) => s.slotId === id) || { label: id }).label).join(', ');
    const tinted = plan.tints.filter((slot) => this.model.tinted(slot));
    const missing = [...new Set([...plan.missing, ...plan.tints.filter((slot) => !tinted.includes(slot)), ...(this.model.boltOnMissing || [])])];
    const approx = [...new Set([...plan.approx, ...tinted])];
    const hints = [];
    if (missing.length) hints.push(`Im 3D-Modell nicht dargestellt: ${names(missing)}`);
    if (approx.length) hints.push(`vereinfacht: ${names(approx)}`);
    return hints.join(' • ');
  }

  // Bildausschnitt an den Umbau anpassen und neue Teile ins Bild holen, falls sie auf der abgewandten Seite sitzen
  _lookAt(slots, reset) {
    const before = this.home;
    this._frameModel();
    const offset = this.camera.position.clone().sub(this.controls.target).multiplyScalar(this.home.zoom / before.zoom);
    this.controls.target.add(this.home.target).sub(before.target);
    this.camera.position.copy(this.controls.target).add(offset);
    if (reset) this.resetView();
    const focus = focusPart(slots, this.model.parts.map((p) => p.obj.userData.partId));
    if (!focus) return;
    this.root.updateMatrixWorld(true);
    const { obj } = this.model.parts.find((p) => p.obj.userData.partId === focus);
    const part = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
    const to = cameraFacing(this.camera.position, this.controls.target, part);
    if (to) this.camera.position.set(to.x, to.y, to.z);
  }

  _rebuild(physics) {
    const prevArchKey = this._lastArchKey || '';
    if (this.model) this.model.dispose();
    this.model = null;
    this.tuningKey = '';
    this.crankDeg = physics ? physics.crankAngleDeg || 0 : 0;
    this.lastCrankDeg = this.crankDeg;
    this.onLoadStatus('');
    this.home = null;
    this.grid.position.y = GRID_Y;
    disposeObjectTree(this.root);
    this._disposeMats();
    this.root.clear();
    this.explodeTargets = [];
    this._isolatedPartId = null;

    const p = physics.preset;
    const archKey = `${p.id}|${p.type}|${Boolean(p.isTwoStroke)}|${Boolean(p.isWEngine)}`;
    this._lastArchKey = archKey;

    // Direkt ein vollwertiges, animiertes 3D-EngineModel für jede Bauart (inkl. Motorenbauer & Custom-Motoren) bauen
    const gltf = buildCustomEngineModel(p, physics.parts);
    const model = new EngineModel(gltf);
    model.isCustomProcedural = true;
    this.model = model;
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.5;
    model.setTransparent(this.transparent);

    const box = new THREE.Box3().setFromObject(model.object);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(0.1, size.x, size.y, size.z);
    model.object.scale.setScalar(5.2 / maxDim);
    this.root.add(model.object);
    this._syncSection();
    this._frameModel();

    if (!this._hasPositionedOnce || archKey !== prevArchKey) {
      this.resetView();
      this._hasPositionedOnce = true;
    } else {
      this.controls.update();
    }

    this.engineSignature = this._signature(physics);
    // Werkstatt-Anbauteile/Werkstoffe sofort synchron auf das prozedurale Modell anwenden
    if (physics.parts && window.EngineSim) {
      this._updateTuning(physics);
    }

    if (modelMatches(p.id, physics) && window.location.protocol !== 'file:') {
      this._loadModel(p.id, this.engineSignature);
    } else if (
      window.location.protocol !== 'file:' &&
      model.root &&
      model.root.userData &&
      Array.isArray(model.root.userData.customUnitMounts) &&
      model.root.userData.customUnitMounts.length > 0
    ) {
      this._upgradeCustomUnits(model, physics, this.engineSignature);
    }
  }

  // Lädt echte Blender-Einheiten (units/turbo*.glb) asynchron in Custom-Motoren nach
  async _upgradeCustomUnits(model, physics, signature) {
    const mounts = (model.root && model.root.userData && model.root.userData.customUnitMounts) || [];
    const names = [...new Set(mounts.map((m) => m.unit).filter(Boolean))];
    if (!names.length) return;
    const glbLoader = this._loadGlb || loadGlb;
    const loadedScenes = [];
    const loadedUnits = {};
    try {
      await Promise.all(
        names.map(async (name) => {
          const gltf = await glbLoader(`./assets/models/parts/units/${encodeURIComponent(name)}.glb`);
          loadedScenes.push(gltf.scene);
          loadedUnits[name] = gltf.scene;
        })
      );
      if (this.disposed || this.model !== model || this.engineSignature !== signature) return;
      if (model.stock) model._removeTuning();
      if (model.replaceBaseMounts(loadedUnits)) {
        this.tuningKey = '';
        if (physics.parts && window.EngineSim) {
          this._updateTuning(physics);
        }
        model.pose(this.crankDeg, { explode: this.explode * 0.7 });
        if (this._isolatedPartId) {
          this.isolatePart(this._isolatedPartId);
        }
        this._frameModel();
      }
    } catch (err) {
      console.warn('[3D] GLB-Turbolader-Einheit für Custom-Motor nicht ladbar, prozeduraler Fallback bleibt aktiv:', err);
    } finally {
      for (const sc of loadedScenes) disposeObjectTree(sc);
    }
  }

  render(physics) {
    if (this.disposed) return;
    this.resize();
    const sig = this._signature(physics);
    if (sig !== this.engineSignature) {
      this._rebuild(physics);
    }

    if (this.model) {
      this._updateTuning(physics);
      this._renderModel(physics);
      return;
    }

    this._advanceCrank(physics);
    const a = this.anim;
    const crankRad = (physics.crankAngleDeg * Math.PI) / 180;
    const ts = physics.timeScale || 1.0;

    // Apply exploded view smoothly
    for (const t of this.explodeTargets) {
      t.obj.position.lerpVectors(t.base, t.base.clone().add(t.delta), this.explode);
    }

    // Rotate crankshaft
    if (a.crankGroup) {
      a.crankGroup.rotation.z = -crankRad;
    }

    // Rotate camshafts at 1/2 crankshaft speed (4-stroke)
    if (a.cams && a.cams.length > 0) {
      for (const cam of a.cams) {
        cam.rotation.z = -crankRad * 0.5;
      }
    }

    // Animate reciprocating pistons, rods, valves, flames
    const hideFlames = Boolean(this._isolatedPartId);
    for (const c of a.cylinders) {
      const st = physics.cylinderStates[c.idx];
      const ang = ((physics.crankAngleDeg - c.fireOffsetDeg) * Math.PI) / 180;
      const pinX = Math.sin(ang) * c.crankR;
      const pinY = Math.cos(ang) * c.crankR;
      const pistonY = pinY + Math.sqrt(Math.max(0.01, c.rodLen * c.rodLen - pinX * pinX));

      c.piston.position.set(0, pistonY, 0);
      c.conrod.position.set(pinX, pinY, 0);
      c.conrod.rotation.z = Math.atan2(pinX, pistonY - pinY);

      if (st) {
        if (c.vIn) c.vIn.position.y = c.headY - st.intakeLift * 0.24;
        if (c.vEx) c.vEx.position.y = c.headY - st.exhaustLift * 0.24;
        const opacity = hideFlames ? 0 : Math.min(0.95, st.flameIntensity * 0.92);
        if (c.flameMat) c.flameMat.opacity = opacity;
        if (c.flameDisc) c.flameDisc.visible = !hideFlames && opacity > 0.02;
      } else if (c.flameDisc && hideFlames) {
        c.flameDisc.visible = false;
      }
    }

    // Animate Wankel rotors (3:1 orbital eccentric shaft motion)
    for (const r of a.rotors) {
      const sr = crankRad + r.offsetRad;
      r.mesh.position.set(Math.cos(sr) * r.e, Math.sin(sr) * r.e, r.z);
      r.mesh.rotation.z = sr / 3;
    }

    // Animate turbocharger compressor wheels
    if (a.turboSpinners.length > 0) {
      this.turboSpinAngle += (physics.turboSpool || 0) * 0.65 * ts + 0.01 * (physics.rpm > 100 ? 1 : 0);
      for (const w of a.turboSpinners) {
        w.rotation.x = this.turboSpinAngle;
      }
    }

    // Animate radial propeller
    if (a.propeller) {
      a.propeller.rotation.z = -((this.crankDeg * Math.PI) / 180) * 0.65;
    }

    // Dynamic exhaust header heat glow
    const glow = Math.max(0, Math.min(1, physics.headerGlow || 0));
    if (this.mats) {
      this.mats.exhaust.emissive.setRGB(glow, glow * 0.32, 0.04 * glow);
      this.mats.exhaust.emissiveIntensity = glow * 2.1;
      this.mats.turboHot.emissive.setRGB(glow, glow * 0.28, 0.02 * glow);
      this.mats.turboHot.emissiveIntensity = glow * 2.4;

      // Health damage tinting on block if damage is enabled
      const blkHp = physics.damageEnabled && physics.health ? physics.health.block : 100;
      if (blkHp < 65) {
        this.mats.block.color.setHex(blkHp < 30 ? 0xef4444 : 0xf59e0b);
      } else {
        this.mats.block.color.setHex(0x334155);
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  setClipping(enabled) {
    this.clipping = Boolean(enabled);
    this._syncSection();
    if (this.home && this.model?.sectionProfile?.normal) this.resetView();
  }

  _syncSection() {
    const profile = this.model?.sectionProfile;
    this.sectionActive = Boolean(this.clipping && profile);
    if (this.sectionActive && !this.model.section) {
      this.model.section = addEngineSection(this.model.object, profile);
      this.model.section.explode = this.explode;
    } else if (this.sectionActive && this.model.section && this.model.section.explode !== this.explode) {
      updateEngineSection(this.model.object, profile, this.model.section);
      this.model.section.explode = this.explode;
    }
    for (const { cap } of this.model?.section?.faces || []) {
      cap.visible = this.sectionActive && Boolean(cap.geometry.attributes.position);
    }
    for (const part of profile?.intactParts || []) part.layers.set(this.sectionActive ? SECTION_INTERIOR_LAYER : 0);
    this.setTransparent(this.transparent);
    if (!this.clipPlane) this.clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.15);
    this.renderer.localClippingEnabled = this.clipping;
    this.renderer.clippingPlanes = this.clipping ? [this.clipPlane] : [];
    this._updateClipPlane();
    this.grid.visible = !this.sectionActive;
    this.onSectionMode(this.sectionActive, this.transparent);
  }

  _updateClipPlane() {
    this.clipPlane.normal.set(0, 0, -1);
    this.clipPlane.constant = this.sectionActive ? this.model.sectionProfile.depth : 0.15;
    if (this.sectionActive) {
      const { normal } = this.model.sectionProfile;
      if (normal) this.clipPlane.normal.copy(normal).negate();
      this.model.object.updateWorldMatrix(true, false);
      this.clipPlane.applyMatrix4(this.model.object.matrixWorld);
    }
  }

  _drawModel() {
    this.renderer.render(this.scene, this.camera);
    if (!this.sectionActive) return;

    // Keep the crank drive whole with the depth buffer from the cut housing.
    const { renderer, camera } = this;
    const clipping = renderer.clippingPlanes;
    const autoClear = renderer.autoClear;
    renderer.clippingPlanes = [];
    renderer.autoClear = false;
    camera.layers.set(SECTION_INTERIOR_LAYER);
    try {
      renderer.render(this.scene, camera);
    } finally {
      camera.layers.set(0);
      renderer.autoClear = autoClear;
      renderer.clippingPlanes = clipping;
    }
  }

  _advanceCrank(physics) {
    // Fortlaufender Kurbelwinkel: die Simulation springt nach jedem Arbeitsspiel auf 0 zurück,
    // Teile mit anderer Übersetzung (Nockenwelle, Primärtrieb, Läufer, Propeller) sollen dabei nicht zucken.
    const cycle =
      typeof physics.getCycleDegrees === 'function'
        ? physics.getCycleDegrees()
        : physics.preset && (physics.preset.type === 'rotary' || physics.preset.isTwoStroke)
          ? 360
          : 720;
    const cur = (physics && physics.crankAngleDeg) || 0;
    this.crankDeg += (((cur - this.lastCrankDeg) % cycle) + cycle) % cycle;
    this.lastCrankDeg = cur;
  }

  _renderModel(physics) {
    this._advanceCrank(physics);
    const ts = physics.timeScale || 1;
    const rpm = physics.rpm || 0;
    const redline = (physics.preset && physics.preset.redlineRpm) || 7000;
    const thr = Math.max(0, Math.min(1, physics.effectiveThrottle || 0));
    const boostMax = Math.max(0.5, (physics.hw && physics.hw.hardwareMaxBoostBar) || (physics.preset && physics.preset.maxBoostBar) || 1.2);
    const boostNorm = Math.max(0, Math.min(1, (physics.boostBar || 0) / boostMax));

    this.turboSpinAngle += (physics.turboSpool || 0) * 0.65 * ts + (rpm > 100 ? 0.01 * ts : 0);
    const fanSpeed = physics.ignitionOn ? ((physics.coolantTempC || 88) > 94 ? 0.34 : rpm > 120 ? 0.14 : 0.04) : 0;
    this.fanAngle += fanSpeed * ts;
    const driveSpeed = physics.gear !== 0 && (physics.clutchPedal || 0) < 0.85 ? (rpm / 3000) * 0.16 : 0;
    this.driveAngle += driveSpeed * ts;
    const starter = physics.starterActive ? 1 : 0;
    if (starter) this.starterAngle += 0.38 * ts;

    const exhaustValve = Math.min(1, thr * 0.85 + Math.max(0, (rpm - 3500) / 5000) * 0.4);
    const exhaustFlow = Math.min(1.2, (rpm / Math.max(2000, redline * 0.45)) * (0.35 + thr * 0.85));
    const fuelPressureNorm = physics.ignitionOn ? Math.max(0, Math.min(1, 0.38 + boostNorm * 0.48 + thr * 0.14)) : 0;
    const exhaustFlame = Math.max(physics.exhaustFlame || 0, physics.backfirePulse || 0);

    // Realistisches Drehmoment-Kippmoment & dezente Zündpuls-Mikrovibration
    const dRpm = rpm - (this._prevRpm || rpm);
    this._prevRpm = rpm;
    if (this.explode < 0.02 && !this._isolatedPartId && (rpm > 20 || starter)) {
      const targetRoll = Math.max(-0.045, Math.min(0.045, dRpm * 0.00018 + (thr > 0.1 ? thr * 0.008 : 0)));
      this._torqueRoll += (targetRoll - this._torqueRoll) * 0.16;
      const cyls = Math.max(1, (physics.preset && physics.preset.cylinders) || 4);
      const rough = ((physics.preset && physics.preset.camOverlap) || 0.25) / Math.sqrt(cyls);
      const vib = Math.sin(this.crankDeg * (Math.PI / 180) * Math.max(1, cyls * 0.5)) * (0.0018 + rough * 0.004) * (starter ? 2.4 : 1);
      this.model.object.rotation.x = this._torqueRoll + vib;
    } else {
      this._torqueRoll = 0;
      this.model.object.rotation.x = 0;
    }

    this.model.pose(this.crankDeg, {
      explode: this.explode * 0.7,
      throttle: thr,
      spin: this.turboSpinAngle,
      fanAngle: this.fanAngle,
      driveAngle: this.driveAngle,
      starter,
      starterAngle: this.starterAngle,
      boostNorm,
      bovPulse: Math.max(0, Math.min(1, physics.bovPulse || 0)),
      wastegateOpen: Math.max(0, Math.min(1, physics.wastegateOpen || 0)),
      exhaustValve,
      exhaustFlow,
      fuelPressureNorm
    });
    this.model.setBlockHealth(physics.damageEnabled && physics.health ? physics.health.block : 100);
    this.model.glow(
      physics.cylinderStates,
      physics.headerGlow,
      this.explode < 0.02 && !this._isolatedPartId,
      physics.preset && physics.preset.firingOffsetsDeg,
      exhaustFlame
    );
    if (this.sectionActive) {
      const { section, sectionProfile, object } = this.model;
      if (section.explode !== this.explode) {
        updateEngineSection(object, sectionProfile, section);
        section.explode = this.explode;
      }
      this._updateClipPlane();
    }
    this.controls.update();
    this._drawModel();
  }

  setPartVisibility(partId, visible) {
    const show = Boolean(visible);
    this.root.traverse((obj) => {
      if (obj.isMesh && obj.userData && obj.userData.partId === partId) {
        obj.visible = show;
        if (show) {
          for (let p = obj.parent; p && p !== this.root; p = p.parent) p.visible = true;
        }
      }
    });
  }

  isolatePart(partId) {
    this._isolatedPartId = partId || null;
    this.root.traverse((obj) => {
      if (obj.isMesh && obj.userData && obj.userData.partId) {
        const match = obj.userData.partId === partId;
        obj.visible = match;
        if (match) {
          for (let p = obj.parent; p && p !== this.root; p = p.parent) p.visible = true;
        }
      }
    });
    if (this.anim && this.anim.cylinders) {
      for (const c of this.anim.cylinders) if (c.flameDisc) c.flameDisc.visible = false;
    }
    if (this.model && this.model.flames) {
      for (const f of this.model.flames) f.mesh.visible = false;
    }
  }

  showAllParts() {
    this._isolatedPartId = null;
    if (this.model) this.model.showAll();
    this.root.traverse((obj) => {
      if (!obj.userData.sectionSurface) obj.visible = true;
    });
  }

  dispose() {
    this.disposed = true;
    if (this.canvas) {
      if (this._onPointerDown) this.canvas.removeEventListener('pointerdown', this._onPointerDown);
      if (this._onPointerUp) this.canvas.removeEventListener('pointerup', this._onPointerUp);
    }
    if (this.model) this.model.dispose();
    disposeObjectTree(this.root);
    this._disposeMats();
    if (this.grid) {
      if (this.grid.geometry) this.grid.geometry.dispose();
      if (this.grid.material) {
        const mats = Array.isArray(this.grid.material) ? this.grid.material : [this.grid.material];
        for (const m of mats) m.dispose();
      }
    }
    this.envTarget.dispose();
    this.controls.dispose();
    this.renderer.dispose();
  }
}
