import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { EngineModel, loadEngineModel, loadGlb, modelMatches } from './engine-models.js?v=20261227h';
import { buildCustomEngineModel } from './custom-engine.js?v=20261227h';
import { cameraFacing, focusPart, isStockPlan, loadTuning, planCustomTuning, planTuning } from './tuning-kits.js?v=20261227h';
import { createMaterials, disposeObjectTree } from './materials.js?v=20261227h';
import {
  createPiston,
  createConrod,
  createValve,
  createFlywheel,
  createTurboAssembly,
  createIntercooler,
  createWankelRotorMesh
} from './parts-core.js?v=20261227h';

// Werkstatt-Kategorien (js/parts.js) zu den Baugruppen der prozeduralen Ansicht
const WORKSHOP_GROUP = { block: 'internals', cooling: 'coolingOil', intercooler: 'intercooling' };
const GRID_Y = -1.6;

function isVisibleInTree(obj, stopAt) {
  for (let cur = obj; cur && cur !== stopAt; cur = cur.parent) {
    if (!cur.visible) return false;
  }
  return true;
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
  constructor(canvas, onSelectPart, onLoadStatus) {
    this.canvas = canvas;
    this.onSelectPart = onSelectPart || (() => {});
    this.onLoadStatus = typeof onLoadStatus === 'function' ? onLoadStatus : () => {};
    this.explode = 0;
    this.transparent = true;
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
        const hit = hits.find((h) => isVisibleInTree(h.object, this.root) && h.object.userData && h.object.userData.label);
        if (hit) {
          this.onSelectPart({
            partId: hit.object.userData.partId,
            label: hit.object.userData.label,
            workshopGroup: WORKSHOP_GROUP[hit.object.userData.workshopGroup] || hit.object.userData.workshopGroup,
            dims: hit.object.userData.dims || ''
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
    if (this.home) {
      this.camera.position.copy(this.home.position);
      this.controls.target.copy(this.home.target);
    } else {
      this.camera.position.set(5.6, 3.8, 6.2);
      this.controls.target.set(0, 0.9, 0);
    }
    this.controls.update();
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
    if (this.model) this.model.setTransparent(this.transparent);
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
    model.setTransparent(this.transparent);

    const box = new THREE.Box3().setFromObject(model.object);
    const size = box.getSize(new THREE.Vector3());
    const scale = 5.2 / Math.max(size.x, size.y, size.z);
    model.object.scale.setScalar(scale);
    this.root.add(model.object);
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
        model.pose(this.crankDeg);
        this._frameModel();
      }
    } catch (err) {
      console.warn('[3D] GLB-Turbolader-Einheit für Custom-Motor nicht ladbar, prozeduraler Fallback bleibt aktiv:', err);
    } finally {
      for (const sc of loadedScenes) disposeObjectTree(sc);
    }
  }

  _buildReciprocating(p, hw, boreR, crankR, rodLen, pistonH, isDiesel, isTwoStroke, addExplode) {
    const mats = this.mats;
    const isW = Boolean(p.isWEngine || p.category === 'W-Motor' || p._uiArch === 'w');
    const isV = p.type === 'v';
    const isBoxer = p.type === 'boxer';
    const cyls = p.cylinders;
    const halfBankRad = ((isBoxer ? 180 : p.bankAngleDeg || 90) * 0.5 * Math.PI) / 180;
    const spacing = boreR * 2.38;

    const crankGroup = new THREE.Group();
    this.root.add(crankGroup);
    this.anim.crankGroup = crankGroup;

    // Determine bank count & z-offset per cylinder
    const isMultiBank = isV || isBoxer || isW;
    const perBank = isMultiBank ? Math.ceil(cyls / 2) : cyls;
    const bankOf = [];
    for (let i = 0; i < cyls; i++) {
      if (!isMultiBank) bankOf.push(0);
      else if (Array.isArray(p.bankIndices) && p.bankIndices[i] !== undefined) bankOf.push(p.bankIndices[i] ? 1 : 0);
      else bankOf.push(i < perBank ? 0 : 1);
    }
    const bankMaxCount = isMultiBank
      ? Math.max(bankOf.filter((b) => b === 0).length, bankOf.filter((b) => b === 1).length, 1)
      : cyls;
    const totalLen = (bankMaxCount - 1) * spacing;

    // Main crankshaft spine
    const shaftGeo = new THREE.CylinderGeometry(crankR * 0.34, crankR * 0.34, totalLen + spacing * 1.35, 20);
    shaftGeo.rotateX(Math.PI / 2);
    const shaft = new THREE.Mesh(shaftGeo, mats.journal);
    crankGroup.add(shaft);

    // Flywheel on rear (+Z), front pulley on (-Z)
    const fw = createFlywheel(Math.max(0.55, crankR * 2.2), mats);
    fw.position.z = totalLen * 0.5 + spacing * 0.62;
    crankGroup.add(fw);
    addExplode(fw, 0, 0, 1.4);

    const pulley = new THREE.Mesh(new THREE.CylinderGeometry(crankR * 1.1, crankR * 1.1, 0.16, 20), mats.flywheel);
    pulley.rotation.x = Math.PI / 2;
    pulley.position.z = -totalLen * 0.5 - spacing * 0.58;
    crankGroup.add(tagGroup(pulley, 'pulley', 'Riemenscheibe', 'block'));

    const blockGroup = new THREE.Group();
    const headGroup = new THREE.Group();
    const exhaustGroup = new THREE.Group();
    const intakeGroup = new THREE.Group();
    this.root.add(blockGroup, headGroup, exhaustGroup, intakeGroup);

    const blockH = crankR * 2.0 + rodLen + pistonH * 0.5;
    const blockLen = totalLen + boreR * 2.6;
    const oilPan = new THREE.Mesh(new THREE.BoxGeometry(boreR * (isMultiBank ? 4.2 : 2.6), crankR * 1.0, blockLen), mats.oilPan);
    oilPan.position.y = -crankR * 1.25;
    this.root.add(tagGroup(oilPan, 'oil_pan', 'Ölwanne & Ölpumpe', 'cooling'));
    addExplode(oilPan, 0, -1.6, 0);

    const blockBoxH = isBoxer ? boreR * 2.2 : blockH * 0.68;
    const blockBox = new THREE.Mesh(new THREE.BoxGeometry(boreR * (isMultiBank ? 3.4 : 2.3), blockBoxH, blockLen), mats.block);
    blockBox.position.y = isBoxer ? 0 : blockBoxH * 0.5;
    blockGroup.add(tagGroup(blockBox, 'block', 'Motorblock', 'block', `${cyls}-Zyl • ${p.boreMm}×${p.strokeMm} mm`));
    addExplode(blockGroup, 0, 0.25, 0);

    const headY = crankR + rodLen + pistonH * 0.68;
    const cycleDeg = isTwoStroke ? 360 : 720;
    const bankToWorld = (lx, ly, bz, bAng) =>
      new THREE.Vector3(
        lx * Math.cos(bAng) + ly * Math.sin(bAng),
        -lx * Math.sin(bAng) + ly * Math.cos(bAng),
        bz
      );
    const plenumY = isBoxer ? boreR * 2.2 : headY * Math.cos(halfBankRad) + boreR * 1.55;
    const exColX = isBoxer ? headY + boreR * 0.45 : headY * Math.sin(halfBankRad) + boreR * 2.05;
    const exColY = isBoxer ? -boreR * 2.1 : headY * Math.cos(halfBankRad) - boreR * 0.85;
    const bankPosCounter = [0, 0];

    // Build each cylinder
    for (let i = 0; i < cyls; i++) {
      const bankIdx = bankOf[i];
      const bankPosIdx = isMultiBank ? bankPosCounter[bankIdx]++ : i;
      const z = bankPosIdx * spacing - totalLen * 0.5 + (bankIdx === 1 ? spacing * 0.16 : 0);

      let bankAngle = 0;
      if (isW) {
        const sub = bankPosIdx % 2 === 0 ? -0.18 : 0.18;
        bankAngle = (bankIdx === 0 ? -halfBankRad : halfBankRad) + sub;
      } else if (isV || isBoxer) {
        bankAngle = bankIdx === 0 ? -halfBankRad : halfBankRad;
      }

      // Align crank pin & piston phase with physics.js (TDC at crankAngleDeg === fireOffsetDeg)
      const fireOffsetDeg =
        Array.isArray(p.firingOffsetsDeg) && p.firingOffsetsDeg[i] !== undefined
          ? p.firingOffsetsDeg[i]
          : (i * cycleDeg) / cyls;
      const pinAngleRad = bankAngle - (fireOffsetDeg * Math.PI) / 180;

      // Crank web + counterweight on crankshaft group
      const webGeo = new THREE.BoxGeometry(crankR * 0.72, crankR * 1.45, 0.09);
      const web = new THREE.Mesh(webGeo, mats.crank);
      web.position.set(Math.sin(pinAngleRad) * crankR * 0.36, Math.cos(pinAngleRad) * crankR * 0.36, z);
      web.rotation.z = -pinAngleRad;
      crankGroup.add(web);

      const pinGeo = new THREE.CylinderGeometry(crankR * 0.26, crankR * 0.26, 0.16, 12);
      pinGeo.rotateX(Math.PI / 2);
      const pin = new THREE.Mesh(pinGeo, mats.journal);
      pin.position.set(Math.sin(pinAngleRad) * crankR, Math.cos(pinAngleRad) * crankR, z);
      crankGroup.add(pin);

      // Bank container rotated by bankAngle around Z
      const bankPivot = new THREE.Group();
      bankPivot.position.set(0, 0, z);
      bankPivot.rotation.z = -bankAngle;
      this.root.add(bankPivot);

      // Cylinder liner (transparent)
      const linerGeo = new THREE.CylinderGeometry(boreR, boreR, crankR * 2.1 + pistonH * 0.9, 20, 1, true);
      const liner = new THREE.Mesh(linerGeo, mats.liner);
      liner.position.y = rodLen + pistonH * 0.35;
      bankPivot.add(tagGroup(liner, 'block', 'Zylinderlaufbuchse', 'block'));

      // Piston
      const piston = createPiston(boreR, pistonH, isDiesel, mats);
      bankPivot.add(piston);

      // Conrod
      const conrod = createConrod(rodLen, boreR, mats);
      bankPivot.add(conrod);

      // Combustion flame glow disc inside chamber
      const flameMat = mats.flame.clone();
      const flameDisc = new THREE.Mesh(new THREE.CylinderGeometry(boreR * 0.88, boreR * 0.88, 0.14, 16), flameMat);
      flameDisc.position.y = headY - 0.14;
      bankPivot.add(flameDisc);

      // Intake & Exhaust valves (4-stroke)
      let vIn = null, vEx = null;
      if (!isTwoStroke) {
        const inSide = isMultiBank ? (bankIdx === 0 ? 1 : -1) : -1;
        vIn = createValve(boreR, true, mats);
        vIn.position.set(inSide * boreR * 0.36, headY, 0);
        vEx = createValve(boreR, false, mats);
        vEx.position.set(-inSide * boreR * 0.36, headY, 0);
        bankPivot.add(vIn, vEx);
      }

      // Spark plug / diesel injector
      const plug = new THREE.Mesh(new THREE.CylinderGeometry(boreR * 0.10, boreR * 0.10, boreR * 1.15, 8), mats.spark);
      plug.position.set(0, headY + boreR * 0.48, 0);
      bankPivot.add(tagGroup(plug, 'spark', isDiesel ? 'Injektor / Düse' : 'Zündkerze & Spule', 'ignition'));

      // Exhaust & intake runner tubes (bank-aware, without rotation.y = Math.PI mirroring)
      if (isMultiBank) {
        const inSign = bankIdx === 0 ? 1 : -1;
        const exSign = -inSign;
        const exPort = bankToWorld(exSign * boreR * 0.9, headY, z, bankAngle);
        const exMid = bankToWorld(exSign * boreR * 1.85, headY - 0.12, z, bankAngle);
        const exEnd = new THREE.Vector3(exSign * exColX, exColY, 0);
        const runner = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([exPort, exMid, exEnd]), 12, boreR * 0.24, 8, false), mats.exhaust);
        exhaustGroup.add(runner);

        const inPort = bankToWorld(inSign * boreR * 0.9, headY, z, bankAngle);
        const inMid = bankToWorld(inSign * boreR * 1.45, headY + 0.22, z, bankAngle);
        const inEnd = new THREE.Vector3(-inSign * boreR * 0.32, plenumY, z * 0.72);
        const inRunner = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([inPort, inMid, inEnd]), 10, boreR * 0.22, 8, false), mats.intakeMetal);
        intakeGroup.add(inRunner);
      } else {
        const runnerCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(boreR * 0.9, headY, z),
          new THREE.Vector3(boreR * 2.1, headY + 0.15, z),
          new THREE.Vector3(boreR * 2.55, headY - 0.55, 0)
        ]);
        const runner = new THREE.Mesh(new THREE.TubeGeometry(runnerCurve, 12, boreR * 0.24, 8, false), mats.exhaust);
        exhaustGroup.add(runner);

        const inCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-boreR * 0.9, headY, z),
          new THREE.Vector3(-boreR * 1.9, headY + 0.28, z),
          new THREE.Vector3(-boreR * 2.25, headY + 0.5, 0)
        ]);
        const inRunner = new THREE.Mesh(new THREE.TubeGeometry(inCurve, 10, boreR * 0.22, 8, false), mats.intakeMetal);
        intakeGroup.add(inRunner);
      }

      this.anim.cylinders.push({
        idx: i,
        piston,
        conrod,
        vIn,
        vEx,
        flameDisc,
        flameMat,
        crankR,
        rodLen,
        headY,
        bankAngle,
        fireOffsetDeg
      });
    }

    tagGroup(crankGroup, 'crankshaft', 'Kurbelwelle & Gegengewichte', 'block', `Hub ${p.strokeMm} mm`);

    // Cylinder head + copper gasket + valve cover + rotating camshafts & timing belt (separate per bank on V/Boxer/W)
    const bankAngles = isMultiBank ? [-halfBankRad, halfBankRad] : [0];
    const headW = boreR * (isW ? 2.85 : 2.35);
    for (const bAng of bankAngles) {
      const bankHead = new THREE.Group();
      bankHead.rotation.z = -bAng;

      const headMesh = new THREE.Mesh(new THREE.BoxGeometry(headW, boreR * 0.85, blockLen), mats.head);
      headMesh.position.y = headY + boreR * 0.42;
      bankHead.add(tagGroup(headMesh, 'head', 'Zylinderkopf', 'block'));

      const gasket = new THREE.Mesh(new THREE.BoxGeometry(headW + 0.03, 0.04, blockLen + 0.02), mats.gasket);
      gasket.position.y = headY;
      bankHead.add(tagGroup(gasket, 'head', 'Zylinderkopfdichtung', 'block'));

      if (!isTwoStroke) {
        const camGroup = new THREE.Group();
        for (const cx of [-boreR * 0.36, boreR * 0.36]) {
          const cam = new THREE.Group();
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(boreR * 0.11, boreR * 0.11, blockLen * 0.96, 12), mats.journal);
          bar.rotation.x = Math.PI / 2;
          cam.add(bar);
          const spr = new THREE.Mesh(new THREE.CylinderGeometry(boreR * 0.42, boreR * 0.42, 0.09, 18), mats.brass);
          spr.rotation.x = Math.PI / 2;
          spr.position.z = -totalLen * 0.5 - spacing * 0.56;
          cam.add(spr);
          cam.position.set(cx, headY + boreR * 0.86, 0);
          camGroup.add(cam);
          this.anim.cams.push(cam);
        }
        const beltLen = headY + boreR * 0.86;
        const belt = new THREE.Mesh(new THREE.BoxGeometry(0.14, beltLen, 0.08), mats.oilPan);
        belt.position.set(0, beltLen * 0.5, -totalLen * 0.5 - spacing * 0.56);
        bankHead.add(tagGroup(belt, 'timing_belt', 'Steuerkette / Zahnriemen', 'block'));
        bankHead.add(tagGroup(camGroup, 'camshaft', 'Nockenwellen (½ KW-Drehzahl)', 'block'));
      }

      const cover = new THREE.Mesh(new THREE.BoxGeometry(headW * 0.82, boreR * 0.55, blockLen * 0.96), mats.valveCover);
      cover.position.y = headY + boreR * 1.25;
      bankHead.add(tagGroup(cover, 'valve_cover', 'Ventildeckel', 'block'));
      headGroup.add(bankHead);
      if (isMultiBank) {
        addExplode(bankHead, Math.sin(bAng) * 1.45, Math.cos(bAng) * 1.45, 0);
      }
    }
    if (!isMultiBank) {
      addExplode(headGroup, 0, 1.55, 0);
    }

    // Exhaust collector + downpipe + muffler
    if (isMultiBank) {
      for (const sgn of [-1, 1]) {
        const downpipeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sgn * exColX, exColY, 0),
          new THREE.Vector3(sgn * (exColX + 0.1), Math.min(exColY - 0.35, -0.45), totalLen * 0.25),
          new THREE.Vector3(sgn * (exColX + 0.1), -0.85, totalLen * 0.8 + 1.1)
        ]);
        exhaustGroup.add(new THREE.Mesh(new THREE.TubeGeometry(downpipeCurve, 14, boreR * 0.26, 10, false), mats.exhaust));
        const muffler = new THREE.Mesh(new THREE.CylinderGeometry(boreR * 0.48, boreR * 0.48, 1.25, 16), mats.turboCold);
        muffler.rotation.x = Math.PI / 2;
        muffler.position.set(sgn * (exColX + 0.1), -0.85, totalLen * 0.8 + 1.6);
        exhaustGroup.add(muffler);
      }
      tagGroup(exhaustGroup, 'exhaust', 'Fächerkrümmer, Downpipe & ESD', 'exhaust');
      addExplode(exhaustGroup, 0, -1.2, 0.8);
    } else {
      const downpipeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(boreR * 2.55, headY - 0.55, 0),
        new THREE.Vector3(boreR * 2.65, -0.45, totalLen * 0.25),
        new THREE.Vector3(boreR * 2.65, -0.85, totalLen * 0.8 + 1.1)
      ]);
      const dpMesh = new THREE.Mesh(new THREE.TubeGeometry(downpipeCurve, 14, boreR * 0.26, 10, false), mats.exhaust);
      exhaustGroup.add(dpMesh);
      const muffler = new THREE.Mesh(new THREE.CylinderGeometry(boreR * 0.52, boreR * 0.52, 1.25, 16), mats.turboCold);
      muffler.rotation.x = Math.PI / 2;
      muffler.position.set(boreR * 2.65, -0.85, totalLen * 0.8 + 1.6);
      exhaustGroup.add(muffler);
      tagGroup(exhaustGroup, 'exhaust', 'Fächerkrümmer, Downpipe & ESD', 'exhaust');
      addExplode(exhaustGroup, 1.65, 0, 0);
    }

    // Intake plenum + fuel rail
    const plenum = new THREE.Mesh(new THREE.CylinderGeometry(boreR * 0.55, boreR * 0.55, blockLen * 0.92, 16), mats.intake);
    plenum.rotation.x = Math.PI / 2;
    plenum.position.set(isMultiBank ? 0 : -boreR * 2.25, isMultiBank ? plenumY : headY + 0.52, 0);
    intakeGroup.add(plenum);
    tagGroup(intakeGroup, 'intake', 'Ansaugbrücke & Luftfilter', 'intake');

    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, blockLen * 0.9, 10), mats.fuelRail);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(isMultiBank ? 0 : -boreR * 1.25, isMultiBank ? plenumY - 0.32 : headY + 0.55, 0);
    intakeGroup.add(tagGroup(rail, 'fuel_rail', 'Einspritzleiste / Fuel-Rail', 'fuel'));
    addExplode(intakeGroup, isMultiBank ? 0 : -1.65, isMultiBank ? 1.65 : 0, 0);

    // Supercharger blower housing on top of intake/valley if installed
    if (hw.hasSuper) {
      const sc = new THREE.Mesh(new THREE.BoxGeometry(boreR * 1.6, boreR * 0.9, blockLen * 0.65), mats.turboCold);
      sc.position.set(0, (isMultiBank ? plenumY + boreR * 0.95 : headY + boreR * 1.95), 0);
      this.root.add(tagGroup(sc, 'supercharger', 'Kompressor / Blower', 'supercharger'));
      addExplode(sc, 0, 2.3, 0);
    }

    // Turbocharger + Intercooler if installed
    const isTwinTurbo = Boolean(hw.isTwinTurbo || hw.turboVisualKind === 'twin' || hw.turboVisual === 'twin');
    if (hw.hasTurbo) {
      const turbo = createTurboAssembly(Math.max(0.55, boreR * 1.25), isTwinTurbo, mats);
      turbo.group.position.set(isMultiBank ? exColX + boreR * 0.3 : boreR * 2.85, isMultiBank ? exColY : headY - 0.55, 0);
      this.root.add(turbo.group);
      addExplode(turbo.group, 2.3, 0.2, 0);
      this.anim.turboSpinners = turbo.spinners;

      const ic = createIntercooler(Math.max(0.75, boreR * 1.65), mats);
      ic.position.set(0, -crankR * 0.85, -totalLen * 0.5 - 1.45);
      this.root.add(ic);
      addExplode(ic, 0, -0.35, -1.4);
    }
  }

  _buildWankel(p, hw, boreR, S, addExplode) {
    const mats = this.mats;
    const R = Math.max(0.95, boreR * 2.1);
    const e = R * 0.145;
    const width = 0.72;
    const rotorCount = Math.max(1, p.cylinders || 2);
    const spacing = width * 1.28;

    const housingGroup = new THREE.Group();
    this.root.add(housingGroup);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, rotorCount * spacing + 1.2, 16), mats.journal);
    shaft.rotation.x = Math.PI / 2;
    this.root.add(tagGroup(shaft, 'crankshaft', 'Exzenterwelle', 'block'));

    const fw = createFlywheel(R * 0.82, mats);
    fw.position.z = rotorCount * spacing * 0.5 + 0.55;
    this.root.add(fw);
    addExplode(fw, 0, 0, 1.2);

    for (let i = 0; i < rotorCount; i++) {
      const z = (i - (rotorCount - 1) * 0.5) * spacing;
      // Epitrochoid housing ring
      const hMesh = new THREE.Mesh(new THREE.TorusGeometry(R * 1.02, 0.16, 12, 48), mats.block);
      hMesh.scale.set(1.16, 0.94, 1.4);
      hMesh.position.z = z;
      housingGroup.add(hMesh);

      const rotor = createWankelRotorMesh(R, width * 0.86, mats);
      rotor.position.z = z;
      this.root.add(rotor);
      this.anim.rotors.push({ mesh: rotor, e, z, offsetRad: (i * 2 * Math.PI) / rotorCount });
    }
    tagGroup(housingGroup, 'rotary_housing', 'Trochoid-Gehäuse & Seitenteile', 'block');

    if (hw.hasTurbo) {
      const isTwinTurbo = Boolean(hw.isTwinTurbo || hw.turboVisualKind === 'twin' || hw.turboVisual === 'twin');
      const turbo = createTurboAssembly(R * 0.55, isTwinTurbo, mats);
      turbo.group.position.set(R * 1.65, 0, 0);
      this.root.add(turbo.group);
      addExplode(turbo.group, 1.4, 0, 0);
      this.anim.turboSpinners = turbo.spinners;
    }
  }

  _buildRadial(p, _hw, boreR, crankR, rodLen, pistonH, isDiesel, addExplode) {
    const mats = this.mats;
    const count = p.cylinders;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(crankR + 0.42, crankR + 0.42, 0.95, 24), mats.block);
    hub.rotation.x = Math.PI / 2;
    this.root.add(tagGroup(hub, 'block', 'Sternmotor-Kurbelgehäuse', 'block'));

    const ring = new THREE.Mesh(new THREE.TorusGeometry(crankR + rodLen + 0.55, 0.16, 10, 36), mats.exhaust);
    ring.position.z = -0.58;
    this.root.add(tagGroup(ring, 'exhaust', 'Abgas-Sammelring', 'exhaust'));
    addExplode(ring, 0, 0, -1.2);

    // Spinning front propeller
    const prop = new THREE.Group();
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, (crankR + rodLen) * 1.45, 0.06), mats.propeller);
      const a = (b * 2 * Math.PI) / 3;
      blade.position.set(Math.sin(a) * (crankR + rodLen) * 0.72, Math.cos(a) * (crankR + rodLen) * 0.72, 0);
      blade.rotation.z = -a;
      blade.rotation.y = 0.28;
      prop.add(blade);
    }
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.68, 16), mats.journal);
    spinner.rotation.x = Math.PI / 2;
    prop.add(spinner);
    prop.position.z = 0.98;
    this.root.add(tagGroup(prop, 'propeller', 'Flugmotor-Propeller', 'drivetrain'));
    addExplode(prop, 0, 0, 1.5);
    this.anim.propeller = prop;

    for (let i = 0; i < count; i++) {
      const bankAngle = (i * 2 * Math.PI) / count;
      const piv = new THREE.Group();
      piv.rotation.z = -bankAngle;
      this.root.add(piv);

      const liner = new THREE.Mesh(new THREE.CylinderGeometry(boreR, boreR, crankR * 2.0 + pistonH, 16, 1, true), mats.liner);
      liner.position.y = rodLen + pistonH * 0.3;
      piv.add(tagGroup(liner, 'block', 'Zylinderlaufbuchse', 'block'));

      const piston = createPiston(boreR, pistonH, isDiesel, mats);
      const conrod = createConrod(rodLen, boreR, mats);
      const flameMat = mats.flame.clone();
      const flameDisc = new THREE.Mesh(new THREE.CylinderGeometry(boreR * 0.85, boreR * 0.85, 0.12, 12), flameMat);
      flameDisc.position.y = crankR + rodLen + pistonH * 0.55;
      piv.add(piston, conrod, flameDisc);

      const fireOffsetDeg =
        Array.isArray(p.firingOffsetsDeg) && p.firingOffsetsDeg[i] !== undefined
          ? p.firingOffsetsDeg[i]
          : (i * 720) / count;
      this.anim.cylinders.push({
        idx: i,
        piston,
        conrod,
        vIn: null,
        vEx: null,
        flameDisc,
        flameMat,
        crankR,
        rodLen,
        headY: crankR + rodLen + pistonH * 0.65,
        bankAngle,
        fireOffsetDeg
      });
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
    if (!this.clipPlane) {
      this.clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.15);
    }
    this.renderer.localClippingEnabled = Boolean(enabled);
    this.renderer.clippingPlanes = enabled ? [this.clipPlane] : [];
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
      this.model.object.rotation.z = this._torqueRoll + vib;
    } else {
      this._torqueRoll = 0;
      this.model.object.rotation.z = 0;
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
    this.model.glow(
      physics.cylinderStates,
      physics.headerGlow,
      this.explode < 0.02 && !this._isolatedPartId,
      physics.preset && physics.preset.firingOffsetsDeg,
      exhaustFlame
    );
    this.model.setBlockHealth(physics.damageEnabled && physics.health ? physics.health.block : 100);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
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
      obj.visible = true;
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
