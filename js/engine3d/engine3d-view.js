import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { createMaterials, disposeObjectTree } from './materials.js?v=20261224d';
import {
  createPiston,
  createConrod,
  createValve,
  createFlywheel,
  createTurboAssembly,
  createIntercooler,
  createWankelRotorMesh
} from './parts-core.js?v=20261224d';

function tagGroup(obj, partId, label, group, dims = '') {
  obj.name = partId;
  obj.userData.partId = partId;
  obj.userData.label = label;
  obj.userData.workshopGroup = group;
  obj.userData.dims = dims;
  obj.traverse((ch) => {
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

    const grid = new THREE.GridHelper(18, 18, 0x334155, 0x1e293b);
    grid.position.y = -1.6;
    this.scene.add(grid);

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.mats = null;
    this.anim = null;
    this.explodeTargets = [];
    this.turboSpinAngle = 0;

    // High-detail Blender GLB support for i4-sport (202 animated parts from #28!)
    this.gltfLoader = new GLTFLoader();
    this.r4GlbPromise = null;
    this.activeGlb = null; // { scene, mixer, duration, explodeEntries, blockMats }

    this.raycaster = new THREE.Raycaster();
    this.pointerDownPos = { x: 0, y: 0 };
    canvas.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointerup', (e) => {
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
        const hit = hits.find((h) => h.object.userData && h.object.userData.label);
        if (hit) {
          this.onSelectPart({
            partId: hit.object.userData.partId,
            label: hit.object.userData.label,
            workshopGroup: hit.object.userData.workshopGroup,
            dims: hit.object.userData.dims || ''
          });
        }
      }
    });
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width));
    const h = Math.max(120, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  }

  resetView() {
    this.camera.position.set(5.6, 3.8, 6.2);
    this.controls.target.set(0, 0.9, 0);
    this.controls.update();
  }

  setExplode(val) {
    this.explode = Math.max(0, Math.min(1, Number(val) || 0));
  }

  setTransparent(flag) {
    this.transparent = Boolean(flag);
    if (this.activeGlb && this.activeGlb.blockMats) {
      for (const m of this.activeGlb.blockMats) {
        m.transparent = this.transparent;
        m.opacity = this.transparent ? 0.28 : 1.0;
        m.depthWrite = !this.transparent;
        m.needsUpdate = true;
      }
    }
    if (!this.mats) return;
    this.mats.block.opacity = this.transparent ? 0.30 : 0.96;
    this.mats.block.depthWrite = !this.transparent;
    this.mats.head.opacity = this.transparent ? 0.34 : 0.96;
    this.mats.head.depthWrite = !this.transparent;
    this.mats.liner.opacity = this.transparent ? 0.38 : 0.94;
    this.mats.liner.depthWrite = !this.transparent;
  }

  _signature(physics) {
    const p = physics.preset;
    const hw = physics.hw || {};
    return [
      p.id,
      p.type,
      p.cylinders,
      p.boreMm,
      p.strokeMm,
      p.rodLengthMm,
      p.bankAngleDeg,
      hw.hasTurbo ? 'T' : 'N',
      hw.turboVisualKind || '',
      hw.hasSuper ? 'S' : '',
      physics.parts ? physics.parts.intercooler : ''
    ].join('|');
  }

  _loadR4Glb(onStatus) {
    if (this.r4GlbPromise) return this.r4GlbPromise;
    if (typeof onStatus === 'function') onStatus('Lädt 3D-Modell (10,3 MB)…');
    this.r4GlbPromise = this.gltfLoader.loadAsync('./assets/models/engine-r4.glb').then((gltf) => {
      if (typeof onStatus === 'function') onStatus('');
      return gltf;
    }).catch((err) => {
      console.warn('[3D] engine-r4.glb load failed, falling back to procedural:', err);
      if (typeof onStatus === 'function') onStatus('');
      this.r4GlbPromise = null;
      return null;
    });
    return this.r4GlbPromise;
  }

  _activateR4Glb(gltf) {
    if (!gltf || this.disposed) return;
    disposeObjectTree(this.root);
    this.root.clear();
    this.explodeTargets = [];

    const sceneObj = gltf.scene.clone(true);
    sceneObj.scale.setScalar(5.5);

    const explodeEntries = [];
    const blockMats = [];
    const exhaustMats = [];
    // Map English & German GLB group names to real PART_CATEGORIES IDs (fixes #28!)
    const groupMap = {
      block: 'internals',
      cranktrain: 'internals',
      kurbeltrieb: 'internals',
      motorblock: 'internals',
      head: 'internals',
      zylinderkopf: 'internals',
      valvetrain: 'internals',
      ventiltrieb: 'internals',
      timing: 'internals',
      steuertrieb: 'internals',
      intake: 'intake',
      ansaugung: 'intake',
      exhaust: 'exhaust',
      abgas: 'exhaust',
      abgasanlage: 'exhaust',
      turbo: 'turbo',
      fuel: 'fuel',
      kraftstoff: 'fuel',
      einspritzung: 'fuel',
      ignition: 'ignition',
      zuendung: 'ignition',
      zündung: 'ignition',
      cooling: 'coolingOil',
      kuehlung: 'coolingOil',
      kühlung: 'coolingOil',
      oel: 'coolingOil',
      öl: 'coolingOil',
      drivetrain: 'drivetrain',
      antrieb: 'drivetrain',
      getriebe: 'drivetrain'
    };

    sceneObj.traverse((obj) => {
      if (obj.userData) {
        const gKey = String(obj.userData.group || obj.userData.workshopGroup || '').trim().toLowerCase();
        if (gKey) {
          obj.userData.workshopGroup = groupMap[gKey] || 'internals';
        }
        if (Array.isArray(obj.userData.explode) && obj.userData.explode.length === 3) {
          explodeEntries.push({
            obj,
            base: obj.position.clone(),
            vec: new THREE.Vector3(
              Number(obj.userData.explode[0]) || 0,
              Number(obj.userData.explode[1]) || 0,
              Number(obj.userData.explode[2]) || 0
            )
          });
        }
      }
      if (obj.isMesh && obj.material) {
        const nm = (obj.name || '').toLowerCase();
        const isHousing =
          nm.includes('block') || nm.includes('cylinder_head') || nm.includes('oil_pan') || nm.includes('valve_cover');
        if (isHousing) {
          obj.material = obj.material.clone();
          blockMats.push(obj.material);
        }
        if (nm.includes('exhaust') || nm.includes('manifold') || nm.includes('header') || nm.includes('kruemmer') || nm.includes('krümmer')) {
          obj.material = obj.material.clone();
          exhaustMats.push(obj.material);
        }
      }
    });
    this._glbExhaustMats = exhaustMats;

    // Fallback radial explode vectors for meshes if GLTF extras omitted explode arrays
    if (explodeEntries.length === 0) {
      const box = new THREE.Box3().setFromObject(sceneObj);
      const center = box.getCenter(new THREE.Vector3());
      const tmpPos = new THREE.Vector3();
      sceneObj.traverse((obj) => {
        if (obj.isMesh) {
          obj.getWorldPosition(tmpPos);
          const dir = tmpPos.sub(center);
          if (dir.lengthSq() > 0.0001) {
            dir.normalize().multiplyScalar(0.65);
            explodeEntries.push({ obj, base: obj.position.clone(), vec: dir });
          }
        }
      });
    }

    this.root.add(sceneObj);

    const clip = gltf.animations && gltf.animations[0];
    const animNames = new Set();
    if (clip && clip.tracks) {
      for (const tr of clip.tracks) {
        const nodeName = (tr.name || '').split('.')[0];
        if (nodeName) animNames.add(nodeName);
      }
    }
    for (const entry of explodeEntries) {
      entry.isAnimated = animNames.has(entry.obj.name);
    }
    const mixer = clip ? new THREE.AnimationMixer(sceneObj) : null;
    if (mixer && clip) {
      mixer.clipAction(clip).play();
    }

    this.activeGlb = {
      scene: sceneObj,
      mixer,
      duration: clip ? clip.duration : 1,
      explodeEntries,
      blockMats
    };
    this.setTransparent(this.transparent);

    const box = new THREE.Box3().setFromObject(sceneObj);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(2.5, size.x, size.y, size.z);
    this.controls.target.copy(center);
    this.camera.position.set(center.x + maxDim * 1.05, center.y + maxDim * 0.55, center.z + maxDim * 1.25);
    this.controls.update();
  }

  _rebuild(physics) {
    this.activeGlb = null;
    disposeObjectTree(this.root);
    this.root.clear();
    this.explodeTargets = [];
    this.mats = createMaterials();
    this.setTransparent(this.transparent);

    const p = physics.preset;
    const hw = physics.hw || {};
    const isDiesel = p.fuelType === 'diesel';
    const isTwoStroke = Boolean(p.isTwoStroke);

    // Load the 202-part NA Blender GLB model for stock i4-sport (only when no Turbo/Supercharger is bolted on — fixes #28!)
    if (p.id === 'i4-sport' && !hw.hasTurbo && !hw.hasSuper && window.location && window.location.protocol !== 'file:') {
      const targetSig = this._signature(physics);
      this._loadR4Glb(this.onLoadStatus).then((gltf) => {
        if (gltf && this.engineSignature === targetSig && !this.disposed) {
          this._activateR4Glb(gltf);
        }
      });
    }

    // Normalize mm to 3D scene units (approx 100 mm = 1.0 unit)
    const S = 0.01;
    const boreR = Math.max(0.22, p.boreMm * 0.5 * S);
    const crankR = Math.max(0.18, p.strokeMm * 0.5 * S);
    const rodLen = Math.max(crankR * 1.45, p.rodLengthMm * S);
    const pistonH = boreR * 1.1;

    this.anim = {
      type: p.type,
      crankGroup: null,
      cylinders: [],
      rotors: [],
      cams: [],
      turboSpinners: [],
      propeller: null
    };

    const addExplode = (obj, dx, dy, dz) => {
      this.explodeTargets.push({
        obj,
        base: obj.position.clone(),
        delta: new THREE.Vector3(dx, dy, dz)
      });
    };

    if (p.type === 'rotary') {
      this._buildWankel(p, hw, boreR, S, addExplode);
    } else if (p.type === 'radial') {
      this._buildRadial(p, hw, boreR, crankR, rodLen, pistonH, isDiesel, addExplode);
    } else {
      this._buildReciprocating(p, hw, boreR, crankR, rodLen, pistonH, isDiesel, isTwoStroke, addExplode);
    }

    // Center camera nicely around bounding box
    const box = new THREE.Box3().setFromObject(this.root);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(2.5, size.x, size.y, size.z);
    this.controls.target.copy(center);
    if (!this._hasPositionedOnce) {
      this.camera.position.set(center.x + maxDim * 1.1, center.y + maxDim * 0.65, center.z + maxDim * 1.25);
      this._hasPositionedOnce = true;
    }
    this.controls.update();
    this.engineSignature = this._signature(physics);
  }

  _buildReciprocating(p, hw, boreR, crankR, rodLen, pistonH, isDiesel, isTwoStroke, addExplode) {
    const mats = this.mats;
    const isW = p.category === 'W-Motor';
    const isV = p.type === 'v';
    const isBoxer = p.type === 'boxer';
    const cyls = p.cylinders;
    const halfBankRad = ((isBoxer ? 180 : p.bankAngleDeg || 90) * 0.5 * Math.PI) / 180;
    const spacing = boreR * 2.38;

    const crankGroup = new THREE.Group();
    tagGroup(crankGroup, 'crankshaft', 'Kurbelwelle & Gegengewichte', 'block', `Hub ${p.strokeMm} mm`);
    this.root.add(crankGroup);
    this.anim.crankGroup = crankGroup;

    // Determine bank count & z-offset per cylinder
    const isMultiBank = isV || isBoxer || isW;
    const perBank = isMultiBank ? Math.ceil(cyls / 2) : cyls;
    const totalLen = (perBank - 1) * spacing;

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

    const blockBox = new THREE.Mesh(new THREE.BoxGeometry(boreR * (isMultiBank ? 3.4 : 2.3), blockH * 0.68, blockLen), mats.block);
    blockBox.position.y = blockH * 0.34;
    blockGroup.add(tagGroup(blockBox, 'block', 'Motorblock', 'block', `${cyls}-Zyl • ${p.boreMm}×${p.strokeMm} mm`));
    addExplode(blockGroup, 0, 0.25, 0);

    const headY = crankR + rodLen + pistonH * 0.68;

    // Build each cylinder
    for (let i = 0; i < cyls; i++) {
      const bankIdx = isMultiBank ? (i < perBank ? 0 : 1) : 0;
      const bankPosIdx = isMultiBank ? (bankIdx === 0 ? i : i - perBank) : i;
      const z = bankPosIdx * spacing - totalLen * 0.5 + (bankIdx === 1 ? spacing * 0.16 : 0);

      let bankAngle = 0;
      if (isW) {
        const sub = i % 2 === 0 ? -0.18 : 0.18;
        bankAngle = (bankIdx === 0 ? -halfBankRad : halfBankRad) + sub;
      } else if (isV || isBoxer) {
        bankAngle = bankIdx === 0 ? -halfBankRad : halfBankRad;
      }

      // Use firingOffsetsDeg (accurate for Inline R4/R6/V8 crossplane/flatplane!)
      const throwDeg = p.crankThrowsDeg && p.crankThrowsDeg[i] !== undefined
        ? p.crankThrowsDeg[i]
        : (p.firingOffsetsDeg[i] || 0);
      const throwRad = (throwDeg * Math.PI) / 180;

      // Crank web + counterweight on crankshaft group
      const webGeo = new THREE.BoxGeometry(crankR * 0.72, crankR * 1.45, 0.09);
      const web = new THREE.Mesh(webGeo, mats.crank);
      web.position.set(Math.sin(throwRad) * crankR * 0.36, Math.cos(throwRad) * crankR * 0.36, z);
      web.rotation.z = -throwRad;
      crankGroup.add(web);

      const pinGeo = new THREE.CylinderGeometry(crankR * 0.26, crankR * 0.26, 0.16, 12);
      pinGeo.rotateX(Math.PI / 2);
      const pin = new THREE.Mesh(pinGeo, mats.journal);
      pin.position.set(Math.sin(throwRad) * crankR, Math.cos(throwRad) * crankR, z);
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
      bankPivot.add(liner);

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
        vIn = createValve(boreR, true, mats);
        vIn.position.set(-boreR * 0.36, headY, 0);
        vEx = createValve(boreR, false, mats);
        vEx.position.set(boreR * 0.36, headY, 0);
        bankPivot.add(vIn, vEx);
      }

      // Spark plug / diesel injector
      const plug = new THREE.Mesh(new THREE.CylinderGeometry(boreR * 0.10, boreR * 0.10, boreR * 1.15, 8), mats.spark);
      plug.position.set(0, headY + boreR * 0.48, 0);
      bankPivot.add(tagGroup(plug, 'spark', isDiesel ? 'Injektor / Düse' : 'Zündkerze & Spule', 'ignition'));

      // Exhaust header runner tube
      const runnerCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(boreR * 0.9, headY, z),
        new THREE.Vector3(boreR * 2.1, headY + 0.15, z),
        new THREE.Vector3(boreR * 2.55, headY - 0.55, 0)
      ]);
      const runner = new THREE.Mesh(new THREE.TubeGeometry(runnerCurve, 12, boreR * 0.24, 8, false), mats.exhaust);
      if (bankIdx === 1) runner.rotation.y = Math.PI;
      exhaustGroup.add(runner);

      // Intake runner tube
      const inCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-boreR * 0.9, headY, z),
        new THREE.Vector3(-boreR * 1.9, headY + 0.28, z),
        new THREE.Vector3(-boreR * 2.25, headY + 0.5, 0)
      ]);
      const inRunner = new THREE.Mesh(new THREE.TubeGeometry(inCurve, 10, boreR * 0.22, 8, false), mats.intakeMetal);
      if (bankIdx === 1) inRunner.rotation.y = Math.PI;
      intakeGroup.add(inRunner);

      this.anim.cylinders.push({
        idx: i,
        piston,
        conrod,
        vIn,
        vEx,
        flameMat,
        crankR,
        rodLen,
        throwDeg,
        headY,
        bankAngle,
        fireOffset: p.firingOffsetsDeg[i] || 0
      });
    }

    // Cylinder head + copper gasket + valve cover + rotating camshafts & timing belt (Issue #31)
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(boreR * (isMultiBank ? 3.5 : 2.35), boreR * 0.85, blockLen), mats.head);
    headMesh.position.y = headY + boreR * 0.42;
    headGroup.add(tagGroup(headMesh, 'head', 'Zylinderkopf', 'block'));

    const gasket = new THREE.Mesh(new THREE.BoxGeometry(boreR * (isMultiBank ? 3.52 : 2.38), 0.04, blockLen + 0.02), mats.gasket);
    gasket.position.y = headY;
    headGroup.add(gasket);

    // Overhead camshafts (rotate at 1/2 crankshaft speed on 4-stroke)
    if (!isTwoStroke) {
      const camGroup = new THREE.Group();
      const camOffsets = isMultiBank ? [-boreR * 0.9, boreR * 0.9] : [-boreR * 0.36, boreR * 0.36];
      for (const cx of camOffsets) {
        const cam = new THREE.Group();
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(boreR * 0.11, boreR * 0.11, blockLen * 0.96, 12), mats.journal);
        bar.rotation.x = Math.PI / 2;
        cam.add(bar);
        // Cam sprocket wheel on front
        const spr = new THREE.Mesh(new THREE.CylinderGeometry(boreR * 0.42, boreR * 0.42, 0.09, 18), mats.brass);
        spr.rotation.x = Math.PI / 2;
        spr.position.z = -totalLen * 0.5 - spacing * 0.56;
        cam.add(spr);
        cam.position.set(cx, headY + boreR * 0.86, 0);
        camGroup.add(cam);
        this.anim.cams.push(cam);
      }
      // Timing belt/chain strip connecting crank pulley to cam sprockets
      const beltLen = headY + boreR * 0.86;
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.14, beltLen, 0.08), mats.oilPan);
      belt.position.set(0, beltLen * 0.5, -totalLen * 0.5 - spacing * 0.56);
      headGroup.add(tagGroup(belt, 'timing_belt', 'Steuerkette / Zahnriemen', 'block'));
      headGroup.add(tagGroup(camGroup, 'camshaft', 'Nockenwellen (½ KW-Drehzahl)', 'block'));
    }

    const cover = new THREE.Mesh(new THREE.BoxGeometry(boreR * (isMultiBank ? 2.8 : 1.9), boreR * 0.55, blockLen * 0.96), mats.valveCover);
    cover.position.y = headY + boreR * 1.25;
    headGroup.add(tagGroup(cover, 'valve_cover', 'Ventildeckel', 'block'));
    addExplode(headGroup, 0, 1.55, 0);

    // Exhaust collector + downpipe + muffler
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

    // Intake plenum + fuel rail
    const plenum = new THREE.Mesh(new THREE.CylinderGeometry(boreR * 0.55, boreR * 0.55, blockLen * 0.92, 16), mats.intake);
    plenum.rotation.x = Math.PI / 2;
    plenum.position.set(-boreR * 2.25, headY + 0.52, 0);
    intakeGroup.add(plenum);

    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, blockLen * 0.9, 10), mats.fuelRail);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(-boreR * 1.25, headY + 0.55, 0);
    intakeGroup.add(tagGroup(rail, 'fuel_rail', 'Einspritzleiste / Fuel-Rail', 'fuel'));
    tagGroup(intakeGroup, 'intake', 'Ansaugbrücke & Luftfilter', 'intake');
    addExplode(intakeGroup, -1.65, 0, 0);

    // Supercharger blower housing on top of intake/valley if installed
    if (hw.hasSuper) {
      const sc = new THREE.Mesh(new THREE.BoxGeometry(boreR * 1.6, boreR * 0.9, blockLen * 0.65), mats.turboCold);
      sc.position.set(0, headY + boreR * 1.95, 0);
      this.root.add(tagGroup(sc, 'supercharger', 'Kompressor / Blower', 'supercharger'));
      addExplode(sc, 0, 2.3, 0);
    }

    // Turbocharger + Intercooler if installed
    if (hw.hasTurbo) {
      const turbo = createTurboAssembly(Math.max(0.55, boreR * 1.25), hw.turboVisualKind === 'twin', mats);
      turbo.group.position.set(boreR * 2.85, headY - 0.55, 0);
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
    tagGroup(housingGroup, 'rotary_housing', 'Trochoid-Gehäuse & Seitenteile', 'block');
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

    if (hw.hasTurbo) {
      const turbo = createTurboAssembly(R * 0.55, hw.turboVisualKind === 'twin', mats);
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
      piv.add(liner);

      const piston = createPiston(boreR, pistonH, isDiesel, mats);
      const conrod = createConrod(rodLen, boreR, mats);
      const flameMat = mats.flame.clone();
      const flameDisc = new THREE.Mesh(new THREE.CylinderGeometry(boreR * 0.85, boreR * 0.85, 0.12, 12), flameMat);
      flameDisc.position.y = crankR + rodLen + pistonH * 0.55;
      piv.add(piston, conrod, flameDisc);

      this.anim.cylinders.push({
        idx: i,
        piston,
        conrod,
        vIn: null,
        vEx: null,
        flameMat,
        crankR,
        rodLen,
        throwDeg: (bankAngle * 180) / Math.PI,
        headY: crankR + rodLen + pistonH * 0.65,
        bankAngle,
        fireOffset: p.firingOffsetsDeg[i] || 0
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

    // High-detail 202-part GLB animation path for i4-sport
    if (this.activeGlb) {
      const g = this.activeGlb;
      if (g.mixer) {
        const cyclePos = (((physics.crankAngleDeg % 720) + 720) % 720) / 720;
        g.mixer.setTime(cyclePos * g.duration);
      }
      for (const e of g.explodeEntries) {
        if (!e.isAnimated) e.obj.position.copy(e.base);
        if (this.explode > 0.001) {
          e.obj.position.addScaledVector(e.vec, this.explode * 0.45);
        }
      }
      // Exhaust glow & block health tint on GLB model too (fixes #28!)
      const egt = physics.exhaustTempC || 200;
      if (this._glbExhaustMats && this._glbExhaustMats.length) {
        const glow = Math.max(0, Math.min(1, (egt - 520) / 420));
        for (const m of this._glbExhaustMats) {
          if (m.emissive) {
            m.emissive.setRGB(glow * 0.9, glow * 0.25, glow * 0.04);
            m.emissiveIntensity = glow * 1.4;
          }
        }
      }
      if (g.blockMats && g.blockMats.length) {
        const blkHp = physics.damageEnabled && physics.health ? physics.health.block : 100;
        if (blkHp < 65) {
          const tint = blkHp < 30 ? 0xef4444 : 0xf59e0b;
          for (const m of g.blockMats) {
            if (m.emissive) {
              m.emissive.setHex(tint);
              m.emissiveIntensity = blkHp < 30 ? 0.32 : 0.18;
            }
          }
        } else {
          for (const m of g.blockMats) {
            if (m.emissive) m.emissiveIntensity = 0;
          }
        }
      }
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      return;
    }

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
    for (const c of a.cylinders) {
      const st = physics.cylinderStates[c.idx];
      const ang = ((physics.crankAngleDeg - c.throwDeg) * Math.PI) / 180;
      const pinX = Math.sin(ang) * c.crankR;
      const pinY = Math.cos(ang) * c.crankR;
      const pistonY = pinY + Math.sqrt(Math.max(0.01, c.rodLen * c.rodLen - pinX * pinX));

      c.piston.position.set(0, pistonY, 0);
      c.conrod.position.set(pinX, pinY, 0);
      c.conrod.rotation.z = Math.atan2(pinX, pistonY - pinY);

      if (st) {
        if (c.vIn) c.vIn.position.y = c.headY - st.intakeLift * 0.24;
        if (c.vEx) c.vEx.position.y = c.headY - st.exhaustLift * 0.24;
        if (c.flameMat) c.flameMat.opacity = Math.min(0.95, st.flameIntensity * 0.92);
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
      a.propeller.rotation.z = -crankRad * 0.65;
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

  setPartVisibility(partId, visible) {
    this.root.traverse((obj) => {
      if (obj.userData && obj.userData.partId === partId) {
        obj.visible = Boolean(visible);
      }
    });
  }

  isolatePart(partId) {
    this.root.traverse((obj) => {
      if (obj.isMesh && obj.userData && obj.userData.partId) {
        obj.visible = obj.userData.partId === partId;
      }
    });
  }

  showAllParts() {
    this.root.traverse((obj) => {
      obj.visible = true;
    });
  }

  dispose() {
    this.disposed = true;
    disposeObjectTree(this.root);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
