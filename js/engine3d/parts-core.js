import * as THREE from '../vendor/three/three.module.min.js';

function tagPart(obj, partId, label, group, dims = '') {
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

export function createPiston(boreR, pistonH, isDiesel, mats) {
  const g = new THREE.Group();
  const bodyGeo = new THREE.CylinderGeometry(boreR * 0.94, boreR * 0.93, pistonH, 24);
  const body = new THREE.Mesh(bodyGeo, mats.piston);
  body.position.y = pistonH * 0.28;
  g.add(body);

  // Two chrome compression rings + one oil control ring
  for (let r = 0; r < 3; r++) {
    const ringGeo = new THREE.TorusGeometry(boreR * 0.955, Math.max(0.014, boreR * 0.032), 6, 24);
    ringGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, r === 2 ? mats.ringOil : mats.ring);
    ring.position.y = pistonH * (0.64 - r * 0.14);
    g.add(ring);
  }

  // Wrist pin (Kolbenbolzen)
  const pinGeo = new THREE.CylinderGeometry(boreR * 0.20, boreR * 0.20, boreR * 1.85, 14);
  pinGeo.rotateX(Math.PI / 2);
  const pin = new THREE.Mesh(pinGeo, mats.journal);
  g.add(pin);

  // Diesel bowl indicator on crown
  if (isDiesel) {
    const bowlGeo = new THREE.CylinderGeometry(boreR * 0.56, boreR * 0.44, pistonH * 0.12, 18);
    const bowl = new THREE.Mesh(bowlGeo, mats.ringOil);
    bowl.position.y = pistonH * 0.75;
    g.add(bowl);
  }

  return tagPart(g, 'piston', isDiesel ? 'Diesel-Muldenkolben' : 'Schmiedekolben', 'block', `Ø ${(boreR * 200).toFixed(1)} mm`);
}

export function createConrod(rodLen, boreR, mats) {
  const g = new THREE.Group();
  const beamW = Math.max(0.08, boreR * 0.28);
  const beamGeo = new THREE.BoxGeometry(beamW, rodLen, beamW * 0.62);
  const beam = new THREE.Mesh(beamGeo, mats.conrod);
  beam.position.y = rodLen * 0.5;
  g.add(beam);

  // Big-end journal housing + ARP bolts
  const bigGeo = new THREE.CylinderGeometry(beamW * 1.15, beamW * 1.15, beamW * 0.9, 16);
  bigGeo.rotateX(Math.PI / 2);
  const big = new THREE.Mesh(bigGeo, mats.conrod);
  g.add(big);

  const boltGeo = new THREE.CylinderGeometry(beamW * 0.16, beamW * 0.16, beamW * 1.1, 8);
  const b1 = new THREE.Mesh(boltGeo, mats.brass);
  b1.position.set(beamW * 0.9, 0, 0);
  const b2 = b1.clone();
  b2.position.x = -beamW * 0.9;
  g.add(b1, b2);

  // Small-end eye
  const smallGeo = new THREE.CylinderGeometry(beamW * 0.68, beamW * 0.68, beamW * 0.8, 14);
  smallGeo.rotateX(Math.PI / 2);
  const small = new THREE.Mesh(smallGeo, mats.conrod);
  small.position.y = rodLen;
  g.add(small);

  return tagPart(g, 'conrod', 'H-Schaft-Pleuel', 'block', `L ${(rodLen * 100).toFixed(0)} mm`);
}

export function createValve(boreR, isIntake, mats) {
  const g = new THREE.Group();
  const headR = boreR * 0.30;
  const stemLen = boreR * 1.35;
  const headGeo = new THREE.ConeGeometry(headR, boreR * 0.18, 16);
  headGeo.rotateX(Math.PI);
  const mat = isIntake ? mats.valveIn : mats.valveEx;
  const head = new THREE.Mesh(headGeo, mat);
  head.position.y = boreR * 0.09;
  g.add(head);

  const stemGeo = new THREE.CylinderGeometry(headR * 0.22, headR * 0.22, stemLen, 10);
  const stem = new THREE.Mesh(stemGeo, mat);
  stem.position.y = stemLen * 0.5 + boreR * 0.12;
  g.add(stem);

  // Retainer cap
  const retGeo = new THREE.CylinderGeometry(headR * 0.62, headR * 0.5, boreR * 0.12, 12);
  const ret = new THREE.Mesh(retGeo, mats.journal);
  ret.position.y = stemLen * 0.88;
  g.add(ret);

  return tagPart(g, isIntake ? 'valve_in' : 'valve_ex', isIntake ? 'Einlassventil' : 'Auslassventil', 'block');
}

export function createFlywheel(radius, mats) {
  const g = new THREE.Group();
  const diskGeo = new THREE.CylinderGeometry(radius, radius, radius * 0.18, 32);
  diskGeo.rotateX(Math.PI / 2);
  const disk = new THREE.Mesh(diskGeo, mats.flywheel);
  g.add(disk);

  // Starter ring gear rim (TorusGeometry lies in XY plane around Z by default)
  const rimGeo = new THREE.TorusGeometry(radius * 1.02, radius * 0.06, 8, 32);
  const rim = new THREE.Mesh(rimGeo, mats.brass);
  g.add(rim);

  return tagPart(g, 'flywheel', 'Schwungrad & Kupplung', 'drivetrain');
}

export function createTurboAssembly(scale, isTwin, mats) {
  const g = new THREE.Group();
  const wheelSpinners = [];
  const count = isTwin ? 2 : 1;

  for (let i = 0; i < count; i++) {
    const unit = new THREE.Group();
    const r = scale * (isTwin ? 0.52 : 0.66);

    // Hot turbine scroll
    const hotGeo = new THREE.TorusGeometry(r * 0.72, r * 0.34, 12, 24);
    hotGeo.rotateY(Math.PI / 2);
    const hot = new THREE.Mesh(hotGeo, mats.turboHot);
    hot.position.x = -r * 0.42;
    unit.add(hot);

    // Cold aluminum compressor housing
    const coldGeo = new THREE.TorusGeometry(r * 0.72, r * 0.34, 12, 24);
    coldGeo.rotateY(Math.PI / 2);
    const cold = new THREE.Mesh(coldGeo, mats.turboCold);
    cold.position.x = r * 0.42;
    unit.add(cold);

    // Spinning billet compressor impeller blades
    const wheel = new THREE.Group();
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.24, r * 0.28, 12), mats.journal);
    hub.rotation.z = Math.PI / 2;
    wheel.add(hub);
    for (let b = 0; b < 8; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(r * 0.08, r * 0.52, r * 0.14), mats.intakeMetal);
      const a = (b / 8) * Math.PI * 2;
      blade.position.set(0, Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34);
      blade.rotation.x = a;
      blade.rotation.z = 0.35;
      wheel.add(blade);
    }
    wheel.position.x = r * 0.58;
    unit.add(wheel);
    wheelSpinners.push(wheel);

    // Center CHRA shaft
    const chra = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.28, r * 0.28, r * 0.9, 14), mats.crank);
    chra.rotation.z = Math.PI / 2;
    unit.add(chra);

    if (isTwin) {
      unit.position.z = (i === 0 ? -1 : 1) * scale * 0.95;
    }
    g.add(unit);
  }

  tagPart(g, 'turbo', isTwin ? 'Twin-Turbo Biturbo-Kit' : 'Turbolader (VTG / Single)', 'turbo');
  return { group: g, spinners: wheelSpinners };
}

export function createIntercooler(width, mats) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.BoxGeometry(width * 1.45, width * 0.52, width * 0.34), mats.turboCold);
  g.add(core);
  // End tanks
  const tankGeo = new THREE.BoxGeometry(width * 0.24, width * 0.56, width * 0.38);
  const t1 = new THREE.Mesh(tankGeo, mats.intake);
  t1.position.x = -width * 0.84;
  const t2 = t1.clone();
  t2.position.x = width * 0.84;
  g.add(t1, t2);
  return tagPart(g, 'intercooler', 'Ladeluftkühler (FMIC)', 'intercooling');
}

export function createWankelRotorMesh(R, width, mats) {
  const shape = new THREE.Shape();
  const steps = 60;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const lobe = Math.cos(3 * t) * R * 0.08;
    const rr = R * 0.78 + lobe;
    const x = rr * Math.cos(t);
    const y = rr * Math.sin(t);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  geo.translate(0, 0, -width * 0.5);
  const mesh = new THREE.Mesh(geo, mats.conrod);

  const g = new THREE.Group();
  g.add(mesh);
  // 3 brass apex seals
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3;
    const seal = new THREE.Mesh(new THREE.BoxGeometry(R * 0.14, R * 0.08, width * 1.05), mats.brass);
    seal.position.set(Math.cos(a) * R * 0.84, Math.sin(a) * R * 0.84, 0);
    seal.rotation.z = a;
    g.add(seal);
  }
  return tagPart(g, 'rotary_rotor', 'Wankel-Kreiskolben & Apex-Seals', 'block');
}
