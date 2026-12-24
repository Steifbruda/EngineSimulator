// Prozedurales 3D-Motormodell für Simson M541 (S51 / Schwalbe) und BB130 / MTX
// im EngineModel-Format (mit Kurbelwelle, Polrad, Kupplungskorb, Kolben, Pleuel,
// Vergaserschieber-Animation, Kühlrippen-Zylinder, Kupplungs- & Limadeckel).
import * as THREE from '../vendor/three/three.module.min.js';

function mat(color, roughness = 0.38, metalness = 0.72, name = '') {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  if (name) m.name = name;
  return m;
}

function addPart(root, geo, material, {
  partId,
  group = 'Motorblock',
  housing = false,
  pos = [0, 0, 0],
  rot = [0, 0, 0],
  explode = [0, 0, 0],
  k = null
}) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(...pos);
  if (rot[0] || rot[1] || rot[2]) mesh.rotation.set(...rot);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { partId, group, housing, explode, k };
  root.add(mesh);
  return mesh;
}

export function buildSimsonEngineModel(id) {
  const isBB130 = id === 'simson-bb130';
  const strokeMm = isBB130 ? 54.5 : 44.0;
  const boreMm = isBB130 ? 55.0 : 38.0;
  const rodMm = isBB130 ? 105.0 : 85.0;
  const rMm = strokeMm * 0.5;
  const rM = rMm * 0.001;
  const rodM = rodMm * 0.001;
  const boreR = (boreMm * 0.001) * 0.5;

  const scene = new THREE.Group();
  const root = new THREE.Group();
  root.userData = {
    meta: {
      cyl: [{ r: rMm, L: rodMm, b: Math.PI / 2, T: 0, y0: 0, fire: 0 }]
    }
  };
  scene.add(root);

  // Werkstoffe
  const aluCast = mat(0xb8c0cc, 0.42, 0.78);
  const aluPolished = mat(0xdce3ec, 0.2, 0.9);
  const darkCast = mat(0x2d333d, 0.55, 0.55);
  const steel = mat(0x8c96a6, 0.26, 0.88);
  const chrome = mat(0xe5e7eb, 0.14, 0.95);
  const redRotor = mat(0xc81e1e, 0.3, 0.45);
  const brass = mat(0xd99b26, 0.28, 0.82);
  const ceramic = mat(0xf3f4f6, 0.22, 0.05, 'keramik');
  const exhaustSteel = mat(0xa8b2c0, 0.25, 0.88);

  // 1. Kurbelgehäuse & Getriebegehäuse (M541 Unterbau)
  addPart(root, new THREE.CylinderGeometry(0.062, 0.062, 0.095, 24).rotateZ(Math.PI / 2), aluCast, {
    partId: 'crankcase_front',
    group: 'Motorblock',
    housing: true,
    pos: [0, 0, 0],
    explode: [0, -0.04, 0]
  });
  addPart(root, new THREE.BoxGeometry(0.105, 0.096, 0.145), aluCast, {
    partId: 'gearbox_housing',
    group: 'Getriebe',
    housing: true,
    pos: [0, -0.008, 0.068],
    explode: [0, -0.05, 0.06]
  });

  // Linker Kupplungsdeckel (charakteristisch gewölbt mit Öleinfüllschraube)
  addPart(root, new THREE.BoxGeometry(0.024, 0.092, 0.175), aluPolished, {
    partId: 'clutch_cover',
    group: 'Motorblock',
    housing: true,
    pos: [-0.066, -0.004, 0.036],
    explode: [-0.14, 0, 0]
  });
  addPart(root, new THREE.CylinderGeometry(0.042, 0.046, 0.022, 20).rotateZ(Math.PI / 2), aluPolished, {
    partId: 'clutch_cover_dome',
    group: 'Motorblock',
    housing: true,
    pos: [-0.076, -0.004, 0.075],
    explode: [-0.16, 0, 0]
  });
  addPart(root, new THREE.CylinderGeometry(0.011, 0.011, 0.012, 6).rotateZ(Math.PI / 2), redRotor, {
    partId: 'oil_fill_cap',
    group: 'Motorblock',
    pos: [-0.088, 0.026, 0.052],
    explode: [-0.18, 0, 0]
  });
  // Kickstarter & Schalthebel links
  addPart(root, new THREE.CylinderGeometry(0.006, 0.006, 0.11, 10).rotateX(Math.PI / 2), chrome, {
    partId: 'kickstarter_arm',
    group: 'Getriebe',
    pos: [-0.095, -0.025, 0.115],
    rot: [0.45, 0, 0],
    explode: [-0.2, -0.02, 0.04]
  });
  addPart(root, new THREE.CylinderGeometry(0.005, 0.005, 0.085, 8).rotateX(Math.PI / 2), chrome, {
    partId: 'shift_lever',
    group: 'Getriebe',
    pos: [-0.095, -0.034, 0.035],
    rot: [-0.25, 0, 0],
    explode: [-0.2, -0.04, 0]
  });

  // Rechter Limadeckel (Zündungsdeckel mit typischem Simson-Bogen)
  addPart(root, new THREE.BoxGeometry(0.022, 0.088, 0.155), aluPolished, {
    partId: 'alternator_cover',
    group: 'Motorblock',
    housing: true,
    pos: [0.066, -0.002, 0.028],
    explode: [0.14, 0, 0]
  });
  addPart(root, new THREE.CylinderGeometry(0.044, 0.046, 0.022, 22).rotateZ(Math.PI / 2), aluPolished, {
    partId: 'alternator_cover_dome',
    group: 'Motorblock',
    housing: true,
    pos: [0.074, 0.0, -0.002],
    explode: [0.16, 0, 0]
  });

  // 2. Animierte Kurbelwelle, Polrad (Vape/Schwungmagnetzünder), Primärtrieb & Kupplungskorb
  // Kurbelwellen-Wangen
  addPart(root, new THREE.CylinderGeometry(0.042, 0.042, 0.014, 24).rotateZ(Math.PI / 2), steel, {
    partId: 'crank_web_l',
    group: 'Kurbeltrieb',
    pos: [-0.02, 0, 0],
    k: { t: 'rot', c: 0, a: 'X', r: 1 }
  });
  addPart(root, new THREE.CylinderGeometry(0.042, 0.042, 0.014, 24).rotateZ(Math.PI / 2), steel, {
    partId: 'crank_web_r',
    group: 'Kurbeltrieb',
    pos: [0.02, 0, 0],
    k: { t: 'rot', c: 0, a: 'X', r: 1 }
  });
  addPart(root, new THREE.CylinderGeometry(0.009, 0.009, 0.145, 14).rotateZ(Math.PI / 2), steel, {
    partId: 'crankshaft_shaft',
    group: 'Kurbeltrieb',
    pos: [0, 0, 0],
    k: { t: 'rot', c: 0, a: 'X', r: 1 }
  });
  // Polrad / Magnetrad rechts
  addPart(root, new THREE.CylinderGeometry(0.041, 0.041, 0.024, 24).rotateZ(Math.PI / 2), redRotor, {
    partId: 'magneto_rotor',
    group: 'Zündung',
    pos: [0.068, 0, 0],
    explode: [0.09, 0, 0],
    k: { t: 'rot', c: 0, a: 'X', r: 1 }
  });
  // Primärritzel links + Kupplungskorb (dreht gegenläufig über Primärübersetzung)
  addPart(root, new THREE.CylinderGeometry(0.016, 0.016, 0.014, 16).rotateZ(Math.PI / 2), brass, {
    partId: 'primary_gear',
    group: 'Getriebe',
    pos: [-0.056, 0, 0],
    explode: [-0.08, 0, 0],
    k: { t: 'rot', c: 0, a: 'X', r: 1 }
  });
  addPart(root, new THREE.CylinderGeometry(0.036, 0.036, 0.022, 20).rotateZ(Math.PI / 2), aluCast, {
    partId: 'clutch_basket',
    group: 'Getriebe',
    pos: [-0.056, 0, 0.075],
    explode: [-0.09, 0, 0],
    k: { t: 'rot', c: 0, a: 'X', r: -0.35 }
  });
  // Kettenritzel rechts hinten
  addPart(root, new THREE.CylinderGeometry(0.022, 0.022, 0.008, 14).rotateZ(Math.PI / 2), steel, {
    partId: 'drive_sprocket',
    group: 'Getriebe',
    pos: [0.058, -0.008, 0.105],
    explode: [0.09, 0, 0],
    k: { t: 'rot', c: 0, a: 'X', r: -0.28 }
  });

  // 3. Animierter Kolben + Pleuel (Exakt nach sliderCrank TDC bei deg=0)
  const tdcPinY = rM + rodM;
  addPart(root, new THREE.CylinderGeometry(boreR * 0.94, boreR * 0.94, boreR * 1.15, 24), aluPolished, {
    partId: 'piston_1',
    group: 'Kurbeltrieb',
    pos: [0, tdcPinY, 0],
    explode: [0, 0.08, 0],
    k: { t: 'pis', c: 0 }
  });
  addPart(root, new THREE.BoxGeometry(0.008, rodM, 0.014), steel, {
    partId: 'conrod_1',
    group: 'Kurbeltrieb',
    pos: [0, rM + rodM * 0.5, 0],
    explode: [0, 0.04, 0],
    k: { t: 'rod', c: 0 }
  });

  // 4. Charakteristischer Simson-Kühlrippen-Zylinder & Zylinderkopf
  const cylBaseY = 0.068;
  const cylH = isBB130 ? 0.095 : 0.082;
  const finW = isBB130 ? 0.118 : 0.096;
  const finD = isBB130 ? 0.118 : 0.096;
  const cylMat = isBB130 ? darkCast : aluCast;

  addPart(root, new THREE.CylinderGeometry(boreR + 0.006, boreR + 0.006, cylH, 24), cylMat, {
    partId: 'cylinder_barrel',
    group: 'Zylinder',
    housing: true,
    pos: [0, cylBaseY + cylH * 0.5, 0],
    explode: [0, 0.12, 0]
  });
  const finCount = isBB130 ? 8 : 7;
  for (let i = 0; i < finCount; i++) {
    const fy = cylBaseY + 0.01 + (i / (finCount - 1)) * (cylH - 0.018);
    addPart(root, new THREE.BoxGeometry(finW, 0.004, finD), cylMat, {
      partId: `cylinder_fin_${i + 1}`,
      group: 'Zylinder',
      housing: true,
      pos: [0, fy, 0],
      explode: [0, 0.12, 0]
    });
  }

  // Simson-Zylinderkopf (gefächert, mit großen Kühlrippen + Zündkerze)
  const headY = cylBaseY + cylH + 0.02;
  const headFinW = isBB130 ? 0.128 : 0.108;
  for (let i = 0; i < 4; i++) {
    const hy = headY - 0.012 + i * 0.009;
    addPart(root, new THREE.BoxGeometry(headFinW, 0.0045, headFinW * 1.04), aluPolished, {
      partId: `head_fin_${i + 1}`,
      group: 'Zylinderkopf',
      housing: true,
      pos: [0, hy, 0],
      explode: [0, 0.19, 0]
    });
  }
  addPart(root, new THREE.CylinderGeometry(boreR + 0.01, boreR + 0.014, 0.028, 20), aluPolished, {
    partId: 'cylinder_head',
    group: 'Zylinderkopf',
    housing: true,
    pos: [0, headY, 0],
    explode: [0, 0.19, 0]
  });
  // Zündkerze schräg oben
  addPart(root, new THREE.CylinderGeometry(0.007, 0.007, 0.032, 10), ceramic, {
    partId: 'spark_plug_1',
    group: 'Zündung',
    pos: [0, headY + 0.028, 0.008],
    rot: [0.22, 0, 0],
    explode: [0, 0.25, 0]
  });

  // 5. Vergaser (BVF 16N1 / PWK Flachschieber) hinten am Ansaugstutzen (+Z)
  const carbZ = finD * 0.5 + 0.042;
  const carbY = cylBaseY + cylH * 0.42;
  addPart(root, new THREE.CylinderGeometry(0.014, 0.016, 0.036, 14).rotateX(Math.PI / 2), aluCast, {
    partId: 'intake_stub',
    group: 'Ansaugung',
    pos: [0, carbY, finD * 0.5 + 0.012],
    explode: [0, 0.08, 0.08]
  });
  addPart(root, new THREE.BoxGeometry(0.032, 0.046, 0.038), aluPolished, {
    partId: 'carburetor_body',
    group: 'Ansaugung',
    pos: [0, carbY - 0.006, carbZ],
    explode: [0, 0.08, 0.14]
  });
  // Animierter Gasschieber im Vergaser (hebt sich bei Gas [W]!)
  addPart(root, new THREE.CylinderGeometry(0.009, 0.009, 0.028, 12), brass, {
    partId: 'throttle_slide',
    group: 'Ansaugung',
    pos: [0, carbY + 0.022, carbZ],
    explode: [0, 0.11, 0.14],
    k: { t: 'sl', c: 0, l: 0.015 }
  });

  // 6. Simson Krümmermutter + Auspuffkrümmer vorne (-Z)
  const exhZ = -(finD * 0.5 + 0.014);
  const exhY = cylBaseY + cylH * 0.38;
  addPart(root, new THREE.CylinderGeometry(0.021, 0.021, 0.016, 8).rotateX(Math.PI / 2), chrome, {
    partId: 'exhaust_flange_nut',
    group: 'Abgas',
    pos: [0, exhY, exhZ],
    explode: [0, 0.06, -0.1]
  });
  addPart(root, new THREE.CylinderGeometry(0.014, 0.014, 0.09, 14).rotateX(Math.PI * 0.34), exhaustSteel, {
    partId: 'exhaust_header',
    group: 'Abgas',
    pos: [0, exhY - 0.032, exhZ - 0.035],
    explode: [0, 0.02, -0.14]
  });
  addPart(root, new THREE.CylinderGeometry(0.034, 0.024, 0.16, 18).rotateX(Math.PI / 2), chrome, {
    partId: 'exhaust_reso',
    group: 'Abgas',
    pos: [-0.035, -0.025, -0.01],
    rot: [0, 0.25, 0],
    explode: [-0.06, -0.04, -0.14]
  });

  return { scene };
}
