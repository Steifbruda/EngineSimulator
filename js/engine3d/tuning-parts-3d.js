import * as THREE from '../vendor/three/three.module.min.js';

function tagPart(obj, partId, label, workshopGroup, dims = '') {
  obj.name = partId;
  obj.userData.partId = partId;
  obj.userData.label = label;
  obj.userData.workshopGroup = workshopGroup;
  obj.userData.dims = dims;
  obj.traverse((ch) => {
    ch.userData.partId = partId;
    ch.userData.label = label;
    ch.userData.workshopGroup = workshopGroup;
    ch.userData.dims = dims;
  });
  return obj;
}

function createTuningMaterials() {
  return {
    castIronHot: new THREE.MeshStandardMaterial({
      color: 0x4b4642,
      metalness: 0.72,
      roughness: 0.62,
      emissive: 0x000000,
      emissiveIntensity: 0
    }),
    polishedAlu: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.92,
      roughness: 0.16
    }),
    brushedAlu: new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.84,
      roughness: 0.28
    }),
    billetRed: new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      metalness: 0.78,
      roughness: 0.24
    }),
    billetBlue: new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      metalness: 0.80,
      roughness: 0.22
    }),
    billetGold: new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.88,
      roughness: 0.24
    }),
    siliconeBlue: new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      metalness: 0.08,
      roughness: 0.48
    }),
    beltRubber: new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.05,
      roughness: 0.9
    }),
    carbon: new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      metalness: 0.42,
      roughness: 0.34
    }),
    titanium: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.92,
      roughness: 0.22,
      emissive: 0x000000,
      emissiveIntensity: 0
    }),
    braided: new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.85,
      roughness: 0.44
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xeab308,
      metalness: 0.9,
      roughness: 0.25
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.68,
      roughness: 0.44
    }),
    filterRed: new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      metalness: 0.12,
      roughness: 0.85
    }),
    nosBottle: new THREE.MeshPhysicalMaterial({
      color: 0x0369a1,
      metalness: 0.72,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12
    })
  };
}

function getPartBox(model, regex) {
  if (!model || !model.parts) return null;
  const box = new THREE.Box3();
  let found = false;
  for (const part of model.parts) {
    const id = String(part.obj.userData.partId || part.obj.name || '');
    if (regex.test(id)) {
      part.obj.updateWorldMatrix(true, false);
      const b = new THREE.Box3().setFromObject(part.obj);
      if (!b.isEmpty()) {
        box.union(b);
        found = true;
      }
    }
  }
  return found ? box : null;
}

function setModelPartsVisible(model, regex, visible) {
  if (!model || !model.parts) return;
  for (const part of model.parts) {
    const id = String(part.obj.userData.partId || part.obj.name || '');
    if (regex.test(id)) part.obj.visible = visible;
  }
}

function createPipeTube(points, radius, mat, radialSegs = 12) {
  const vecs = points.map((p) => (p instanceof THREE.Vector3 ? p : new THREE.Vector3(p[0], p[1], p[2])));
  const curve = new THREE.CatmullRomCurve3(vecs);
  const geo = new THREE.TubeGeometry(curve, Math.max(16, vecs.length * 8), radius, radialSegs, false);
  return new THREE.Mesh(geo, mat);
}

function createCoupler(pos, dir, radius, length, mat, clampMat) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 16), mat);
  g.add(body);
  for (const sy of [-0.36, 0.36]) {
    const clamp = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.04, radius * 0.08, 8, 18), clampMat);
    clamp.rotation.x = Math.PI / 2;
    clamp.position.y = sy * length;
    g.add(clamp);
  }
  g.position.copy(pos);
  if (dir) {
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  }
  return g;
}

function createImpeller(radius, blades, mat) {
  const g = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.32, radius * 0.55, 14), mat);
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  const bladeGeo = new THREE.BoxGeometry(radius * 0.13, radius * 0.7, radius * 0.22);
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2;
    const b = new THREE.Mesh(bladeGeo, mat);
    b.position.set(Math.cos(a) * radius * 0.42, Math.sin(a) * radius * 0.42, 0);
    b.rotation.z = a + 0.4;
    b.rotation.y = 0.38;
    g.add(b);
  }
  return g;
}

function createSingleTurbo(scale, mats, label, dims) {
  const g = new THREE.Group();
  const spinners = [];

  // Cast-iron turbine scroll (hot side, -Z facing exhaust manifold)
  const turbScroll = new THREE.Mesh(new THREE.TorusGeometry(scale * 0.44, scale * 0.21, 16, 28), mats.castIronHot);
  turbScroll.position.x = -scale * 0.28;
  turbScroll.rotation.y = Math.PI / 2;
  g.add(turbScroll);

  // V-Band flange + cast turbine inlet flange
  const vBand = new THREE.Mesh(new THREE.TorusGeometry(scale * 0.28, scale * 0.045, 8, 20), mats.polishedAlu);
  vBand.position.set(-scale * 0.54, 0, 0);
  vBand.rotation.y = Math.PI / 2;
  const flange = new THREE.Mesh(new THREE.BoxGeometry(scale * 0.12, scale * 0.36, scale * 0.42), mats.castIronHot);
  flange.position.set(-scale * 0.28, scale * 0.44, 0);
  g.add(vBand, flange);

  // Center CHRA bearing housing + braided oil feed line
  const chra = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.22, scale * 0.22, scale * 0.40, 16), mats.darkMetal);
  chra.rotation.z = Math.PI / 2;
  g.add(chra);

  // Polished aluminum compressor scroll (cold side)
  const compScroll = new THREE.Mesh(new THREE.TorusGeometry(scale * 0.48, scale * 0.23, 16, 28), mats.polishedAlu);
  compScroll.position.x = scale * 0.28;
  compScroll.rotation.y = Math.PI / 2;
  g.add(compScroll);

  // Open bellmouth inlet + spinning impeller wheel
  const inlet = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.30, scale * 0.27, scale * 0.30, 20, 1, true), mats.polishedAlu);
  inlet.rotation.z = Math.PI / 2;
  inlet.position.set(scale * 0.48, 0, 0);
  const wheel = createImpeller(scale * 0.26, 9, mats.polishedAlu);
  wheel.position.set(scale * 0.50, 0, 0);
  wheel.rotation.y = Math.PI / 2;
  spinners.push(wheel);
  g.add(inlet, wheel);

  // Compact conical velocity stack / filter attached directly onto bellmouth
  const filter = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.26, scale * 0.34, scale * 0.42, 18), mats.filterRed);
  filter.rotation.z = Math.PI / 2;
  filter.position.set(scale * 0.80, 0, 0);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.25, scale * 0.26, scale * 0.06, 18), mats.carbon);
  cap.rotation.z = Math.PI / 2;
  cap.position.set(scale * 1.03, 0, 0);
  g.add(filter, cap);

  // Compressor discharge outlet horn (pointing up/forward for clean charge pipe)
  const outlet = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.16, scale * 0.19, scale * 0.36, 14), mats.polishedAlu);
  outlet.position.set(scale * 0.28, scale * 0.52, scale * 0.14);
  g.add(outlet);

  tagPart(g, 'tuning_turbo', label, 'turbo', dims);
  return { group: g, spinners, outletLocal: new THREE.Vector3(scale * 0.28, scale * 0.70, scale * 0.14) };
}

function createWastegateCompact(scale, mats, isDual) {
  const g = new THREE.Group();
  const makeOne = (ox) => {
    const wg = new THREE.Group();
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.09, scale * 0.10, scale * 0.22, 12), mats.titanium);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.16, scale * 0.18, scale * 0.16, 16), mats.titanium);
    body.position.y = scale * 0.16;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.12, scale * 0.18, scale * 0.18, 16), mats.billetRed);
    cap.position.y = scale * 0.32;
    const screamer = createPipeTube([[0, scale * 0.14, -scale * 0.12], [0, -scale * 0.32, -scale * 0.22], [0, -scale * 0.72, -scale * 0.18]], scale * 0.06, mats.titanium, 10);
    wg.add(pipe, body, cap, screamer);
    wg.position.x = ox;
    return wg;
  };
  if (isDual) g.add(makeOne(-scale * 0.22), makeOne(scale * 0.22));
  else g.add(makeOne(0));
  tagPart(g, 'tuning_wastegate', isDual ? 'Dual 50mm Wastegates (ALS)' : 'Externes 44mm Wastegate (Screamer)', 'turbo', 'Ladedruckregelung');
  return g;
}

function createBovCompact(scale, mats, isFlutter) {
  const g = new THREE.Group();
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.10, scale * 0.12, scale * 0.10, 14), mats.polishedAlu);
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(scale * 0.14, scale * 0.17, scale * 0.22, 16),
    isFlutter ? mats.carbon : mats.billetBlue
  );
  body.position.y = scale * 0.15;
  g.add(flange, body);
  if (!isFlutter) {
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.13, scale * 0.07, scale * 0.12, 14), mats.polishedAlu);
    horn.position.set(scale * 0.15, scale * 0.15, 0);
    horn.rotation.z = -Math.PI / 2;
    g.add(horn);
  }
  tagPart(g, 'tuning_bov', isFlutter ? 'BOV-Delete (Compressor Flutter)' : 'Offenes Blow-Off Ventil (Psshhh)', 'turbo', isFlutter ? 'Stututu' : 'Abblasventil');
  return g;
}

function createMountedSupercharger(scPos, crankCenter, lengthX, widthZ, mats, kind, label) {
  const g = new THREE.Group();
  const spinners = [];
  const isBlower = kind === 'blower';

  const caseW = Math.max(0.45, widthZ * 0.72);
  const caseH = isBlower ? 0.42 : 0.30;
  const caseL = Math.max(0.65, lengthX * 0.56);

  // Solid lower intake adapter plenum that sits FLUSH onto the valve cover!
  const plenum = new THREE.Mesh(new THREE.BoxGeometry(caseL * 0.96, 0.28, caseW * 0.92), mats.darkMetal);
  plenum.position.set(scPos.x, scPos.y - caseH * 0.5 - 0.10, scPos.z);
  g.add(plenum);

  // Ribbed billet supercharger housing
  const housing = new THREE.Mesh(new THREE.BoxGeometry(caseL, caseH, caseW), isBlower ? mats.polishedAlu : mats.brushedAlu);
  housing.position.copy(scPos);
  g.add(housing);
  for (let i = -2; i <= 2; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(caseL * 0.96, 0.025, caseW + 0.04), mats.darkMetal);
    rib.position.set(scPos.x, scPos.y + i * (caseH * 0.18), scPos.z);
    g.add(rib);
  }

  // Front drive snout aligned directly above crank pulley X!
  const frontX = crankCenter ? crankCenter.x : scPos.x - caseL * 0.65;
  const snoutLen = Math.max(0.25, Math.abs(scPos.x - caseL * 0.48 - frontX));
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, snoutLen, 16), mats.polishedAlu);
  snout.rotation.z = Math.PI / 2;
  snout.position.set(scPos.x - caseL * 0.48 - snoutLen * 0.5, scPos.y, scPos.z);
  g.add(snout);

  // Gold anodized drive pulley directly aligned with crank pulley
  const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.10, 20), mats.billetGold);
  pulley.rotation.z = Math.PI / 2;
  pulley.position.set(frontX, scPos.y, scPos.z);
  spinners.push(pulley);
  g.add(pulley);

  // Real serpentine drive belt wrapping down to crankshaft pulley!
  if (crankCenter) {
    const rTop = 0.165;
    const rBot = 0.19;
    const beltL = createPipeTube([
      [frontX, scPos.y, scPos.z + rTop],
      [frontX, (scPos.y + crankCenter.y) * 0.5, (scPos.z + crankCenter.z) * 0.5 + 0.18],
      [frontX, crankCenter.y, crankCenter.z + rBot]
    ], 0.028, mats.beltRubber, 8);
    const beltR = createPipeTube([
      [frontX, scPos.y, scPos.z - rTop],
      [frontX, (scPos.y + crankCenter.y) * 0.5, (scPos.z + crankCenter.z) * 0.5 - 0.18],
      [frontX, crankCenter.y, crankCenter.z - rBot]
    ], 0.028, mats.beltRubber, 8);
    g.add(beltL, beltR);
  }

  // Optional 14-71 Bugcatcher Scoop with 3 red throttle butterflies
  if (isBlower) {
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(caseL * 0.78, 0.28, caseW * 0.80), mats.polishedAlu);
    scoop.position.set(scPos.x - caseL * 0.05, scPos.y + caseH * 0.82, scPos.z);
    g.add(scoop);
    for (const bz of [-0.24, 0, 0.24]) {
      const bf = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.025, 14), mats.billetRed);
      bf.rotation.z = Math.PI / 2;
      bf.position.set(scPos.x - caseL * 0.44, scPos.y + caseH * 0.82, scPos.z + bz * caseW);
      g.add(bf);
    }
  }

  tagPart(g, 'tuning_supercharger', label, 'supercharger', 'Riemengetriebener Lader');
  return { group: g, spinners };
}

function createIntercoolerUnit(w, h, d, mats, hasWmi, label) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.BoxGeometry(d, h, w), mats.brushedAlu);
  g.add(core);
  for (let i = 0; i < 8; i++) {
    const y = -h * 0.42 + (i / 7) * h * 0.84;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(d + 0.03, h * 0.038, w * 0.96), mats.darkMetal);
    fin.position.y = y;
    g.add(fin);
  }
  for (const sz of [-1, 1]) {
    const tank = new THREE.Mesh(new THREE.BoxGeometry(d * 1.25, h * 1.02, w * 0.14), mats.polishedAlu);
    tank.position.z = sz * (w * 0.54);
    g.add(tank);
  }
  if (hasWmi) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.20, 10), mats.billetBlue);
    nozzle.position.set(0.08, h * 0.55, w * 0.40);
    g.add(nozzle);
  }
  tagPart(g, 'tuning_intercooler', label, 'intercooling', hasWmi ? 'W2A + Wasser-Methanol' : 'Ladeluftkühlung');
  return g;
}

/**
 * Exact anchor-based 3D tuning parts builder for ALL 63 GLB engines.
 * Uses real GLB mesh bounding boxes so NOTHING floats or disconnects!
 */
export function buildTuningPartsOverlay(physics, model, modelBox, modelHasTurbo, modelHasSuper, addExplode) {
  const overlay = new THREE.Group();
  overlay.name = 'tuningPartsOverlay';
  const mats = createTuningMaterials();
  const spinners = [];

  const p = physics.preset;
  const hw = physics.hw || {};
  const parts = physics.parts || {};
  const find = (slot, id) => (window.EngineSim && window.EngineSim.findPartOption ? window.EngineSim.findPartOption(slot, id) : null);

  // Measure REAL GLB part anchors (after scaling!)
  const boxExh = getPartBox(model, /^exhaust_manifold/);
  const boxDown = getPartBox(model, /^downpipe|^catalyst/);
  const boxInt = getPartBox(model, /^intake_manifold/);
  const boxThrottle = getPartBox(model, /^throttle_body/);
  const boxRail = getPartBox(model, /^fuel_rail/);
  const boxCover = getPartBox(model, /^valve_cover$/);
  const boxPulley = getPartBox(model, /^crank_pulley/);
  const boxOilFilter = getPartBox(model, /^oil_filter/);
  const boxBlock = getPartBox(model, /^engine_block/);

  const size = modelBox.getSize(new THREE.Vector3());
  const center = modelBox.getCenter(new THREE.Vector3());
  const scale = Math.max(0.45, Math.min(1.05, Math.max(size.x, size.y, size.z) / 5.4));

  // Restore any hidden stock parts cleanly first
  setModelPartsVisible(model, /^fuel_rail/, true);

  // 1. Front-Mount Intercooler positioned close in front of real crank pulley
  const tcOpt = find('turboCharger', parts.turboCharger);
  const needsTurboAddon = hw.hasTurbo && (!modelHasTurbo || (tcOpt && tcOpt.tier === 'pro'));
  const icOpt = find('intercooler', parts.intercooler);
  const showIC = icOpt && icOpt.id !== 'none' && (needsTurboAddon || icOpt.tier === 'race' || icOpt.tier === 'pro');
  let icPos = null;
  let icW = 0;
  if (showIC) {
    icW = Math.max(1.2, size.z * 0.96);
    const icH = Math.max(0.55, scale * 0.72);
    const ic = createIntercoolerUnit(icW, icH, scale * 0.22, mats, icOpt.id === 'wmi_meth', icOpt.name);
    const frontX = boxPulley ? boxPulley.min.x - scale * 0.78 : modelBox.min.x - scale * 0.85;
    const baseY = boxPulley ? boxPulley.getCenter(new THREE.Vector3()).y + icH * 0.1 : modelBox.min.y + icH * 0.65;
    icPos = new THREE.Vector3(frontX, baseY, center.z);
    ic.position.copy(icPos);
    overlay.add(ic);
    if (addExplode) addExplode(ic, -1.2, 0, 0);
  }

  // 2. Bolted-on Turbocharger snapped directly to real exhaust_manifold exit!
  let turboOutletWorld = null;
  if (needsTurboAddon) {
    const exhC = boxExh ? boxExh.getCenter(new THREE.Vector3()) : new THREE.Vector3(center.x, center.y + 0.2, modelBox.min.z);
    const exhSide = boxExh ? (exhC.z >= center.z ? 1 : -1) : -1;
    const turboPos = new THREE.Vector3(
      exhC.x,
      exhC.y - scale * 0.12,
      (boxExh ? (exhSide > 0 ? boxExh.max.z : boxExh.min.z) : center.z + exhSide * size.z * 0.48) + exhSide * scale * 0.34
    );

    const t = createSingleTurbo(scale * (tcOpt && tcOpt.tier === 'pro' ? 0.88 : 0.74), mats, tcOpt ? tcOpt.name : 'Turbolader', `Bis ${hw.hardwareMaxBoostBar.toFixed(1)} bar`);
    t.group.position.copy(turboPos);
    t.group.rotation.y = exhSide > 0 ? Math.PI / 2 : -Math.PI / 2;
    overlay.add(t.group);
    if (addExplode) addExplode(t.group, 0, 0.15, exhSide * 1.2);
    spinners.push(...t.spinners);

    t.group.updateMatrixWorld(true);
    turboOutletWorld = t.outletLocal.clone().applyMatrix4(t.group.matrixWorld);

    // Tight charge pipe: Turbo outlet -> Intercooler inlet (or straight to throttle body if no IC)
    if (icPos) {
      const icIn = new THREE.Vector3(icPos.x + 0.08, icPos.y - 0.12, icPos.z + exhSide * (icW * 0.54));
      const mid = new THREE.Vector3(icPos.x + 0.35, (turboOutletWorld.y + icIn.y) * 0.5 + 0.15, turboOutletWorld.z);
      const cp = createPipeTube([turboOutletWorld, mid, icIn], scale * 0.09, mats.polishedAlu, 12);
      tagPart(cp, 'tuning_chargepipe', 'Ladeluft-Druckrohr (Alu)', 'turbo', 'Verrohrung');
      overlay.add(cp);
      overlay.add(createCoupler(turboOutletWorld, new THREE.Vector3(0, 1, 0), scale * 0.105, scale * 0.18, mats.siliconeBlue, mats.polishedAlu));
      overlay.add(createCoupler(icIn, new THREE.Vector3(1, 0, 0), scale * 0.105, scale * 0.18, mats.siliconeBlue, mats.polishedAlu));
    }

    // External Wastegate mounted directly beside the turbine scroll
    const wgOpt = find('wastegate', parts.wastegate);
    if (wgOpt && (wgOpt.id === 'external_screamer' || wgOpt.id === 'dual_external_wg')) {
      const wg = createWastegateCompact(scale * 0.72, mats, wgOpt.id === 'dual_external_wg');
      wg.position.set(turboPos.x + scale * 0.35, turboPos.y - scale * 0.12, turboPos.z);
      overlay.add(wg);
    }
  }

  // Intercooler outlet -> Real throttle_body!
  if (icPos && boxThrottle) {
    const exhSide = boxExh ? (boxExh.getCenter(new THREE.Vector3()).z >= center.z ? 1 : -1) : -1;
    const intSide = -exhSide;
    const icOut = new THREE.Vector3(icPos.x + 0.08, icPos.y + 0.08, icPos.z + intSide * (icW * 0.54));
    const thrC = boxThrottle.getCenter(new THREE.Vector3());
    const mid2 = new THREE.Vector3(icPos.x + 0.32, thrC.y - 0.12, icOut.z);
    const cp2 = createPipeTube([icOut, mid2, thrC], scale * 0.088, mats.polishedAlu, 12);
    tagPart(cp2, 'tuning_coldpipe', 'Ansaug-Druckrohr (LLK → Drosselklappe)', 'intake', 'Ladeluft');
    overlay.add(cp2);

    // Open BOV or Flutter delete mounted right on the cold pipe near throttle body!
    const wgOpt = find('wastegate', parts.wastegate);
    if (hw.hasTurbo && wgOpt && (wgOpt.id === 'open_bov' || wgOpt.id === 'turbo_flutter' || wgOpt.id === 'forged_diverter')) {
      const bov = createBovCompact(scale * 0.72, mats, wgOpt.id === 'turbo_flutter');
      bov.position.copy(mid2).add(new THREE.Vector3(0, scale * 0.12, 0));
      overlay.add(bov);
    }
  }

  // 3. Supercharger / Drag Blower mounted FLUSH on real valve_cover with serpentine belt to real crank_pulley!
  const scOpt = find('superCharger', parts.superCharger);
  if (hw.hasSuper && !modelHasSuper) {
    const covBox = boxCover || modelBox;
    const covC = covBox.getCenter(new THREE.Vector3());
    const scY = covBox.max.y + 0.24;
    const scPos = new THREE.Vector3(covC.x, scY, covC.z);
    const crankC = boxPulley ? boxPulley.getCenter(new THREE.Vector3()) : null;
    const sc = createMountedSupercharger(scPos, crankC, size.x, size.z, mats, hw.superVisualKind || 'roots', scOpt ? scOpt.name : 'Kompressor');
    overlay.add(sc.group);
    if (addExplode) addExplode(sc.group, 0, 1.35, 0);
    spinners.push(...sc.spinners);
  }

  // 4. Billet Fuel Rail — replaces stock fuel_rail at the EXACT same position & length!
  const injOpt = find('injectors', parts.injectors);
  if (!hw.isCarbureted && injOpt && injOpt.tier !== 'stock' && boxRail) {
    setModelPartsVisible(model, /^fuel_rail/, false);
    const rc = boxRail.getCenter(new THREE.Vector3());
    const rs = boxRail.getSize(new THREE.Vector3());
    const g = new THREE.Group();
    const rail = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.2, rs.x * 1.04), Math.max(0.06, rs.y * 1.35), Math.max(0.06, rs.z * 1.35)), mats.billetRed);
    rail.position.copy(rc);
    const fpr = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.12, 14), mats.billetGold);
    fpr.position.set(rc.x - rs.x * 0.52, rc.y + 0.03, rc.z);
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.035, 16), mats.polishedAlu);
    gauge.rotation.z = Math.PI / 2;
    gauge.position.set(rc.x - rs.x * 0.58, rc.y + 0.03, rc.z);
    g.add(rail, fpr, gauge);
    tagPart(g, 'tuning_fuelrail', 'Billet Fuel-Rail & Benzindruckregler', 'fuel', 'Kraftstoffversorgung');
    overlay.add(g);
  }

  // 5. Motorsport Coil-Packs seated flush on real ignition_coil_* positions
  const ignOpt = find('ignitionSystem', parts.ignitionSystem);
  if (p.fuelType !== 'diesel' && ignOpt && ignOpt.tier !== 'stock') {
    const g = new THREE.Group();
    let count = 0;
    for (const part of model.parts) {
      const id = String(part.obj.userData.partId || '');
      if (/^ignition_coil_/.test(id)) {
        const b = new THREE.Box3().setFromObject(part.obj);
        if (!b.isEmpty()) {
          const c = b.getCenter(new THREE.Vector3());
          const s = b.getSize(new THREE.Vector3());
          const cap = new THREE.Mesh(new THREE.BoxGeometry(s.x * 1.12, s.y * 1.08, s.z * 1.12), mats.billetRed);
          cap.position.copy(c).add(new THREE.Vector3(0, s.y * 0.18, 0));
          g.add(cap);
          count++;
        }
      }
    }
    if (count > 0) {
      tagPart(g, 'tuning_coils', 'Motorsport Einzelzündspulen (Coil-Packs)', 'ignition', 'Hochleistungs-Zündung');
      overlay.add(g);
    }
  }

  // 6. Compact Oil Cooler mounted beside real oil_filter with AN braided lines
  const oilOpt = find('oilSystem', parts.oilSystem);
  if (oilOpt && (oilOpt.tier === 'sport' || oilOpt.tier === 'race' || oilOpt.tier === 'pro')) {
    const ofC = boxOilFilter ? boxOilFilter.getCenter(new THREE.Vector3()) : new THREE.Vector3(center.x, modelBox.min.y + 0.3, modelBox.max.z);
    const ocPos = new THREE.Vector3(ofC.x - scale * 0.35, ofC.y - scale * 0.10, ofC.z + scale * 0.65);
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.BoxGeometry(scale * 0.68, scale * 0.40, scale * 0.12), mats.darkMetal);
    core.position.copy(ocPos);
    for (let i = -2; i <= 2; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(scale * 0.64, 0.025, scale * 0.14), mats.brushedAlu);
      fin.position.set(ocPos.x, ocPos.y + i * scale * 0.075, ocPos.z);
      g.add(fin);
    }
    const line1 = createPipeTube([ocPos.clone().add(new THREE.Vector3(0.14, 0.18, -0.02)), ofC], 0.022, mats.braided, 8);
    const line2 = createPipeTube([ocPos.clone().add(new THREE.Vector3(-0.14, 0.18, -0.02)), ofC.clone().add(new THREE.Vector3(-0.12, 0.04, 0))], 0.022, mats.braided, 8);
    g.add(core, line1, line2);
    tagPart(g, 'tuning_oilcooler', oilOpt.name, 'coolingOil', 'Ölkühler / AN-Leitungen');
    overlay.add(g);
    if (addExplode) addExplode(g, 0, -0.3, 0.9);
  }

  // 7. Nitrous Oxide (NOS) Bottle mounted beside block with braided feed to intake manifold
  const nosOpt = find('nitrous', parts.nitrous);
  if (nosOpt && nosOpt.nosPs > 0) {
    const blkB = boxBlock || modelBox;
    const intC = boxInt ? boxInt.getCenter(new THREE.Vector3()) : center.clone();
    const intSide = intC.z >= center.z ? 1 : -1;
    const bPos = new THREE.Vector3(blkB.max.x + scale * 0.15, blkB.min.y + scale * 0.55, center.z + intSide * (size.z * 0.56));
    const g = new THREE.Group();
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.20, scale * 0.20, scale * 0.88, 20), mats.nosBottle);
    bottle.position.copy(bPos);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(scale * 0.20, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.nosBottle);
    dome.position.set(bPos.x, bPos.y + scale * 0.44, bPos.z);
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.06, scale * 0.07, scale * 0.16, 12), mats.brass);
    valve.position.set(bPos.x, bPos.y + scale * 0.66, bPos.z);
    const line = createPipeTube([valve.position.clone(), new THREE.Vector3(bPos.x, intC.y + 0.1, intC.z), intC], 0.022, mats.braided, 8);
    g.add(bottle, dome, valve, line);
    tagPart(g, 'tuning_nitrous', nosOpt.name, 'ignition', 'Lachgas-System');
    overlay.add(g);
    if (addExplode) addExplode(g, 0.8, 0, intSide * 0.8);
  }

  // 8. Dual 5" Chrome Diesel Stacks connected directly to real downpipe exit
  if (parts.muffler === 'muf_dual_stacks' && boxDown) {
    const dc = boxDown.getCenter(new THREE.Vector3());
    const g = new THREE.Group();
    const elbow = createPipeTube([[dc.x, boxDown.min.y + 0.05, dc.z], [dc.x + 0.55, boxDown.min.y + 0.15, dc.z], [dc.x + 0.85, dc.y + 0.3, dc.z]], 0.09, mats.titanium, 12);
    for (const oz of [-0.24, 0.24]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, size.y * 1.15, 18), mats.polishedAlu);
      pipe.position.set(dc.x + 0.85, dc.y + size.y * 0.52, dc.z + oz);
      g.add(pipe);
    }
    g.add(elbow);
    tagPart(g, 'tuning_stacks', 'Dual 5" Chrome Diesel Stacks', 'exhaust', 'Big-Rig Pipes');
    overlay.add(g);
  }

  return { group: overlay, spinners, mats };
}
