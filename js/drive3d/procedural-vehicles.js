// Realistische, maßstabsgetreue prozedurale 3D-Fahrzeugmodelle (vehicle-v1-Format):
//   - Simson S51 B2-4 (1,89 m, Radstand 1,21 m, Bananentank mit gebogenem SIMSON-Decal, 4 Blinker)
//   - Simson Schwalbe KR51/2 (2,00 m, Radstand 1,20 m, nahtloses Blechkleid + hinterer Radlauf-Ausschnitt)
//   - Trabant 601 S (3,55 m × 1,51 m × 1,44 m, Radstand 2,02 m, echte Radhäuser, offener Motorraum!)
//   - Bierkasten-Moped (vollständige Achsschenkel-Lenkung mit Spurstangen, hohler Kasten + 12 Flaschen)
//   - Monstertruck (offener Motorraum, hohle Ladefläche, echte Radläufe, 6-71 Kompressor, 4-Link & 8 Federbeine)
// Koordinaten: Front = -X, Heck = +X, Oben = +Y, Links = +Z, Rechts = -Z.
import * as THREE from '../vendor/three/three.module.min.js';
import {
  stdMat,
  paintMat,
  glassMat,
  addMesh,
  addTube,
  addSpring,
  makeSymmetricLoft,
  makeSideFender,
  makeNormalShell,
  makeCurvedDecal,
  makeCurvedFender,
  makeTextCanvasMat,
  makeCarWheel,
  makeSpokedWheel
} from './vehicle-geo.js?v=20261224ap';

// ============================================================================
// 1. SIMSON S51 B2-4 (Maßstabsgetreu: 1,89 m lang, Radstand 1,21 m, Sitzhöhe 0,80 m)
// ============================================================================
function buildSimsonS51() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    id: 'simson-s51',
    hasHood: false,
    hasOpenEngine: true,
    isBike: true,
    wheelRadius: 0.285,
    wheelbase: 1.21,
    steerAxis: [0.91, 0.41, 0],
    exhaustTips: [[0.82, 0.24, -0.17]],
    cameras: {
      cockpitEye: [0.16, 1.24, 0],
      cockpitLook: [-11.8, 0.96, 0],
      hoodEye: [-0.22, 1.12, 0],
      hoodLook: [-12.2, 0.82, 0],
      chaseDist: 3.6,
      chaseHeight: 1.36
    },
    engineRotY: Math.PI / 2,
    engineBay: { min: [-0.32, 0.24, -0.22], max: [0.24, 0.64, 0.22] }
  };

  const frameM = stdMat(0x16191f, 0.38, 0.62);
  const tankM = paintMat(0x15803d, 0.18, 0.28, 1.0, 0.06); // Billardgrün Klarlack
  const chromeM = stdMat(0xe8eef6, 0.09, 0.96);
  const aluM = stdMat(0xb6bec8, 0.3, 0.86);
  const seatM = stdMat(0x181716, 0.78, 0.06);
  const rubberM = stdMat(0x14161a, 0.9, 0.03);
  const amberM = paintMat(0xf59e0b, 0.14, 0.1, 1.0, 0.08);
  const simsonDecalM = makeTextCanvasMat('SIMSON', { bg: '#15803d', fg: '#fef08a', border: '#fef08a', w: 256, h: 64, font: 'bold 42px sans-serif' });
  const s51BadgeM = makeTextCanvasMat('S51 B', { bg: '#15803d', fg: '#f8fafc', border: '#fef08a', w: 128, h: 64, font: 'bold 34px sans-serif' });
  const plateM = makeTextCanvasMat('DDR 51', { bg: '#f8fafc', fg: '#111827', border: '#111827', w: 192, h: 96, font: 'bold 38px sans-serif' });
  const dialM = makeTextCanvasMat('80', { bg: '#f8fafc', fg: '#0f172a', border: '#1e293b', w: 128, h: 128, font: 'bold 48px sans-serif' });

  root.add(makeSpokedWheel('wheel_fl', -0.605, 0.285, 0, 0.285, 0.036));
  root.add(makeSpokedWheel('wheel_rl', 0.605, 0.285, 0, 0.285, 0.039));

  const body = new THREE.Group();
  body.name = 'body';

  // Geschwungener S51-Rohrrahmen (Steuerkopf, Hauptrohr, Motorhalterung, Obergurt)
  addTube(body, [[-0.41, 0.83, 0], [-0.45, 0.67, 0]], 0.022, frameM);
  addTube(body, [[-0.42, 0.78, 0], [-0.08, 0.72, 0], [0.07, 0.44, 0], [0.02, 0.29, 0]], 0.018, frameM);
  addTube(body, [[0.03, 0.69, 0], [0.36, 0.69, 0], [0.69, 0.67, 0]], 0.014, frameM);
  // Motorhalterung (Pratzen vorne & unten) + Hauptständer
  for (const s of [-1, 1]) {
    addTube(body, [[-0.39, 0.68, s * 0.03], [-0.14, 0.29, s * 0.05], [0.04, 0.29, s * 0.05]], 0.012, frameM);
  }
  // Kettenkasten & Kettenschläuche rechts (-Z)
  addMesh(body, new THREE.CylinderGeometry(0.088, 0.088, 0.032, 20).rotateX(Math.PI / 2), rubberM, 0.605, 0.285, -0.074);
  addTube(body, [[0.14, 0.34, -0.068], [0.58, 0.35, -0.074]], 0.012, rubberM);
  addTube(body, [[0.14, 0.27, -0.068], [0.58, 0.22, -0.074]], 0.012, rubberM);

  for (const s of [-1, 1]) {
    addTube(body, [[0.06, 0.305, s * 0.075], [0.605, 0.285, s * 0.084]], 0.013, frameM);
    addTube(body, [[0.05, 0.315, s * 0.08], [0.39, 0.68, s * 0.082]], 0.01, frameM);
    // Federbeine mit Spiral-Chromfedern
    addTube(body, [[0.56, 0.305, s * 0.098], [0.4, 0.67, s * 0.094]], 0.009, chromeM);
    addSpring(body, [0.525, 0.365, s * 0.098], [0.425, 0.61, s * 0.095], 0.022, 0.0046, 8, chromeM);
    // Telegabel mit Tauchrohren, Standrohren & Faltenbälgen
    addTube(body, [[-0.605, 0.285, s * 0.074], [-0.51, 0.525, s * 0.074]], 0.021, aluM);
    addTube(body, [[-0.51, 0.525, s * 0.074], [-0.39, 0.85, s * 0.074]], 0.015, chromeM);
    for (let b = 0; b < 6; b++) {
      const t = b / 5;
      addMesh(body, new THREE.TorusGeometry(0.021, 0.006, 6, 14).rotateX(Math.PI / 2), rubberM, -0.52 + t * 0.055, 0.495 + t * 0.135, s * 0.074, 0, 0, -0.365);
    }
    // Schutzblech-Streben sauber an Gabel-Tauchrohr verschraubt
    addTube(body, [[-0.565, 0.38, s * 0.074], [-0.79, 0.45, s * 0.055]], 0.005, chromeM);
    addTube(body, [[-0.565, 0.38, s * 0.074], [-0.47, 0.56, s * 0.055]], 0.005, chromeM);
    // Fußrasten
    addMesh(body, new THREE.CylinderGeometry(0.013, 0.013, 0.12, 12).rotateX(Math.PI / 2), rubberM, -0.06, 0.265, s * 0.185);
    addMesh(body, new THREE.CylinderGeometry(0.011, 0.011, 0.08, 10).rotateX(Math.PI / 2), rubberM, 0.35, 0.375, s * 0.155);
    // 4× Simson-Blinker
    addTube(body, [[-0.45, 0.74, s * 0.07], [-0.45, 0.74, s * 0.22]], 0.005, chromeM);
    addMesh(body, new THREE.CylinderGeometry(0.024, 0.024, 0.028, 14).rotateZ(Math.PI / 2), frameM, -0.45, 0.74, s * 0.23);
    addMesh(body, new THREE.CylinderGeometry(0.022, 0.022, 0.014, 14).rotateZ(Math.PI / 2), amberM, -0.465, 0.74, s * 0.23);
    addTube(body, [[0.78, 0.64, s * 0.04], [0.78, 0.64, s * 0.2]], 0.005, chromeM);
    addMesh(body, new THREE.CylinderGeometry(0.024, 0.024, 0.028, 14).rotateZ(Math.PI / 2), frameM, 0.78, 0.64, s * 0.21);
    addMesh(body, new THREE.CylinderGeometry(0.022, 0.022, 0.014, 14).rotateZ(Math.PI / 2), amberM, 0.795, 0.64, s * 0.21);
  }

  // Gabelbrücken, Doppel-Cockpit, Lenker, Hebel & Spiegel
  addMesh(body, new THREE.BoxGeometry(0.065, 0.022, 0.19), aluM, -0.4, 0.84, 0, 0, 0, -0.365);
  addMesh(body, new THREE.BoxGeometry(0.065, 0.022, 0.19), aluM, -0.46, 0.68, 0, 0, 0, -0.365);
  for (const dz of [-0.045, 0.045]) {
    addMesh(body, new THREE.CylinderGeometry(0.032, 0.03, 0.034, 18), frameM, -0.42, 0.89, dz, 0, 0, -0.42);
    addMesh(body, new THREE.CylinderGeometry(0.029, 0.029, 0.005, 18), dialM, -0.42 + Math.sin(0.42) * 0.0175, 0.89 + Math.cos(0.42) * 0.0175, dz, 0, 0, -0.42);
  }
  addTube(body, [[-0.39, 0.86, -0.04], [-0.35, 0.94, -0.17], [-0.3, 0.93, -0.34]], 0.011, chromeM);
  addTube(body, [[-0.39, 0.86, 0.04], [-0.35, 0.94, 0.17], [-0.3, 0.93, 0.34]], 0.011, chromeM);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.CylinderGeometry(0.0155, 0.0155, 0.115, 14).rotateX(Math.PI / 2), rubberM, -0.3, 0.93, s * 0.31);
    addTube(body, [[-0.32, 0.925, s * 0.22], [-0.38, 0.92, s * 0.3]], 0.0045, aluM);
  }
  addTube(body, [[-0.33, 0.94, 0.23], [-0.34, 1.09, 0.29]], 0.004, chromeM);
  addMesh(body, new THREE.CylinderGeometry(0.048, 0.048, 0.014, 18).rotateZ(Math.PI / 2), frameM, -0.34, 1.11, 0.3);

  // Gewölbte C-Profil-Schutzbleche
  addMesh(body, makeCurvedFender(0.322, 0.115, 0.028, Math.PI * 0.22, Math.PI * 0.96, 26), aluM, -0.605, 0.285, 0);
  addMesh(body, makeCurvedFender(0.328, 0.125, 0.032, -Math.PI * 0.06, Math.PI * 0.78, 28), aluM, 0.605, 0.285, 0);

  // Authentischer S51 Bananentank (steigt vorne an, verjüngt sich sanft zur Sitzbank) + Benzinhahn
  const tankGeo = makeSymmetricLoft([
    { x: -0.38, profile: [[0.72, 0], [0.73, 0.055], [0.77, 0.075], [0.81, 0.05], [0.825, 0]] },
    { x: -0.30, profile: [[0.70, 0], [0.72, 0.112], [0.78, 0.132], [0.84, 0.095], [0.862, 0]] },
    { x: -0.14, profile: [[0.68, 0], [0.70, 0.114], [0.765, 0.128], [0.83, 0.09], [0.85, 0]] },
    { x: 0.01, profile: [[0.67, 0], [0.68, 0.084], [0.735, 0.092], [0.785, 0.064], [0.80, 0]] },
    { x: 0.08, profile: [[0.68, 0], [0.69, 0.045], [0.725, 0.05], [0.75, 0.032], [0.76, 0]] }
  ], { longSteps: 28 });
  addMesh(body, tankGeo, tankM);
  addMesh(body, new THREE.CylinderGeometry(0.032, 0.034, 0.018, 18), chromeM, -0.25, 0.866, 0, 0, 0, -0.06);
  // Gebogene SIMSON-Decals (schmiegen sich exakt an die Tank-Außenfläche ohne Clipping!)
  for (const s of [-1, 1]) {
    const zTank = (x, _y, u) => {
      // Breite des Tanks zwischen x=-0.30 (z=0.132) und x=-0.08 (z=0.116) + 4mm Sicherheitsabstand
      const base = 0.136 - u * 0.018 + Math.sin(u * Math.PI) * 0.008;
      return base;
    };
    addMesh(body, makeCurvedDecal(-0.29, -0.09, 0.745, 0.795, zTank, s, 12, 4), simsonDecalM);
  }

  // Abgerundeter Herzkasten + gebogene S51-B-Embleme (0 Clipping!)
  const herzGeo = makeSymmetricLoft([
    { x: -0.03, profile: [[0.46, 0], [0.47, 0.075], [0.56, 0.095], [0.65, 0.075], [0.66, 0]] },
    { x: 0.08, profile: [[0.45, 0], [0.47, 0.108], [0.56, 0.118], [0.65, 0.102], [0.665, 0]] },
    { x: 0.21, profile: [[0.47, 0], [0.49, 0.092], [0.56, 0.105], [0.64, 0.088], [0.655, 0]] },
    { x: 0.25, profile: [[0.50, 0], [0.51, 0.055], [0.56, 0.065], [0.62, 0.05], [0.63, 0]] }
  ], { longSteps: 16 });
  addMesh(body, herzGeo, tankM);
  for (const s of [-1, 1]) {
    const zHerz = (_x, _y, u) => 0.122 - Math.abs(u - 0.45) * 0.012;
    addMesh(body, makeCurvedDecal(0.035, 0.155, 0.535, 0.585, zHerz, s, 8, 3), s51BadgeM);
  }

  // Sitzbank + Gepäckträger + Kennzeichenhalter sauber am hinteren Schutzblech
  const seatGeo = makeSymmetricLoft([
    { x: 0.06, profile: [[0.69, 0], [0.70, 0.075], [0.74, 0.085], [0.77, 0.065], [0.785, 0]] },
    { x: 0.24, profile: [[0.69, 0], [0.70, 0.108], [0.75, 0.114], [0.785, 0.092], [0.798, 0]] },
    { x: 0.56, profile: [[0.70, 0], [0.71, 0.104], [0.76, 0.11], [0.795, 0.088], [0.808, 0]] },
    { x: 0.65, profile: [[0.71, 0], [0.72, 0.065], [0.755, 0.072], [0.78, 0.055], [0.79, 0]] }
  ], { longSteps: 18 });
  addMesh(body, seatGeo, seatM);
  addTube(body, [[0.64, 0.72, -0.09], [0.83, 0.72, -0.08], [0.83, 0.72, 0.08], [0.64, 0.72, 0.09]], 0.008, chromeM);
  addTube(body, [[0.64, 0.72, -0.085], [0.74, 0.8, -0.07], [0.74, 0.8, 0.07], [0.64, 0.72, 0.085]], 0.007, chromeM);
  addMesh(body, new THREE.BoxGeometry(0.008, 0.085, 0.135), plateM, 0.88, 0.48, 0, 0, 0, -0.25);

  // Chromauspuff rechts (-Z) mit Haltestrebe zur Soziusfußraste
  addTube(body, [[-0.22, 0.44, -0.01], [-0.28, 0.31, -0.11], [-0.14, 0.22, -0.165], [0.06, 0.23, -0.17]], 0.0155, chromeM);
  const pipeProf = [new THREE.Vector2(0.0155, 0), new THREE.Vector2(0.039, 0.13), new THREE.Vector2(0.039, 0.56), new THREE.Vector2(0.015, 0.69), new THREE.Vector2(0.011, 0.74)];
  const pipeGeo = new THREE.LatheGeometry(pipeProf, 24);
  pipeGeo.rotateZ(-Math.PI / 2);
  addMesh(body, pipeGeo, chromeM, 0.06, 0.23, -0.17, 0, 0, 0.04);
  addTube(body, [[0.35, 0.375, -0.155], [0.42, 0.26, -0.17]], 0.006, chromeM);

  // Scheinwerfertopf mit Chromring & Gabel-Haltestreben + Rücklichthalter hinten
  addMesh(body, new THREE.SphereGeometry(0.076, 22, 16), frameM, -0.455, 0.79, 0);
  addMesh(body, new THREE.TorusGeometry(0.074, 0.009, 10, 26).rotateY(Math.PI / 2), chromeM, -0.522, 0.79, 0);
  for (const s of [-1, 1]) addTube(body, [[-0.415, 0.77, s * 0.074], [-0.455, 0.785, s * 0.068]], 0.006, frameM);
  addMesh(body, new THREE.BoxGeometry(0.06, 0.09, 0.06), frameM, 0.81, 0.61, 0);
  root.add(body);

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.016, 22).rotateZ(Math.PI / 2), stdMat(0xffffff, 0.1, 0.1));
  head.name = 'light_head';
  head.position.set(-0.528, 0.79, 0);
  root.add(head);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.036, 18).rotateZ(Math.PI / 2), stdMat(0xb91c1c, 0.28, 0.1));
  tail.name = 'light_tail';
  tail.position.set(0.84, 0.61, 0);
  root.add(tail);
  const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.038, 16).rotateZ(Math.PI / 2), stdMat(0xff2222, 0.28, 0.1));
  brake.name = 'light_brake';
  brake.position.set(0.845, 0.65, 0);
  root.add(brake);

  const outer = new THREE.Group();
  outer.add(root);
  return { scene: outer };
}

// ============================================================================
// 2. SIMSON SCHWALBE KR51/2 (1,20 m Radstand, nahtlos verbundenes Blechkleid,
//    echter Normalen-Versatz am Knieblech, hinterer Radlauf-Ausschnitt im Panzer!)
// ============================================================================
function buildSimsonSchwalbe() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    id: 'simson-schwalbe',
    hasHood: false,
    isBike: true,
    wheelRadius: 0.275,
    wheelbase: 1.2,
    steerAxis: [0.92, 0.39, 0],
    exhaustTips: [[0.78, 0.22, -0.175]],
    cameras: {
      cockpitEye: [0.16, 1.22, 0],
      cockpitLook: [-11.8, 0.94, 0],
      hoodEye: [-0.25, 1.1, 0],
      hoodLook: [-12.2, 0.82, 0],
      chaseDist: 3.6,
      chaseHeight: 1.36
    },
    engineBay: { min: [-0.26, 0.24, -0.15], max: [0.14, 0.52, 0.15] }
  };

  const paintM = paintMat(0xd97706, 0.2, 0.22, 1.0, 0.07); // Saharabraun
  const creamM = stdMat(0xfef3c7, 0.35, 0.08);
  const chromeM = stdMat(0xe8eef6, 0.1, 0.96);
  const aluM = stdMat(0xb4bcc8, 0.32, 0.82);
  const seatM = stdMat(0x1b1918, 0.8, 0.05);
  const rubberM = stdMat(0x14161a, 0.9, 0.03);
  const amberM = paintMat(0xf59e0b, 0.15, 0.1, 1.0, 0.08);
  const plateM = makeTextCanvasMat('KR 51', { bg: '#f8fafc', fg: '#111827', border: '#111827', w: 192, h: 96, font: 'bold 38px sans-serif' });

  root.add(makeSpokedWheel('wheel_fl', -0.6, 0.275, 0, 0.275, 0.037));
  root.add(makeSpokedWheel('wheel_rl', 0.6, 0.275, 0, 0.275, 0.039));

  const body = new THREE.Group();
  body.name = 'body';

  // Tiefer, breiter Schwalbe-Vorderkotflügel (umschließt das Vorderrad sauber bis zur Schwinge!)
  const fFender = makeCurvedFender(0.325, 0.165, 0.068, Math.PI * 0.15, Math.PI * 0.94, 28);
  addMesh(body, fFender, paintM, -0.6, 0.275, 0);
  // Geschobene Kurzschwinge vorne (Schwalbe-typische Schwingenträger-Optik!)
  for (const s of [-1, 1]) {
    addTube(body, [[-0.6, 0.275, s * 0.08], [-0.46, 0.32, s * 0.08], [-0.44, 0.56, s * 0.075]], 0.015, paintM);
    addTube(body, [[-0.56, 0.32, s * 0.082], [-0.47, 0.52, s * 0.082]], 0.012, chromeM);
  }

  // Echt-Normalen-geschaltes V-förmiges Knieblech (sauberer oberer & unterer Rand, keine Verzerrung!)
  const kneeShield = makeNormalShell([
    { x: -0.43, pts: [[0.23, 0.0], [0.23, 0.12], [0.24, 0.22], [0.26, 0.25]] },
    { x: -0.50, pts: [[0.46, 0.0], [0.46, 0.14], [0.46, 0.24], [0.45, 0.265]] },
    { x: -0.54, pts: [[0.69, 0.0], [0.69, 0.13], [0.68, 0.21], [0.66, 0.23]] },
    { x: -0.46, pts: [[0.82, 0.0], [0.81, 0.10], [0.79, 0.15], [0.77, 0.165]] }
  ], { longSteps: 22, thickness: 0.022 });
  addMesh(body, kneeShield, paintM);
  // Feiner schwarzer Keder an der Knieblechkante
  for (const s of [-1, 1]) {
    addTube(body, [[-0.43, 0.24, s * 0.245], [-0.39, 0.68, s * 0.225], [-0.46, 0.80, s * 0.165]], 0.0055, rubberM);
  }

  // Aerodynamisch gewölbte Lampenmaske & Lenkerblech (nahtlos mit Knieblech verschmolzen!)
  const maskGeo = makeSymmetricLoft([
    { x: -0.62, profile: [[0.71, 0], [0.73, 0.068], [0.81, 0.084], [0.89, 0.06], [0.91, 0]] },
    { x: -0.52, profile: [[0.62, 0], [0.65, 0.11], [0.80, 0.128], [0.93, 0.095], [0.955, 0]] },
    { x: -0.35, profile: [[0.64, 0], [0.66, 0.105], [0.81, 0.118], [0.92, 0.088], [0.945, 0]] },
    { x: -0.28, profile: [[0.74, 0], [0.75, 0.065], [0.82, 0.075], [0.88, 0.052], [0.895, 0]] }
  ], { longSteps: 20 });
  addMesh(body, maskGeo, paintM);
  // Alugitter-Hupe unter Scheinwerfer + Parkleuchte oben
  addMesh(body, new THREE.CylinderGeometry(0.032, 0.032, 0.016, 18).rotateZ(Math.PI / 2), chromeM, -0.555, 0.62, 0);
  addMesh(body, new THREE.SphereGeometry(0.018, 12, 10), creamM, -0.42, 0.96, 0);

  // Nahtloser Motortunnel (reicht komplett von Knieblech x=-0.49 bis in den Panzer x=+0.22!)
  const tunnelGeo = makeSymmetricLoft([
    { x: -0.49, profile: [[0.23, 0], [0.24, 0.105], [0.40, 0.115], [0.51, 0.08], [0.53, 0]] },
    { x: -0.14, profile: [[0.23, 0], [0.24, 0.115], [0.42, 0.125], [0.54, 0.088], [0.56, 0]] },
    { x: 0.22, profile: [[0.25, 0], [0.27, 0.145], [0.47, 0.165], [0.63, 0.12], [0.66, 0]] }
  ], { longSteps: 18 });
  addMesh(body, tunnelGeo, paintM);
  // Schwarzer Gummikeder am Übergang Motortunnel -> Panzer & Trittbretter
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.54, 0.018, 0.155), aluM, -0.14, 0.24, s * 0.175);
    addMesh(body, new THREE.BoxGeometry(0.5, 0.012, 0.128), rubberM, -0.14, 0.252, s * 0.175);
  }

  // Ikonischer Schwalbe-Panzer MIT ECHTEM RADLAUF-AUSSCHNITT hinten (arches)!
  const panzerGeo = makeSymmetricLoft([
    { x: 0.04, profile: [[0.25, 0], [0.27, 0.155], [0.48, 0.19], [0.65, 0.155], [0.68, 0]] },
    { x: 0.30, profile: [[0.28, 0], [0.30, 0.185], [0.51, 0.215], [0.68, 0.168], [0.71, 0]] },
    { x: 0.62, profile: [[0.32, 0], [0.34, 0.18], [0.52, 0.205], [0.67, 0.15], [0.70, 0]] },
    { x: 0.88, profile: [[0.38, 0], [0.40, 0.125], [0.52, 0.145], [0.62, 0.10], [0.65, 0]] },
    { x: 0.96, profile: [[0.44, 0], [0.46, 0.055], [0.52, 0.065], [0.57, 0.042], [0.59, 0]] }
  ], {
    longSteps: 32,
    arches: [{ x: 0.6, y: 0.275, r: 0.31, zMin: 0 }]
  });
  addMesh(body, panzerGeo, paintM);
  addTube(body, [[0.62, 0.705, 0], [0.85, 0.665, 0], [0.955, 0.58, 0]], 0.007, paintM);

  // Sitzbank sitzt bündig ohne Spalt auf dem Panzer!
  const seatGeo = makeSymmetricLoft([
    { x: 0.06, profile: [[0.64, 0], [0.65, 0.095], [0.72, 0.108], [0.76, 0.075], [0.775, 0]] },
    { x: 0.36, profile: [[0.66, 0], [0.67, 0.132], [0.75, 0.138], [0.79, 0.105], [0.805, 0]] },
    { x: 0.62, profile: [[0.66, 0], [0.67, 0.122], [0.74, 0.128], [0.78, 0.092], [0.795, 0]] },
    { x: 0.68, profile: [[0.66, 0], [0.67, 0.068], [0.725, 0.075], [0.75, 0.052], [0.765, 0]] }
  ], { longSteps: 18 });
  addMesh(body, seatGeo, seatM);
  addTube(body, [[0.64, 0.71, -0.095], [0.87, 0.68, -0.085], [0.87, 0.68, 0.085], [0.64, 0.71, 0.095]], 0.008, chromeM);
  // Rücklichtgehäuse, Kennzeichen & Spritzschutz sauber hinten am Panzer
  addMesh(body, new THREE.CylinderGeometry(0.052, 0.056, 0.04, 18).rotateZ(Math.PI / 2), aluM, 0.945, 0.54, 0);
  addMesh(body, new THREE.BoxGeometry(0.008, 0.085, 0.135), plateM, 0.955, 0.43, 0, 0, 0, -0.15);
  addMesh(body, new THREE.BoxGeometry(0.014, 0.12, 0.14), rubberM, 0.91, 0.34, 0, 0, 0, -0.25);

  // Lenkergriffe (Elfenbein), Ochsenaugen-Blinker & Spiegel
  addMesh(body, new THREE.CylinderGeometry(0.015, 0.015, 0.64, 14).rotateX(Math.PI / 2), creamM, -0.35, 0.9, 0);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.CylinderGeometry(0.021, 0.021, 0.042, 14).rotateX(Math.PI / 2), amberM, -0.35, 0.9, s * 0.34);
  }
  addTube(body, [[-0.36, 0.91, 0.22], [-0.37, 1.06, 0.29]], 0.004, chromeM);
  addMesh(body, new THREE.CylinderGeometry(0.045, 0.045, 0.012, 18).rotateZ(Math.PI / 2), chromeM, -0.37, 1.08, 0.3);
  addMesh(body, new THREE.TorusGeometry(0.073, 0.01, 10, 24).rotateY(Math.PI / 2), chromeM, -0.618, 0.815, 0);

  const pipeProf = [new THREE.Vector2(0.014, 0), new THREE.Vector2(0.036, 0.12), new THREE.Vector2(0.036, 0.56), new THREE.Vector2(0.014, 0.68)];
  const pipeGeo = new THREE.LatheGeometry(pipeProf, 22);
  pipeGeo.rotateZ(-Math.PI / 2);
  addMesh(body, pipeGeo, chromeM, 0.08, 0.22, -0.175);
  root.add(body);

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.02, 20).rotateZ(Math.PI / 2), stdMat(0xffffff, 0.12, 0.1));
  head.name = 'light_head';
  head.position.set(-0.625, 0.815, 0);
  root.add(head);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.032, 18).rotateZ(Math.PI / 2), stdMat(0xb91c1c, 0.28, 0.1));
  tail.name = 'light_tail';
  tail.position.set(0.955, 0.53, 0);
  root.add(tail);
  const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.035, 16).rotateZ(Math.PI / 2), stdMat(0xff2222, 0.28, 0.1));
  brake.name = 'light_brake';
  brake.position.set(0.96, 0.565, 0);
  root.add(brake);

  const outer = new THREE.Group();
  outer.add(root);
  return { scene: outer };
}

// ============================================================================
// 3. TRABANT 601 S (Exakte Werksmaße: 3,55 m × 1,51 m × 1,44 m, Radstand 2,02 m,
//    ECHTE Radhaus-Ausschnitte ohne Durchdringung + ECHTER offener Motorraum unter Haube!)
// ============================================================================
function buildTrabant601() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    id: 'trabant-601',
    hasHood: true,
    isBike: false,
    wheelRadius: 0.285,
    wheelbase: 2.02,
    hoodOpenRad: -0.82,
    steerAxis: [0.92, 0.39, 0], // Echte Lenksäulenachse (nicht vertikal!)
    exhaustTips: [[1.78, 0.22, -0.44]],
    cameras: {
      cockpitEye: [0.16, 1.16, 0.34],
      cockpitLook: [-11.8, 0.92, 0.34],
      hoodEye: [-0.52, 1.18, 0],
      hoodLook: [-12.5, 0.88, 0],
      chaseDist: 5.0,
      chaseHeight: 1.76
    },
    engineBay: { min: [-1.52, 0.24, -0.36], max: [-0.78, 0.75, 0.36] }
  };

  const papyrusM = paintMat(0xe7e1cc, 0.22, 0.12, 1.0, 0.09);
  const skyBlueM = paintMat(0x7dd3fc, 0.18, 0.16, 1.0, 0.07);
  const chromeM = stdMat(0xe8eef6, 0.09, 0.96);
  const darkM = stdMat(0x16191f, 0.68, 0.15);
  const wellM = stdMat(0x0b0d11, 0.95, 0.02);
  const interiorM = stdMat(0x523928, 0.84, 0.05);
  const amberM = paintMat(0xf59e0b, 0.14, 0.1, 1.0, 0.08);
  const winM = glassMat(0x1e293b, 0.44);
  const plateM = makeTextCanvasMat('IA 60-12', { bg: '#f8fafc', fg: '#111827', border: '#111827', w: 256, h: 64, font: 'bold 38px sans-serif' });

  // Werks-Spurweite: vorne 1,21 m (z=±0,655 inkl. Radbreite), hinten 1,26 m (z=±0,67)
  root.add(makeCarWheel('wheel_fl', -1.01, 0.285, 0.655, 0.285, 0.155, { rimColor: 0xd8dce2, hubcap: true }));
  root.add(makeCarWheel('wheel_fr', -1.01, 0.285, -0.655, 0.285, 0.155, { rimColor: 0xd8dce2, hubcap: true }));
  root.add(makeCarWheel('wheel_rl', 1.01, 0.285, 0.665, 0.285, 0.155, { rimColor: 0xd8dce2, hubcap: true }));
  root.add(makeCarWheel('wheel_rr', 1.01, 0.285, -0.665, 0.285, 0.155, { rimColor: 0xd8dce2, hubcap: true }));

  const body = new THREE.Group();
  body.name = 'body';

  // 1) OFFENER MOTORRAUM VORNE: separater linker & rechter Frontkotflügel MIT ECHTEM RADHAUS-AUSSCHNITT!
  for (const s of [-1, 1]) {
    const fenderGeo = makeSideFender(-1.74, -0.64, {
      yBottom: 0.24,
      yTopFn: (x) => 0.80 + (x + 0.64) * 0.045, // leicht abfallend zur Front
      zInner: 0.44,
      zOuterFn: (x) => 0.755 - Math.max(0, -1.48 - x) * 0.16,
      arch: { x: -1.01, y: 0.285, r: 0.345 },
      stepsX: 28
    });
    if (s < 0) {
      fenderGeo.scale(1, 1, -1);
      // Winding umkehren nach Z-Spiegelung
      const idx = fenderGeo.getIndex();
      for (let i = 0; i < idx.count; i += 3) {
        const tmp = idx.getX(i + 1);
        idx.setX(i + 1, idx.getX(i + 2));
        idx.setX(i + 2, tmp);
      }
      fenderGeo.computeVertexNormals();
    }
    addMesh(body, fenderGeo, papyrusM);
  }
  // Dunkle Motorraum-Wanne (Unterboden, Spritzwand & geschlossene Frontmaske) – Motor sichtbar bei geöffneter Haube!
  addMesh(body, new THREE.BoxGeometry(1.06, 0.04, 0.92), wellM, -1.2, 0.23, 0);
  addMesh(body, new THREE.BoxGeometry(0.06, 0.54, 0.94), wellM, -0.66, 0.52, 0);
  addMesh(body, new THREE.BoxGeometry(0.09, 0.52, 1.38), papyrusM, -1.70, 0.52, 0); // Volle Frontmaske bis hinter die Lampen!
  // Geschlossene Heckschürze & Kofferraum-Rückwand (keine Lücke unter der Stoßstange!)
  addMesh(body, new THREE.BoxGeometry(0.08, 0.44, 1.34), papyrusM, 1.74, 0.51, 0);
  addMesh(body, new THREE.BoxGeometry(0.03, 0.025, 0.14), chromeM, 1.795, 0.68, 0); // Kofferraumgriff

  // 2) MITTEL- & HECKKAROSSERIE (x = -0,68 .. +1,76) MIT ECHTEM HINTEREM RADHAUS-AUSSCHNITT!
  const midRearGeo = makeSymmetricLoft([
    { x: -0.68, profile: [[0.23, 0], [0.25, 0.69], [0.53, 0.76], [0.76, 0.735], [0.82, 0.58], [0.83, 0]] },
    { x: 0.42, profile: [[0.23, 0], [0.25, 0.69], [0.53, 0.76], [0.76, 0.73], [0.82, 0.58], [0.82, 0]] },
    { x: 1.01, profile: [[0.24, 0], [0.26, 0.68], [0.53, 0.755], [0.76, 0.725], [0.81, 0.54], [0.80, 0]] },
    { x: 1.60, profile: [[0.27, 0], [0.29, 0.64], [0.53, 0.725], [0.75, 0.69], [0.78, 0.50], [0.75, 0]] },
    { x: 1.77, profile: [[0.30, 0], [0.31, 0.58], [0.51, 0.67], [0.71, 0.64], [0.74, 0.48], [0.71, 0]] }
  ], {
    longSteps: 36,
    arches: [{ x: 1.01, y: 0.285, r: 0.345, zMin: 0.48 }]
  });
  addMesh(body, midRearGeo, papyrusM);

  // Dezente Radlauf-Lippen + innenliegende Radhaus-Rückwände (von hinten unsichtbar!)
  for (const ax of [-1.01, 1.01]) {
    for (const s of [-1, 1]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.022, 10, 28, Math.PI), papyrusM);
      arch.position.set(ax, 0.285, s * 0.745);
      body.add(arch);
    }
  }

  // Charakteristische Trabant-601-Heckflossen, Rückleuchtensockel & bündige Front-Scheinwerfertöpfe!
  for (const s of [-1, 1]) {
    const finGeo = makeSymmetricLoft([
      { x: 1.08, profile: [[0.75, 0], [0.78, 0.042], [0.81, 0.025], [0.815, 0]] },
      { x: 1.50, profile: [[0.73, 0], [0.78, 0.056], [0.845, 0.036], [0.855, 0]] },
      { x: 1.76, profile: [[0.68, 0], [0.75, 0.055], [0.83, 0.035], [0.84, 0]] }
    ], { longSteps: 14 });
    addMesh(body, finGeo, papyrusM, 0, 0, s * 0.645);
    // Verchromter Rückleuchten-Rahmen + oberer Blinker an den Heckflossen
    addMesh(body, new THREE.BoxGeometry(0.05, 0.24, 0.088), chromeM, 1.78, 0.66, s * 0.645);
    addMesh(body, new THREE.BoxGeometry(0.045, 0.06, 0.072), amberM, 1.795, 0.585, s * 0.645);

    // Geschlossener Lampentopf + Chrom-Lampenring + Blinker vorne
    addMesh(body, new THREE.CylinderGeometry(0.112, 0.118, 0.12, 22).rotateZ(Math.PI / 2), papyrusM, -1.70, 0.635, s * 0.56);
    addMesh(body, new THREE.TorusGeometry(0.105, 0.015, 10, 26).rotateY(Math.PI / 2), chromeM, -1.760, 0.635, s * 0.56);
    addMesh(body, new THREE.BoxGeometry(0.04, 0.042, 0.105), amberM, -1.765, 0.475, s * 0.56);
  }

  // 3) AUTHENTISCH HOHES TRABANT-GREENHOUSE (Glas bleibt streng UNTER der blauen Dachschale!)
  const cabinGlassGeo = makeSymmetricLoft([
    { x: -0.65, profile: [[0.82, 0], [0.83, 0.625], [0.87, 0.605], [0.89, 0]] },
    { x: -0.42, profile: [[0.84, 0], [0.85, 0.635], [1.31, 0.54], [1.325, 0]] },
    { x: 0.25, profile: [[0.84, 0], [0.85, 0.64], [1.34, 0.545], [1.355, 0]] },
    { x: 0.86, profile: [[0.84, 0], [0.85, 0.625], [1.305, 0.535], [1.32, 0]] },
    { x: 1.11, profile: [[0.81, 0], [0.82, 0.605], [0.87, 0.585], [0.89, 0]] }
  ], { longSteps: 20 });
  addMesh(body, cabinGlassGeo, winM);

  const roofGeo = makeNormalShell([
    { x: -0.45, pts: [[1.385, 0.0], [1.38, 0.28], [1.358, 0.49], [1.33, 0.575]] },
    { x: -0.05, pts: [[1.44, 0.0], [1.432, 0.3], [1.405, 0.51], [1.365, 0.59]] },
    { x: 0.45, pts: [[1.435, 0.0], [1.428, 0.3], [1.398, 0.505], [1.36, 0.585]] },
    { x: 0.90, pts: [[1.375, 0.0], [1.368, 0.27], [1.345, 0.47], [1.318, 0.56]] }
  ], { longSteps: 20, thickness: 0.044 });
  addMesh(body, roofGeo, skyBlueM);

  // Schlanke A-, B- und C-Säulen, Chrom-Regenrinne, sauber anliegende Zierleisten, Türgriffe & Spiegel
  for (const s of [-1, 1]) {
    addTube(body, [[-0.65, 0.81, s * 0.645], [-0.42, 1.34, s * 0.555]], 0.026, papyrusM);
    addTube(body, [[0.22, 0.82, s * 0.655], [0.22, 1.37, s * 0.565]], 0.022, papyrusM);
    addTube(body, [[1.09, 0.80, s * 0.635], [0.86, 1.33, s * 0.55]], 0.044, papyrusM);
    addTube(body, [[-0.44, 1.33, s * 0.575], [0.22, 1.365, s * 0.59], [0.89, 1.32, s * 0.56]], 0.011, chromeM);
    addTube(body, [[-1.48, 0.65, s * 0.745], [0.0, 0.66, s * 0.76], [1.56, 0.65, s * 0.72]], 0.011, chromeM);
    addMesh(body, new THREE.BoxGeometry(0.11, 0.02, 0.028), chromeM, 0.14, 0.73, s * 0.75);
  }
  addTube(body, [[-0.55, 0.85, 0.68], [-0.52, 0.94, 0.78]], 0.008, chromeM);
  addMesh(body, new THREE.BoxGeometry(0.035, 0.075, 0.125), chromeM, -0.52, 0.96, 0.8);
  for (const wz of [-0.22, 0.18]) addTube(body, [[-0.64, 0.84, wz], [-0.52, 1.08, wz + 0.17]], 0.007, darkM);

  // Innenraum: Sitze mit Kopfstützen, innenliegendes Armaturenbrett (hinter Scheibe!) & Lenkrad
  for (const sz of [-0.3, 0.3]) {
    addMesh(body, new THREE.BoxGeometry(0.42, 0.12, 0.44), interiorM, 0.02, 0.6, sz);
    addMesh(body, new THREE.BoxGeometry(0.14, 0.48, 0.42), interiorM, 0.2, 0.86, sz, 0, 0, -0.2);
    addMesh(body, new THREE.BoxGeometry(0.09, 0.14, 0.2), interiorM, 0.26, 1.14, sz);
  }
  addMesh(body, new THREE.BoxGeometry(0.22, 0.12, 1.06), darkM, -0.44, 0.80, 0);
  const steer = new THREE.Group();
  steer.name = 'steering_wheel';
  steer.position.set(-0.32, 0.96, 0.3);
  addMesh(steer, new THREE.TorusGeometry(0.145, 0.015, 10, 24).rotateY(Math.PI / 2), darkM, 0, 0, 0, 0, 0, 0.401);
  addMesh(steer, new THREE.BoxGeometry(0.02, 0.025, 0.28), chromeM, 0, 0, 0, 0, 0, 0.401);
  root.add(steer);

  // Frontgrill mit Chromrahmen, horizontalen Lamellen, Sachsenring-S, Chromstoßstangen & DDR-Kennzeichen!
  addMesh(body, new THREE.BoxGeometry(0.07, 0.24, 0.84), chromeM, -1.745, 0.56, 0);
  addMesh(body, new THREE.BoxGeometry(0.075, 0.195, 0.78), darkM, -1.752, 0.56, 0);
  for (let i = -2; i <= 2; i++) addMesh(body, new THREE.BoxGeometry(0.085, 0.012, 0.76), chromeM, -1.756, 0.56 + i * 0.036, 0);
  addMesh(body, new THREE.TorusGeometry(0.055, 0.011, 10, 20).rotateY(Math.PI / 2), chromeM, -1.798, 0.56, 0);
  addTube(body, [[-1.62, 0.33, -0.73], [-1.83, 0.33, -0.62], [-1.85, 0.33, 0], [-1.83, 0.33, 0.62], [-1.62, 0.33, 0.73]], 0.044, chromeM);
  addTube(body, [[1.62, 0.33, -0.71], [1.84, 0.33, -0.6], [1.86, 0.33, 0], [1.84, 0.33, 0.6], [1.62, 0.33, 0.71]], 0.044, chromeM);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.11, 0.15, 0.055), darkM, -1.86, 0.35, s * 0.42);
    addMesh(body, new THREE.BoxGeometry(0.11, 0.15, 0.055), darkM, 1.87, 0.35, s * 0.42);
  }
  addMesh(body, new THREE.BoxGeometry(0.015, 0.095, 0.42), plateM, -1.9, 0.33, 0); // Sauber VOR der Stoßstange lesbar!
  addMesh(body, new THREE.BoxGeometry(0.015, 0.095, 0.42), plateM, 1.79, 0.55, 0); // Sauber AUF der Heckwand!
  addMesh(body, new THREE.CylinderGeometry(0.022, 0.022, 0.25, 14).rotateZ(Math.PI / 2), chromeM, 1.72, 0.22, -0.44);
  root.add(body);

  // Bündig sitzende, zu öffnende Motorhaube über dem OFFENEN Motorraum!
  const hood = new THREE.Group();
  hood.name = 'hood';
  hood.position.set(-0.66, 0.805, 0);
  const hoodShell = makeNormalShell([
    { x: -1.07, pts: [[-0.042, 0.0], [-0.045, 0.25], [-0.052, 0.44], [-0.058, 0.485]] },
    { x: -0.52, pts: [[0.016, 0.0], [0.012, 0.26], [-0.002, 0.45], [-0.015, 0.495]] },
    { x: 0.0, pts: [[0.018, 0.0], [0.015, 0.26], [0.004, 0.46], [-0.006, 0.50]] }
  ], { longSteps: 14, thickness: 0.024 });
  addMesh(hood, hoodShell, papyrusM);
  addTube(hood, [[-1.04, -0.036, 0], [-0.52, 0.023, 0], [-0.04, 0.025, 0]], 0.01, chromeM);
  root.add(hood);

  // Beleuchtung
  const head = new THREE.Group();
  head.name = 'light_head';
  addMesh(head, new THREE.CylinderGeometry(0.098, 0.098, 0.025, 22).rotateZ(Math.PI / 2), stdMat(0xffffff, 0.1, 0.1), -1.762, 0.635, 0.56);
  addMesh(head, new THREE.CylinderGeometry(0.098, 0.098, 0.025, 22).rotateZ(Math.PI / 2), stdMat(0xffffff, 0.1, 0.1), -1.762, 0.635, -0.56);
  root.add(head);
  const tail = new THREE.Group();
  tail.name = 'light_tail';
  for (const s of [-1, 1]) addMesh(tail, new THREE.BoxGeometry(0.035, 0.18, 0.072), stdMat(0xb91c1c, 0.25, 0.1), 1.8, 0.67, s * 0.645);
  root.add(tail);
  const brake = new THREE.Group();
  brake.name = 'light_brake';
  for (const s of [-1, 1]) addMesh(brake, new THREE.BoxGeometry(0.04, 0.075, 0.064), stdMat(0xff2222, 0.25, 0.1), 1.805, 0.72, s * 0.645);
  root.add(brake);

  const outer = new THREE.Group();
  outer.add(root);
  return { scene: outer };
}

// ============================================================================
// 4. BIERKASTEN-MOPED (Echte Achsschenkel + Spurstangen, hohler Bierkasten + 12 Flaschen)
// ============================================================================
function buildBierkastenMoped() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    id: 'bierkasten-moped',
    hasHood: false,
    isBike: false,
    wheelRadius: 0.165,
    wheelbase: 1.08,
    steerAxis: [0, 1, 0],
    exhaustTips: [[0.58, 0.27, -0.3]],
    cameras: {
      cockpitEye: [0.22, 0.96, 0],
      cockpitLook: [-11.8, 0.7, 0],
      hoodEye: [-0.2, 0.82, 0],
      hoodLook: [-12.2, 0.58, 0],
      chaseDist: 3.2,
      chaseHeight: 1.25
    },
    engineBay: { min: [-0.22, 0.19, -0.17], max: [0.22, 0.44, 0.17] }
  };

  const frameM = stdMat(0x181c24, 0.42, 0.68);
  const crateM = paintMat(0x15803d, 0.35, 0.08, 0.5, 0.28);
  const crateDarkM = stdMat(0x14532d, 0.55, 0.06);
  const bottleM = paintMat(0x78350f, 0.12, 0.08, 1.0, 0.06);
  const labelM = stdMat(0xfef3c7, 0.55, 0.04);
  const capM = stdMat(0xfacc15, 0.22, 0.78);
  const seatM = stdMat(0x191817, 0.8, 0.06);
  const chromeM = stdMat(0xe8eef6, 0.1, 0.96);
  const aluM = stdMat(0xb6bec8, 0.28, 0.86);
  const rubberM = stdMat(0x14161a, 0.9, 0.04);
  const logoM = makeTextCanvasMat('PILSENER', { bg: '#15803d', fg: '#fef08a', border: '#fef08a', w: 256, h: 96, font: 'bold 40px sans-serif' });

  root.add(makeCarWheel('wheel_fl', -0.54, 0.165, 0.39, 0.165, 0.135, { rimColor: 0xf59e0b, hubcap: false, spokes: 5, lugs: 3 }));
  root.add(makeCarWheel('wheel_fr', -0.54, 0.165, -0.39, 0.165, 0.135, { rimColor: 0xf59e0b, hubcap: false, spokes: 5, lugs: 3 }));
  root.add(makeCarWheel('wheel_rl', 0.54, 0.175, 0.43, 0.175, 0.17, { rimColor: 0xf59e0b, hubcap: false, spokes: 5, lugs: 3 }));
  root.add(makeCarWheel('wheel_rr', 0.54, 0.175, -0.43, 0.175, 0.17, { rimColor: 0xf59e0b, hubcap: false, spokes: 5, lugs: 3 }));

  const body = new THREE.Group();
  body.name = 'body';

  // Geschweißter Kart-Rohrrahmen + Quertraverse + vollständige Achsschenkel-Lenkung!
  addTube(body, [[-0.64, 0.16, -0.22], [-0.66, 0.16, 0.22], [-0.52, 0.16, 0.28], [0.54, 0.175, 0.28], [0.58, 0.175, -0.28], [-0.52, 0.16, -0.28], [-0.64, 0.16, -0.22]], 0.017, frameM);
  addTube(body, [[-0.54, 0.165, -0.39], [-0.54, 0.165, 0.39]], 0.016, frameM); // Durchgehende Vorderachse bis in die Radnaben!
  addTube(body, [[-0.45, 0.16, -0.28], [-0.45, 0.16, 0.28]], 0.014, frameM); // Lenksäulen-Querträger!
  addTube(body, [[0.54, 0.175, -0.43], [0.54, 0.175, 0.43]], 0.02, chromeM); // Durchgehende Hinterachse bis in die Radnaben!
  // Achsschenkel & Spurstangen zur Lenksäule (kein schwebendes Teil mehr!)
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.CylinderGeometry(0.014, 0.014, 0.09, 10), aluM, -0.54, 0.175, s * 0.31);
    addTube(body, [[-0.45, 0.18, 0], [-0.48, 0.17, s * 0.31]], 0.008, chromeM); // Spurstange
    addTube(body, [[-0.3, 0.16, s * 0.28], [-0.24, 0.19, s * 0.42], [0.24, 0.19, s * 0.42], [0.3, 0.17, s * 0.28]], 0.012, chromeM);
    addMesh(body, new THREE.BoxGeometry(0.045, 0.11, 0.04), aluM, -0.49, 0.23, s * 0.22, 0, 0, -0.35);
  }
  addMesh(body, new THREE.CylinderGeometry(0.088, 0.088, 0.01, 20).rotateX(Math.PI / 2), aluM, 0.54, 0.175, -0.18);
  addMesh(body, new THREE.CylinderGeometry(0.082, 0.082, 0.012, 20).rotateX(Math.PI / 2), chromeM, 0.54, 0.175, 0.18);

  // Hohler Bierkasten + Flaschenfächer + 12 Flaschen + gepolsterte Sitzauflage
  addMesh(body, new THREE.BoxGeometry(0.58, 0.028, 0.44), crateDarkM, 0.06, 0.2, 0);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.58, 0.3, 0.026), crateM, 0.06, 0.35, s * 0.207);
    addMesh(body, new THREE.BoxGeometry(0.6, 0.032, 0.036), crateM, 0.06, 0.505, s * 0.207);
    for (let r = -2; r <= 2; r++) addMesh(body, new THREE.BoxGeometry(0.016, 0.27, 0.034), crateDarkM, 0.06 + r * 0.11, 0.35, s * 0.207);
    const dec = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.11), logoM);
    dec.position.set(0.06, 0.34, s * 0.226);
    dec.rotation.y = s > 0 ? 0 : Math.PI;
    body.add(dec);
  }
  addMesh(body, new THREE.BoxGeometry(0.026, 0.3, 0.44), crateM, -0.22, 0.35, 0);
  addMesh(body, new THREE.BoxGeometry(0.026, 0.3, 0.44), crateM, 0.34, 0.35, 0);
  addMesh(body, new THREE.BoxGeometry(0.036, 0.032, 0.45), crateM, -0.22, 0.505, 0);
  addMesh(body, new THREE.BoxGeometry(0.036, 0.032, 0.45), crateM, 0.34, 0.505, 0);

  const bottleProf = [
    new THREE.Vector2(0, 0), new THREE.Vector2(0.031, 0), new THREE.Vector2(0.031, 0.13),
    new THREE.Vector2(0.016, 0.19), new THREE.Vector2(0.013, 0.24), new THREE.Vector2(0.015, 0.248), new THREE.Vector2(0, 0.248)
  ];
  const bottleGeo = new THREE.LatheGeometry(bottleProf, 14);
  for (let ix = 0; ix < 3; ix++) {
    for (let iz = 0; iz < 4; iz++) {
      const bx = -0.165 + ix * 0.088, bz = -0.135 + iz * 0.09;
      addMesh(body, bottleGeo, bottleM, bx, 0.33, bz);
      addMesh(body, new THREE.CylinderGeometry(0.0315, 0.0315, 0.055, 12), labelM, bx, 0.42, bz);
      addMesh(body, new THREE.CylinderGeometry(0.0155, 0.0155, 0.01, 10), capM, bx, 0.582, bz);
    }
  }

  const padGeo = makeSymmetricLoft([
    { x: 0.06, profile: [[0.51, 0], [0.52, 0.17], [0.565, 0.175], [0.585, 0.12], [0.59, 0]] },
    { x: 0.20, profile: [[0.51, 0], [0.52, 0.195], [0.57, 0.2], [0.595, 0.14], [0.60, 0]] },
    { x: 0.35, profile: [[0.51, 0], [0.52, 0.18], [0.57, 0.185], [0.59, 0.13], [0.595, 0]] }
  ], { longSteps: 12 });
  addMesh(body, padGeo, seatM);

  // Lenksäule sauber auf Querträger gelagert + BMX-Lenker + Auspuff
  addTube(body, [[-0.45, 0.16, 0], [-0.31, 0.72, 0]], 0.015, chromeM);
  addTube(body, [[-0.31, 0.72, -0.3], [-0.31, 0.72, 0.3]], 0.012, chromeM);
  addTube(body, [[-0.31, 0.65, -0.14], [-0.31, 0.65, 0.14]], 0.009, chromeM);
  for (const s of [-1, 1]) addMesh(body, new THREE.CylinderGeometry(0.016, 0.016, 0.11, 12).rotateX(Math.PI / 2), rubberM, -0.31, 0.72, s * 0.26);
  addTube(body, [[0.0, 0.25, -0.22], [0.22, 0.24, -0.3], [0.56, 0.27, -0.3]], 0.024, chromeM);
  root.add(body);

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.028, 18).rotateZ(Math.PI / 2), stdMat(0xffffff, 0.12, 0.1));
  head.name = 'light_head';
  head.position.set(-0.46, 0.56, 0);
  root.add(head);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.055, 0.18), stdMat(0xb91c1c, 0.28, 0.1));
  tail.name = 'light_tail';
  tail.position.set(0.6, 0.24, 0);
  root.add(tail);

  const outer = new THREE.Group();
  outer.add(root);
  return { scene: outer };
}

// ============================================================================
// 5. MONSTERTRUCK (Offener Motorraum, echte Radläufe, hohle Pickup-Ladefläche,
//    detaillierter Chrom-6-71-Blower-Scoop, glatte V-Chevron-Monsterreifen!)
// ============================================================================
function buildMonstertruck() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    id: 'monstertruck',
    hasHood: true,
    isBike: false,
    wheelRadius: 0.62,
    wheelbase: 2.86,
    hoodOpenRad: -0.78,
    steerAxis: [0.92, 0.39, 0],
    exhaustTips: [[0.66, 2.71, -0.97], [0.66, 2.71, 0.97]],
    exhaustDirs: [[0, 1, 0], [0, 1, 0]],
    cameras: {
      cockpitEye: [-0.22, 2.08, 0.44],
      cockpitLook: [-12.2, 1.72, 0.44],
      hoodEye: [-1.05, 2.04, 0],
      hoodLook: [-13.0, 1.65, 0],
      chaseDist: 7.8,
      chaseHeight: 2.65
    },
    engineBay: { min: [-2.05, 1.12, -0.48], max: [-1.05, 1.68, 0.48] }
  };

  const paintM = paintMat(0xdc2626, 0.18, 0.34, 1.0, 0.06);
  const stripeM = paintMat(0xf8fafc, 0.22, 0.15, 1.0, 0.08);
  const accentM = paintMat(0xfacc15, 0.24, 0.35, 0.8, 0.15);
  const frameM = stdMat(0x141820, 0.58, 0.58);
  const wellM = stdMat(0x0b0d11, 0.95, 0.03);
  const aluM = stdMat(0xc4ccd6, 0.26, 0.88);
  const chromeM = stdMat(0xe8eef6, 0.09, 0.96);
  const winM = glassMat(0x0f172a, 0.62);
  const amberM = paintMat(0xf59e0b, 0.15, 0.1, 1.0, 0.08);
  const plateM = makeTextCanvasMat('BIGFOOT', { bg: '#facc15', fg: '#111827', border: '#111827', w: 256, h: 64, font: 'bold 38px sans-serif' });

  root.add(makeCarWheel('wheel_fl', -1.43, 0.62, 1.06, 0.62, 0.48, { rimColor: 0xd6dce4, hubcap: false, chevron: true, spokes: 6, beadlock: true, lugs: 8 }));
  root.add(makeCarWheel('wheel_fr', -1.43, 0.62, -1.06, 0.62, 0.48, { rimColor: 0xd6dce4, hubcap: false, chevron: true, spokes: 6, beadlock: true, lugs: 8 }));
  root.add(makeCarWheel('wheel_rl', 1.43, 0.62, 1.06, 0.62, 0.48, { rimColor: 0xd6dce4, hubcap: false, chevron: true, spokes: 6, beadlock: true, lugs: 8 }));
  root.add(makeCarWheel('wheel_rr', 1.43, 0.62, -1.06, 0.62, 0.48, { rimColor: 0xd6dce4, hubcap: false, chevron: true, spokes: 6, beadlock: true, lugs: 8 }));

  const body = new THREE.Group();
  body.name = 'body';

  // Starrachsen, Differentiale, Verteilergetriebe, Kardanwellen, 4-Link & 8 Federbeine
  addMesh(body, new THREE.BoxGeometry(0.45, 0.28, 0.38), frameM, -0.1, 0.96, 0);
  for (const ax of [-1.43, 1.43]) {
    addMesh(body, new THREE.CylinderGeometry(0.082, 0.082, 1.92, 16).rotateX(Math.PI / 2), frameM, ax, 0.62, 0);
    addMesh(body, new THREE.SphereGeometry(0.18, 16, 12), frameM, ax, 0.62, 0);
    addTube(body, [[-0.1, 0.94, 0], [ax, 0.62, 0]], 0.042, chromeM);
    for (const s of [-1, 1]) {
      addTube(body, [[ax, 0.56, s * 0.58], [ax * 0.24, 0.98, s * 0.46]], 0.028, accentM);
      addTube(body, [[ax, 0.72, s * 0.5], [ax * 0.28, 1.1, s * 0.4]], 0.024, accentM);
      for (const off of [-0.09, 0.09]) {
        addTube(body, [[ax + off, 0.66, s * 0.64], [ax * 0.94 + off, 1.24, s * 0.56]], 0.022, chromeM);
        addSpring(body, [ax + off, 0.74, s * 0.64], [ax * 0.95 + off, 1.18, s * 0.57], 0.048, 0.01, 7, accentM);
      }
    }
  }
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(4.05, 0.16, 0.12), frameM, 0, 1.1, s * 0.48);
    addTube(body, [[-0.65, 1.12, s * 0.52], [-0.55, 0.88, s * 0.92], [0.35, 0.88, s * 0.92], [0.45, 1.12, s * 0.52]], 0.032, chromeM);
  }

  // 1) OFFENER MOTORRAUM VORNE + SEPARATE HOHLE LADEFLÄCHE HINTEN (linke & rechte Kotflügel mit echten Radläufen!)
  const makeSidePanel = (x0, x1, zIn, archX, side) => {
    const g = makeSideFender(x0, x1, {
      yBottom: 1.14,
      yTopFn: () => 1.74,
      zInner: zIn,
      zOuterFn: () => 0.985,
      arch: { x: archX, y: 1.06, r: 0.48 },
      stepsX: 28
    });
    if (side < 0) {
      g.scale(1, 1, -1);
      const idx = g.getIndex();
      for (let i = 0; i < idx.count; i += 3) {
        const tmp = idx.getX(i + 1);
        idx.setX(i + 1, idx.getX(i + 2));
        idx.setX(i + 2, tmp);
      }
      g.computeVertexNormals();
    }
    return g;
  };
  for (const s of [-1, 1]) {
    // Linker & rechter Frontkotflügel (lassen Motorraum z=-0.56..+0.56 komplett offen!)
    addMesh(body, makeSidePanel(-2.22, -0.94, 0.56, -1.43, s), paintM);
    // Linke & rechte Ladeflächen-Seitenwand (lassen Ladefläche z=-0.76..+0.76 hohl!)
    addMesh(body, makeSidePanel(0.62, 2.24, 0.76, 1.43, s), paintM);
    // Weiße Racing-Seitenstreifen & bündig am Radlauf-Ausschnitt sitzende schwarze Fender Flares!
    addMesh(body, new THREE.BoxGeometry(4.2, 0.09, 0.025), stripeM, 0.02, 1.56, s * 0.99);
    for (const ax of [-1.43, 1.43]) {
      const flare = new THREE.Mesh(new THREE.TorusGeometry(0.495, 0.052, 10, 24, Math.PI * 0.84), frameM);
      flare.position.set(ax, 1.09, s * 0.99);
      flare.rotation.z = Math.PI * 0.08;
      body.add(flare);
    }
  }
  // Dunkler Motorraum-Boden, Spritzwand, Kabinen-Unterteil & Ladeflächen-Boden + Heckklappe
  addMesh(body, new THREE.BoxGeometry(1.24, 0.06, 1.14), wellM, -1.58, 1.12, 0);
  addMesh(body, new THREE.BoxGeometry(1.56, 0.6, 1.94), paintM, -0.16, 1.44, 0); // Kabinen-Unterbau
  addMesh(body, new THREE.BoxGeometry(1.58, 0.08, 1.54), wellM, 1.44, 1.24, 0); // Tief liegende Ladefläche!
  addMesh(body, new THREE.BoxGeometry(0.1, 0.56, 1.88), paintM, 2.21, 1.45, 0); // Heckklappe

  // 2) KABINE (Glas bleibt streng UNTER der Dachschale, plus Heckstoßstange & Heckklappengriff!)
  const cabGlassGeo = makeSymmetricLoft([
    { x: -0.95, profile: [[1.73, 0], [1.74, 0.865], [1.80, 0.835], [1.82, 0]] },
    { x: -0.62, profile: [[1.74, 0], [1.75, 0.875], [2.21, 0.755], [2.23, 0]] },
    { x: 0.42, profile: [[1.74, 0], [1.75, 0.875], [2.22, 0.755], [2.24, 0]] },
    { x: 0.60, profile: [[1.73, 0], [1.74, 0.865], [2.18, 0.745], [2.20, 0]] }
  ], { longSteps: 16 });
  addMesh(body, cabGlassGeo, winM);
  // Chrom-Heckstoßstange & Heckklappengriff für saubere Heckansicht!
  addTube(body, [[2.31, 1.15, -0.94], [2.31, 1.15, 0.94]], 0.048, chromeM);
  addMesh(body, new THREE.BoxGeometry(0.04, 0.05, 0.26), chromeM, 2.27, 1.66, 0);

  const cabRoof = makeNormalShell([
    { x: -0.66, pts: [[2.31, 0], [2.30, 0.4], [2.26, 0.72], [2.22, 0.79]] },
    { x: -0.05, pts: [[2.34, 0], [2.33, 0.42], [2.28, 0.73], [2.24, 0.80]] },
    { x: 0.58, pts: [[2.31, 0], [2.30, 0.4], [2.26, 0.72], [2.22, 0.79]] }
  ], { longSteps: 14, thickness: 0.055 });
  addMesh(body, cabRoof, paintM);

  for (const s of [-1, 1]) {
    addTube(body, [[-0.94, 1.74, s * 0.88], [-0.62, 2.26, s * 0.77]], 0.038, paintM);
    addTube(body, [[0.56, 1.74, s * 0.88], [0.54, 2.26, s * 0.77]], 0.058, paintM);
    addTube(body, [[-0.78, 1.78, s * 0.91], [-0.74, 1.9, s * 1.12], [-0.72, 2.12, s * 1.12], [-0.66, 2.18, s * 0.82]], 0.012, chromeM);
    addMesh(body, new THREE.BoxGeometry(0.05, 0.24, 0.12), chromeM, -0.74, 2.0, s * 1.12);
    addMesh(body, new THREE.BoxGeometry(0.14, 0.032, 0.04), chromeM, 0.22, 1.62, s * 0.97);
  }
  addMesh(body, new THREE.BoxGeometry(0.12, 0.56, 1.64), paintM, 0.58, 2.0, 0);
  addMesh(body, new THREE.BoxGeometry(0.03, 0.34, 1.16), stdMat(0x111827, 0.08, 0.35), 0.635, 2.04, 0); // Kabinen-Heckscheibe

  // Kühlergrill + Rammschutz + Kennzeichen + Überrollbügel + 4 KC-Scheinwerfer + Dual Stacks
  addMesh(body, new THREE.BoxGeometry(0.08, 0.42, 1.72), chromeM, -2.23, 1.44, 0);
  addMesh(body, new THREE.BoxGeometry(0.09, 0.35, 1.62), frameM, -2.235, 1.44, 0);
  for (let i = -2; i <= 2; i++) addMesh(body, new THREE.BoxGeometry(0.105, 0.022, 1.58), chromeM, -2.24, 1.44 + i * 0.06, 0);
  addTube(body, [[-2.35, 1.18, -0.94], [-2.35, 1.18, 0.94]], 0.05, chromeM);
  addTube(body, [[-2.35, 1.18, -0.48], [-2.35, 1.66, -0.44], [-2.35, 1.66, 0.44], [-2.35, 1.18, 0.48]], 0.038, chromeM);
  addMesh(body, new THREE.BoxGeometry(0.02, 0.14, 0.44), plateM, -2.38, 1.24, 0);
  addMesh(body, new THREE.BoxGeometry(0.02, 0.14, 0.44), plateM, 2.29, 1.38, 0);
  for (const lz of [-0.54, -0.26, 0, 0.26, 0.54]) addMesh(body, new THREE.BoxGeometry(0.07, 0.04, 0.06), amberM, -0.56, 2.34, lz);

  addTube(body, [[0.78, 1.72, -0.82], [0.78, 2.44, -0.72], [0.78, 2.44, 0.72], [0.78, 1.72, 0.82]], 0.05, chromeM);
  addTube(body, [[0.78, 2.36, -0.68], [1.45, 1.74, -0.78]], 0.042, chromeM);
  addTube(body, [[0.78, 2.36, 0.68], [1.45, 1.74, 0.78]], 0.042, chromeM);
  for (const lz of [-0.48, -0.16, 0.16, 0.48]) {
    addMesh(body, new THREE.CylinderGeometry(0.092, 0.072, 0.09, 16).rotateZ(Math.PI / 2), chromeM, 0.72, 2.54, lz);
    addMesh(body, new THREE.CylinderGeometry(0.082, 0.082, 0.02, 16).rotateZ(Math.PI / 2), stdMat(0xfef9c3, 0.1, 0.1, { emissive: 0xfef08a, emissiveIntensity: 0.7 }), 0.67, 2.54, lz);
  }
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.CylinderGeometry(0.058, 0.058, 1.18, 16), chromeM, 0.66, 2.02, s * 0.94);
    addMesh(body, new THREE.CylinderGeometry(0.062, 0.058, 0.16, 16), chromeM, 0.66, 2.64, s * 0.96, s * 0.25, 0, 0);
  }
  root.add(body);

  // Gewölbte, zu öffnende Motorhaube + detaillierter verchromter V8 6-71 Kompressor & Bugcatcher-Scoop!
  const hood = new THREE.Group();
  hood.name = 'hood';
  hood.position.set(-0.96, 1.74, 0);
  const hoodShell = makeNormalShell([
    { x: -1.24, pts: [[0.0, 0], [-0.005, 0.3], [-0.02, 0.52], [-0.035, 0.58]] },
    { x: -0.60, pts: [[0.038, 0], [0.032, 0.32], [0.01, 0.54], [-0.015, 0.59]] },
    { x: 0.0, pts: [[0.022, 0], [0.018, 0.32], [0.0, 0.54], [-0.01, 0.59]] }
  ], { longSteps: 14, thickness: 0.032 });
  addMesh(hood, hoodShell, paintM);

  // Detaillierter GMC 6-71 Roots-Kompressor mit Kühlrippen, Riemenrad & poliertem 3-Klappen-Bugcatcher!
  addMesh(hood, new THREE.BoxGeometry(0.46, 0.14, 0.34), aluM, -0.58, 0.07, 0);
  for (let f = -3; f <= 3; f++) addMesh(hood, new THREE.BoxGeometry(0.48, 0.012, 0.37), chromeM, -0.58, 0.04 + (f + 3) * 0.018, 0);
  addMesh(hood, new THREE.CylinderGeometry(0.075, 0.075, 0.045, 20).rotateZ(Math.PI / 2), chromeM, -0.84, 0.06, 0);
  // Abgerundeter Bugcatcher-Ansaugtrichter (Loft!) + 3 rote Drosselklappen
  const scoopGeo = makeSymmetricLoft([
    { x: -0.92, profile: [[0.14, 0], [0.15, 0.18], [0.24, 0.18], [0.27, 0.11], [0.275, 0]] },
    { x: -0.62, profile: [[0.14, 0], [0.15, 0.17], [0.23, 0.165], [0.255, 0.1], [0.26, 0]] },
    { x: -0.34, profile: [[0.14, 0], [0.15, 0.12], [0.19, 0.11], [0.21, 0.06], [0.215, 0]] }
  ], { longSteps: 12 });
  addMesh(hood, scoopGeo, chromeM);
  for (const bz of [-0.11, 0, 0.11]) {
    addMesh(hood, new THREE.CylinderGeometry(0.048, 0.048, 0.025, 16).rotateZ(Math.PI / 2), paintMat(0xef4444, 0.18, 0.25), -0.925, 0.205, bz);
  }
  root.add(hood);

  const head = new THREE.Group();
  head.name = 'light_head';
  for (const s of [-1, 1]) {
    addMesh(head, new THREE.BoxGeometry(0.05, 0.14, 0.16), stdMat(0xffffff, 0.1, 0.1), -2.26, 1.5, s * 0.66);
    addMesh(head, new THREE.BoxGeometry(0.05, 0.12, 0.16), amberM, -2.26, 1.35, s * 0.66);
  }
  root.add(head);
  const tail = new THREE.Group();
  tail.name = 'light_tail';
  for (const s of [-1, 1]) addMesh(tail, new THREE.BoxGeometry(0.05, 0.28, 0.13), stdMat(0xb91c1c, 0.25, 0.1), 2.27, 1.48, s * 0.82);
  root.add(tail);
  const brake = new THREE.Group();
  brake.name = 'light_brake';
  for (const s of [-1, 1]) addMesh(brake, new THREE.BoxGeometry(0.055, 0.12, 0.11), stdMat(0xff2222, 0.25, 0.1), 2.275, 1.54, s * 0.82);
  root.add(brake);

  const outer = new THREE.Group();
  outer.add(root);
  return { scene: outer };
}

const BUILDERS = {
  'simson-s51': buildSimsonS51,
  'simson-schwalbe': buildSimsonSchwalbe,
  'trabant-601': buildTrabant601,
  'bierkasten-moped': buildBierkastenMoped,
  monstertruck: buildMonstertruck
};

export function buildProceduralVehicle(id) {
  const fn = BUILDERS[id];
  return fn ? fn() : null;
}
