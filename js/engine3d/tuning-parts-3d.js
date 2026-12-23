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
      color: 0x57534e,
      metalness: 0.72,
      roughness: 0.56,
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
      metalness: 0.86,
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
    siliconeBlack: new THREE.MeshStandardMaterial({
      color: 0x111827,
      metalness: 0.12,
      roughness: 0.62
    }),
    filterRed: new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      metalness: 0.15,
      roughness: 0.82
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
      metalness: 0.82,
      roughness: 0.42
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
    nosBottle: new THREE.MeshPhysicalMaterial({
      color: 0x0369a1,
      metalness: 0.72,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12
    })
  };
}

function createPipeTube(points, radius, mat, radialSegs = 12) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const geo = new THREE.TubeGeometry(curve, Math.max(14, points.length * 8), radius, radialSegs, false);
  return new THREE.Mesh(geo, mat);
}

function createImpeller(radius, blades, mat) {
  const g = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.32, radius * 0.52, 12), mat);
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  const bladeGeo = new THREE.BoxGeometry(radius * 0.14, radius * 0.68, radius * 0.22);
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2;
    const b = new THREE.Mesh(bladeGeo, mat);
    b.position.set(Math.cos(a) * radius * 0.42, Math.sin(a) * radius * 0.42, 0);
    b.rotation.z = a + 0.42;
    b.rotation.y = 0.38;
    g.add(b);
  }
  return g;
}

function createConeFilter(radius, length, mats) {
  const g = new THREE.Group();
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, length * 0.26, 18), mats.siliconeBlue);
  collar.rotation.x = Math.PI / 2;
  collar.position.z = -length * 0.36;
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.96, length * 0.78, 18), mats.filterRed);
  cone.rotation.x = Math.PI / 2;
  cone.position.z = length * 0.08;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.58, radius * 0.62, length * 0.08, 18), mats.carbon);
  cap.rotation.x = Math.PI / 2;
  cap.position.z = length * 0.49;
  const clamp = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.58, radius * 0.05, 8, 20), mats.polishedAlu);
  clamp.position.z = -length * 0.28;
  g.add(collar, cone, cap, clamp);
  return g;
}

function createSingleTurbo(scale, mats, label, dims) {
  const g = new THREE.Group();
  const spinners = [];

  // Cast-iron turbine scroll (hot side)
  const turbScroll = new THREE.Mesh(new THREE.TorusGeometry(scale * 0.48, scale * 0.22, 14, 28), mats.castIronHot);
  turbScroll.position.x = -scale * 0.34;
  turbScroll.rotation.y = Math.PI / 2;
  g.add(turbScroll);

  // Turbine outlet V-band flange & short downpipe stub
  const vBand = new THREE.Mesh(new THREE.TorusGeometry(scale * 0.30, scale * 0.05, 8, 20), mats.polishedAlu);
  vBand.position.set(-scale * 0.64, 0, 0);
  vBand.rotation.y = Math.PI / 2;
  const stub = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.26, scale * 0.26, scale * 0.38, 16), mats.titanium);
  stub.rotation.z = Math.PI / 2;
  stub.position.set(-scale * 0.78, 0, 0);
  g.add(vBand, stub);

  // Center CHRA bearing housing + oil drain
  const chra = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.24, scale * 0.24, scale * 0.48, 16), mats.darkMetal);
  chra.rotation.z = Math.PI / 2;
  const oilLine = createPipeTube([[0, scale * 0.24, 0], [0, scale * 0.55, 0.12], [-0.15, scale * 0.68, 0.22]], scale * 0.045, mats.braided, 8);
  g.add(chra, oilLine);

  // Polished aluminum compressor scroll (cold side)
  const compScroll = new THREE.Mesh(new THREE.TorusGeometry(scale * 0.54, scale * 0.25, 14, 28), mats.polishedAlu);
  compScroll.position.x = scale * 0.34;
  compScroll.rotation.y = Math.PI / 2;
  g.add(compScroll);

  // Compressor intake bellmouth + spinning impeller
  const inlet = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.34, scale * 0.30, scale * 0.36, 20, 1, true), mats.polishedAlu);
  inlet.rotation.z = Math.PI / 2;
  inlet.position.set(scale * 0.56, 0, 0);
  const wheel = createImpeller(scale * 0.29, 9, mats.polishedAlu);
  wheel.position.set(scale * 0.58, 0, 0);
  wheel.rotation.y = Math.PI / 2;
  spinners.push(wheel);
  g.add(inlet, wheel);

  // Conical sport filter mounted on compressor inlet
  const filter = createConeFilter(scale * 0.34, scale * 0.68, mats);
  filter.rotation.y = Math.PI / 2;
  filter.position.set(scale * 0.96, 0, 0);
  g.add(filter);

  // Compressor outlet horn + blue silicone coupler
  const outlet = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.18, scale * 0.21, scale * 0.45, 14), mats.polishedAlu);
  outlet.position.set(scale * 0.34, scale * 0.64, scale * 0.22);
  outlet.rotation.x = 0.35;
  const coupler = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.20, scale * 0.20, scale * 0.24, 14), mats.siliconeBlue);
  coupler.position.set(scale * 0.34, scale * 0.88, scale * 0.30);
  coupler.rotation.x = 0.35;
  g.add(outlet, coupler);

  tagPart(g, 'tuning_turbo', label, 'turbo', dims);
  return { group: g, spinners };
}

function createWastegate(scale, mats, isDual) {
  const g = new THREE.Group();
  const makeOne = (ox) => {
    const wg = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.18, scale * 0.22, scale * 0.22, 16), mats.titanium);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.15, scale * 0.24, scale * 0.24, 16), mats.billetRed);
    cap.position.y = scale * 0.22;
    const screamer = createPipeTube([[0, -scale * 0.06, 0], [0, -scale * 0.55, scale * 0.28], [0, -scale * 0.85, scale * 0.46]], scale * 0.075, mats.titanium, 10);
    wg.add(base, cap, screamer);
    wg.position.x = ox;
    return wg;
  };
  if (isDual) {
    g.add(makeOne(-scale * 0.42), makeOne(scale * 0.42));
  } else {
    g.add(makeOne(0));
  }
  tagPart(g, 'tuning_wastegate', isDual ? 'Dual 50mm Wastegates (ALS)' : 'Externes 44mm Wastegate (Screamer)', 'turbo', 'Ladedruckregelung');
  return g;
}

function createBov(scale, mats, isFlutter) {
  const g = new THREE.Group();
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.14, scale * 0.16, scale * 0.14, 14), mats.polishedAlu);
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(scale * 0.18, scale * 0.22, scale * 0.28, 16),
    isFlutter ? mats.carbon : mats.billetBlue
  );
  body.position.y = scale * 0.18;
  const horn = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.16, scale * 0.09, scale * 0.14, 16), mats.polishedAlu);
  horn.position.set(scale * 0.18, scale * 0.18, 0);
  horn.rotation.z = -Math.PI / 2;
  g.add(flange, body);
  if (!isFlutter) g.add(horn);
  tagPart(g, 'tuning_bov', isFlutter ? 'BOV-Delete (Compressor Flutter)' : 'Offenes Blow-Off Ventil (Psshhh)', 'turbo', isFlutter ? 'Stututu' : 'Abblasventil');
  return g;
}

function createSupercharger(scale, len, mats, kind, label) {
  const g = new THREE.Group();
  const spinners = [];
  const isBlower = kind === 'blower';
  const isCentri = kind === 'centrifugal';

  if (isCentri) {
    // ProCharger-style belt-driven centrifugal snail
    const snail = new THREE.Mesh(new THREE.TorusGeometry(scale * 0.48, scale * 0.22, 14, 24), mats.polishedAlu);
    snail.rotation.y = Math.PI / 2;
    const gearbox = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.28, scale * 0.30, scale * 0.32, 16), mats.brushedAlu);
    gearbox.rotation.z = Math.PI / 2;
    gearbox.position.x = -scale * 0.26;
    const pulley = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.22, scale * 0.22, scale * 0.12, 18), mats.billetGold);
    pulley.rotation.z = Math.PI / 2;
    pulley.position.x = -scale * 0.46;
    spinners.push(pulley);
    g.add(snail, gearbox, pulley);
  } else {
    // Roots / Twin-Screw Whipple / 14-71 Drag Blower on top
    const caseW = scale * 1.15;
    const caseH = isBlower ? scale * 0.78 : scale * 0.58;
    const caseL = Math.max(scale * 1.2, len * 0.62);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(caseW, caseH, caseL), isBlower ? mats.polishedAlu : mats.brushedAlu);
    g.add(housing);
    // Cooling ribs
    for (let i = -3; i <= 3; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(caseW + 0.06, 0.03, caseL * 0.9), mats.darkMetal);
      rib.position.y = (i / 3) * (caseH * 0.38);
      g.add(rib);
    }
    // Snout + animated drive pulley
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.18, scale * 0.24, caseL * 0.55, 16), mats.polishedAlu);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0, -caseL * 0.65);
    const pulley = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.24, scale * 0.24, scale * 0.14, 20), mats.billetGold);
    pulley.rotation.x = Math.PI / 2;
    pulley.position.set(0, 0, -caseL * 0.94);
    spinners.push(pulley);
    g.add(snout, pulley);

    if (isBlower) {
      // Classic 14-71 Drag Bugcatcher Scoop with 3 red butterflies!
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(caseW * 0.88, scale * 0.48, caseL * 0.82), mats.polishedAlu);
      scoop.position.set(0, caseH * 0.68, -caseL * 0.06);
      g.add(scoop);
      for (const bx of [-0.26, 0, 0.26]) {
        const butter = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.13, scale * 0.13, 0.03, 14), mats.billetRed);
        butter.rotation.x = Math.PI / 2;
        butter.position.set(bx * caseW, caseH * 0.68, -caseL * 0.48);
        g.add(butter);
      }
    }
  }
  tagPart(g, 'tuning_supercharger', label, 'supercharger', 'Riemengetriebener Lader');
  return { group: g, spinners };
}

function createDetailedIntercooler(w, h, d, mats, hasWmi, label) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.brushedAlu);
  g.add(core);
  // Horizontal fin bars
  const finCount = 8;
  for (let i = 0; i < finCount; i++) {
    const y = -h * 0.42 + (i / (finCount - 1)) * h * 0.84;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, h * 0.035, d + 0.03), mats.darkMetal);
    bar.position.y = y;
    g.add(bar);
  }
  // Welded cast end tanks + outlets
  for (const sx of [-1, 1]) {
    const tank = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h * 1.02, d * 1.25), mats.polishedAlu);
    tank.position.x = sx * (w * 0.56);
    const port = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.14, h * 0.14, d * 1.8, 14), mats.siliconeBlue);
    port.rotation.x = Math.PI / 2;
    port.position.set(sx * (w * 0.56), -h * 0.25, d * 0.9);
    g.add(tank, port);
  }
  // Optional WMI Water-Methanol nozzle + blue line
  if (hasWmi) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.28, 10), mats.billetBlue);
    nozzle.position.set(w * 0.42, h * 0.48, d * 0.8);
    const line = createPipeTube([[w * 0.42, h * 0.62, d * 0.8], [w * 0.35, h * 0.9, d * 1.2], [0, h * 1.1, d * 1.6]], 0.025, mats.billetBlue, 8);
    g.add(nozzle, line);
  }
  tagPart(g, 'tuning_intercooler', label, 'intercooling', hasWmi ? 'W2A + Wasser-Methanol' : 'Ladeluftkühlung');
  return g;
}

function createNitrousSystem(scale, mats, label) {
  const g = new THREE.Group();
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.22, scale * 0.22, scale * 0.95, 20), mats.nosBottle);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(scale * 0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), mats.nosBottle);
  dome.position.y = scale * 0.47;
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.07, scale * 0.08, scale * 0.18, 12), mats.brass);
  valve.position.y = scale * 0.72;
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(scale * 0.10, scale * 0.022, 8, 14), mats.billetRed);
  wheel.rotation.x = Math.PI / 2;
  wheel.position.y = scale * 0.82;
  // Bracket bands
  for (const by of [-0.22, 0.22]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(scale * 0.23, scale * 0.02, 8, 20), mats.polishedAlu);
    band.rotation.x = Math.PI / 2;
    band.position.y = by * scale;
    g.add(band);
  }
  // Braided feed line + solenoid
  const line = createPipeTube([[0, scale * 0.72, 0], [scale * 0.35, scale * 0.86, 0.1], [scale * 0.8, scale * 0.78, 0.25]], scale * 0.028, mats.braided, 8);
  const solenoid = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.08, scale * 0.08, scale * 0.18, 12), mats.billetBlue);
  solenoid.position.set(scale * 0.8, scale * 0.78, 0.25);
  g.add(bottle, dome, valve, wheel, line, solenoid);
  tagPart(g, 'tuning_nitrous', label, 'ignition', 'Lachgas-Direkteinspritzung');
  return g;
}

function createOilCooler(scale, mats, label) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(scale * 0.72, scale * 0.42, scale * 0.14), mats.darkMetal);
  for (let i = -3; i <= 3; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(scale * 0.68, scale * 0.025, scale * 0.16), mats.brushedAlu);
    fin.position.y = (i / 3) * (scale * 0.16);
    g.add(fin);
  }
  for (const sx of [-0.24, 0.24]) {
    const fitting = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.05, scale * 0.05, scale * 0.16, 10), mats.billetRed);
    fitting.position.set(sx * scale, scale * 0.28, 0);
    g.add(fitting);
  }
  g.add(body);
  tagPart(g, 'tuning_oilcooler', label, 'coolingOil', 'Ölkühler / Trockensumpf');
  return g;
}

function createFuelRail(length, mats) {
  const g = new THREE.Group();
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, Math.max(0.8, length)), mats.billetRed);
  const fpr = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 14), mats.billetGold);
  fpr.position.set(0.12, 0.06, -length * 0.48);
  const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 16), mats.polishedAlu);
  gauge.rotation.z = Math.PI / 2;
  gauge.position.set(0.24, 0.06, -length * 0.48);
  g.add(rail, fpr, gauge);
  tagPart(g, 'tuning_fuelrail', 'Billet Fuel-Rail & Benzindruckregler', 'fuel', 'Kraftstoffversorgung');
  return g;
}

function createCoilPackRow(cyls, length, mats) {
  const g = new THREE.Group();
  const n = Math.min(8, Math.max(1, cyls || 4));
  for (let i = 0; i < n; i++) {
    const z = n === 1 ? 0 : -length * 0.4 + (i / (n - 1)) * length * 0.8;
    const coil = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), mats.billetRed);
    coil.position.set(0, 0, z);
    g.add(coil);
  }
  tagPart(g, 'tuning_coils', 'Motorsport Einzelzündspulen (Coil-Packs)', 'ignition', 'Hochleistungs-Zündung');
  return g;
}

function createDieselStacks(height, mats) {
  const g = new THREE.Group();
  for (const ox of [-0.36, 0.36]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, height, 18), mats.polishedAlu);
    pipe.position.set(ox, height * 0.4, 0);
    const miter = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.25, 18), mats.titanium);
    miter.position.set(ox, height * 0.92, 0.04);
    miter.rotation.x = 0.22;
    g.add(pipe, miter);
  }
  tagPart(g, 'tuning_stacks', 'Dual 5" Chrome Diesel Stacks', 'exhaust', 'Big-Rig Side/Rear Pipes');
  return g;
}

/**
 * Builds an anchored 3D Tuning Parts overlay group positioned cleanly around
 * ANY engine model's real THREE.Box3 bounding box (works for all 63 GLB models!).
 */
export function buildTuningPartsOverlay(physics, modelBox, modelHasTurbo, modelHasSuper, addExplode) {
  const overlay = new THREE.Group();
  overlay.name = 'tuningPartsOverlay';
  const mats = createTuningMaterials();
  const spinners = [];

  const p = physics.preset;
  const hw = physics.hw || {};
  const parts = physics.parts || {};
  const find = (slot, id) => (window.EngineSim && window.EngineSim.findPartOption ? window.EngineSim.findPartOption(slot, id) : null);

  const size = modelBox.getSize(new THREE.Vector3());
  const center = modelBox.getCenter(new THREE.Vector3());
  // Engine GLBs run lengthwise along X (-X = front/pulley, +X = rear/flywheel, ±Z = intake/exhaust sides)
  const scale = Math.max(0.50, Math.min(1.15, Math.max(size.x, size.y, size.z) / 5.2));
  const lengthX = size.x;
  const widthZ = size.z;

  // 1. Bolted-on Turbocharger (ONLY if user added turbo to an NA GLB, or upgraded to Twin/Quad/Big!)
  const tcOpt = find('turboCharger', parts.turboCharger);
  const needsTurboAddon = hw.hasTurbo && (!modelHasTurbo || (tcOpt && tcOpt.tier === 'pro'));
  if (needsTurboAddon) {
    const isTwin = hw.turboVisualKind === 'twin';
    if (isTwin) {
      for (const side of [-1, 1]) {
        const t = createSingleTurbo(scale * 0.68, mats, tcOpt ? tcOpt.name : 'Twin-Turbo', `Bis ${hw.hardwareMaxBoostBar.toFixed(1)} bar`);
        t.group.position.set(center.x, center.y + size.y * 0.08, center.z + side * (widthZ * 0.42 + scale * 0.48));
        t.group.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        overlay.add(t.group);
        if (addExplode) addExplode(t.group, 0, 0.25, side * 1.4);
        spinners.push(...t.spinners);
      }
    } else {
      const t = createSingleTurbo(scale * (tcOpt && tcOpt.tier === 'pro' ? 0.92 : 0.78), mats, tcOpt ? tcOpt.name : 'Turbolader', `Bis ${hw.hardwareMaxBoostBar.toFixed(1)} bar`);
      t.group.position.set(center.x, center.y + size.y * 0.08, center.z - widthZ * 0.44 - scale * 0.35);
      t.group.rotation.y = -Math.PI / 2;
      overlay.add(t.group);
      if (addExplode) addExplode(t.group, 0, 0.25, -1.5);
      spinners.push(...t.spinners);
    }

    // Charge pipe from turbo forward to front intercooler (-X)
    const chargePipe = createPipeTube([
      [center.x, center.y + size.y * 0.38, center.z - widthZ * 0.44 - scale * 0.35],
      [modelBox.min.x - scale * 0.55, center.y + size.y * 0.34, center.z - widthZ * 0.35],
      [modelBox.min.x - scale * 1.05, modelBox.min.y + size.y * 0.26, center.z - widthZ * 0.18]
    ], scale * 0.11, mats.polishedAlu, 12);
    tagPart(chargePipe, 'tuning_chargepipe', 'Ladeluft-Druckrohr (Alu)', 'turbo', 'Verrohrung');
    overlay.add(chargePipe);
  }

  // 2. External Wastegate & Open BOV / Flutter delete
  const wgOpt = find('wastegate', parts.wastegate);
  if (hw.hasTurbo && wgOpt && wgOpt.id !== 'internal_recirc') {
    if (wgOpt.id === 'external_screamer' || wgOpt.id === 'dual_external_wg') {
      const wg = createWastegate(scale * 0.78, mats, wgOpt.id === 'dual_external_wg');
      wg.position.set(center.x + lengthX * 0.18, center.y - size.y * 0.06, center.z - widthZ * 0.46 - scale * 0.35);
      overlay.add(wg);
    }
    if (wgOpt.id === 'open_bov' || wgOpt.id === 'turbo_flutter' || wgOpt.id === 'forged_diverter') {
      const bov = createBov(scale * 0.80, mats, wgOpt.id === 'turbo_flutter');
      bov.position.set(modelBox.min.x - scale * 0.55, center.y + size.y * 0.42, center.z - widthZ * 0.32);
      overlay.add(bov);
    }
  }

  // 3. Supercharger / Drag Blower (whenever installed & not already in stock GLB)
  const scOpt = find('superCharger', parts.superCharger);
  if (hw.hasSuper && !modelHasSuper) {
    const sc = createSupercharger(scale * 0.78, lengthX, mats, hw.superVisualKind || 'roots', scOpt ? scOpt.name : 'Kompressor');
    sc.group.rotation.y = Math.PI / 2;
    sc.group.position.set(center.x, modelBox.max.y + scale * 0.28, center.z);
    overlay.add(sc.group);
    if (addExplode) addExplode(sc.group, 0, 1.5, 0);
    spinners.push(...sc.spinners);
  }

  // 4. Intercooler + WMI squarely in front of the pulley/belt drive (-X)
  const icOpt = find('intercooler', parts.intercooler);
  if (icOpt && icOpt.id !== 'none' && (needsTurboAddon || icOpt.tier === 'race' || icOpt.tier === 'pro')) {
    const w = Math.max(1.5, widthZ * 0.92);
    const h = Math.max(0.68, scale * 0.88);
    const ic = createDetailedIntercooler(w, h, scale * 0.24, mats, icOpt.id === 'wmi_meth', icOpt.name);
    ic.rotation.y = Math.PI / 2;
    ic.position.set(modelBox.min.x - scale * 1.15, modelBox.min.y + h * 0.62, center.z);
    overlay.add(ic);
    if (addExplode) addExplode(ic, -1.5, 0, 0);
  }

  // 5. Nitrous Oxide (NOS) Bottle
  const nosOpt = find('nitrous', parts.nitrous);
  if (nosOpt && nosOpt.nosPs > 0) {
    const nos = createNitrousSystem(scale * 0.82, mats, nosOpt.name);
    nos.position.set(modelBox.max.x - scale * 0.35, modelBox.min.y + scale * 0.45, center.z + widthZ * 0.48 + scale * 0.38);
    overlay.add(nos);
    if (addExplode) addExplode(nos, 0, 0, 1.3);
  }

  // 6. Upgraded Oil Cooler / Dry Sump (front corner beside intercooler)
  const oilOpt = find('oilSystem', parts.oilSystem);
  if (oilOpt && (oilOpt.tier === 'sport' || oilOpt.tier === 'race' || oilOpt.tier === 'pro')) {
    const oc = createOilCooler(scale * 0.78, mats, oilOpt.name);
    oc.rotation.y = Math.PI / 2;
    oc.position.set(modelBox.min.x - scale * 0.62, modelBox.min.y + scale * 0.36, center.z + widthZ * 0.36);
    overlay.add(oc);
    if (addExplode) addExplode(oc, -0.8, -0.3, 0.8);
  }

  // 7. Billet Fuel Rail + FPR lengthwise along intake injectors (X axis)
  const injOpt = find('injectors', parts.injectors);
  if (!hw.isCarbureted && injOpt && injOpt.tier !== 'stock') {
    const rail = createFuelRail(lengthX * 0.62, mats);
    rail.rotation.y = Math.PI / 2;
    rail.position.set(center.x, modelBox.max.y - scale * 0.22, center.z + widthZ * 0.20);
    overlay.add(rail);
  }

  // 8. Motorsport Coil-Packs lengthwise on top of valve cover (X axis)
  const ignOpt = find('ignitionSystem', parts.ignitionSystem);
  if (p.fuelType !== 'diesel' && ignOpt && ignOpt.tier !== 'stock') {
    const coils = createCoilPackRow(p.cylinders, lengthX * 0.60, mats);
    coils.rotation.y = Math.PI / 2;
    coils.position.set(center.x, modelBox.max.y + scale * 0.04, center.z);
    overlay.add(coils);
  }

  // 9. Dual 5" Chrome Diesel Stacks
  if (parts.muffler === 'muf_dual_stacks') {
    const stacks = createDieselStacks(size.y * 1.15, mats);
    stacks.position.set(modelBox.max.x + scale * 0.45, modelBox.min.y + size.y * 0.25, center.z - widthZ * 0.28);
    overlay.add(stacks);
    if (addExplode) addExplode(stacks, 1.0, 0.6, 0);
  }

  return { group: overlay, spinners, mats };
}
