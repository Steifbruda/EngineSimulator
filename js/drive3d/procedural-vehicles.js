// Realistische, rund geformte prozedurale 3D-Fahrzeugmodelle (vehicle-v1-Format):
//   - Simson S51 B2-4 (Moped)
//   - Simson Schwalbe KR51/2 (Blechroller)
//   - Trabant 601 S (Sachsenring Limousine)
//   - Bierkasten-Moped (Fun-Kart)
//   - Monstertruck (Lifted Classic Pickup)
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
  makeCurvedShell,
  makeCurvedFender,
  makeTextCanvasMat,
  makeCarWheel,
  makeSpokedWheel
} from './vehicle-geo.js?v=20261224al';

// ============================================================================
// 1. SIMSON S51 B2-4 (Billardgrün, gelofteter Büffeltank, C-Schutzbleche, 4 Blinker, Motor)
// ============================================================================
function buildSimsonS51() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    id: 'simson-s51',
    hasHood: false,
    isBike: true,
    wheelRadius: 0.29,
    wheelbase: 1.21,
    steerAxis: [0.91, 0.41, 0],
    exhaustTips: [[0.82, 0.24, -0.17]],
    cameras: {
      cockpitEye: [0.16, 1.24, 0],
      cockpitLook: [-11.8, 0.96, 0],
      hoodEye: [-0.22, 1.12, 0],
      hoodLook: [-12.2, 0.82, 0],
      chaseDist: 3.7,
      chaseHeight: 1.38
    },
    engineBay: { min: [-0.26, 0.27, -0.16], max: [0.14, 0.59, 0.16] }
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

  root.add(makeSpokedWheel('wheel_fl', -0.605, 0.29, 0, 0.29, 0.036));
  root.add(makeSpokedWheel('wheel_rl', 0.605, 0.29, 0, 0.29, 0.039));

  const body = new THREE.Group();
  body.name = 'body';

  // Geschwungener S51-Rohrrahmen (Hauptrohr, Stirnrohr, Unterzug, Obergurt, Ständer)
  addTube(body, [[-0.41, 0.83, 0], [-0.45, 0.67, 0]], 0.022, frameM); // Steuerkopf
  addTube(body, [[-0.42, 0.78, 0], [-0.08, 0.72, 0], [0.07, 0.44, 0], [0.02, 0.29, 0]], 0.018, frameM);
  addTube(body, [[0.03, 0.69, 0], [0.36, 0.69, 0], [0.69, 0.67, 0]], 0.014, frameM);
  // Kettenkasten & Kettenschläuche rechts (-Z)
  addMesh(body, new THREE.CylinderGeometry(0.088, 0.088, 0.032, 20).rotateX(Math.PI / 2), rubberM, 0.605, 0.29, -0.075);
  addTube(body, [[0.14, 0.34, -0.068], [0.58, 0.35, -0.075]], 0.012, rubberM);
  addTube(body, [[0.14, 0.28, -0.068], [0.58, 0.23, -0.075]], 0.012, rubberM);

  for (const s of [-1, 1]) {
    // Schwinge & Soziusstreben
    addTube(body, [[0.06, 0.31, s * 0.075], [0.605, 0.29, s * 0.085]], 0.013, frameM);
    addTube(body, [[0.05, 0.32, s * 0.08], [0.39, 0.68, s * 0.082]], 0.01, frameM);
    // Federbeine mit echten Spiral-Chromfedern + Dämpferhülsen
    addTube(body, [[0.56, 0.31, s * 0.098], [0.4, 0.67, s * 0.094]], 0.009, chromeM);
    addSpring(body, [0.525, 0.37, s * 0.098], [0.425, 0.61, s * 0.095], 0.022, 0.0046, 8, chromeM);
    // Telegabel mit Tauchrohren, Standrohren & Faltenbälgen
    addTube(body, [[-0.605, 0.29, s * 0.074], [-0.51, 0.53, s * 0.074]], 0.021, aluM);
    addTube(body, [[-0.51, 0.53, s * 0.074], [-0.39, 0.85, s * 0.074]], 0.015, chromeM);
    for (let b = 0; b < 6; b++) {
      const t = b / 5;
      const bx = -0.52 + t * 0.055;
      const by = 0.5 + t * 0.135;
      addMesh(body, new THREE.TorusGeometry(0.021, 0.006, 6, 14).rotateX(Math.PI / 2), rubberM, bx, by, s * 0.074, 0, 0, 0.38);
    }
    // Schutzblech-Streben
    addTube(body, [[-0.58, 0.32, s * 0.07], [-0.79, 0.45, s * 0.052]], 0.005, chromeM);
    addTube(body, [[-0.58, 0.32, s * 0.07], [-0.46, 0.56, s * 0.052]], 0.005, chromeM);
    // Fußrasten vorne & Sozius
    addMesh(body, new THREE.CylinderGeometry(0.013, 0.013, 0.12, 12).rotateX(Math.PI / 2), rubberM, -0.06, 0.27, s * 0.185);
    addMesh(body, new THREE.CylinderGeometry(0.011, 0.011, 0.08, 10).rotateX(Math.PI / 2), rubberM, 0.35, 0.38, s * 0.155);
    // 4× Simson-Blinker (vorne & hinten)
    addTube(body, [[-0.45, 0.74, s * 0.07], [-0.45, 0.74, s * 0.22]], 0.005, chromeM);
    addMesh(body, new THREE.CylinderGeometry(0.024, 0.024, 0.028, 14).rotateZ(Math.PI / 2), frameM, -0.45, 0.74, s * 0.23);
    addMesh(body, new THREE.CylinderGeometry(0.022, 0.022, 0.014, 14).rotateZ(Math.PI / 2), amberM, -0.465, 0.74, s * 0.23);
    addTube(body, [[0.78, 0.64, s * 0.04], [0.78, 0.64, s * 0.2]], 0.005, chromeM);
    addMesh(body, new THREE.CylinderGeometry(0.024, 0.024, 0.028, 14).rotateZ(Math.PI / 2), frameM, 0.78, 0.64, s * 0.21);
    addMesh(body, new THREE.CylinderGeometry(0.022, 0.022, 0.014, 14).rotateZ(Math.PI / 2), amberM, 0.795, 0.64, s * 0.21);
  }

  // Gabelbrücken, Doppel-Cockpit (Tacho + DZM), geschwungener Lenker, Hebel & Spiegel
  addMesh(body, new THREE.BoxGeometry(0.065, 0.022, 0.19), aluM, -0.4, 0.84, 0, 0, 0, 0.38);
  addMesh(body, new THREE.BoxGeometry(0.065, 0.022, 0.19), aluM, -0.46, 0.68, 0, 0, 0, 0.38);
  for (const dz of [-0.045, 0.045]) {
    addMesh(body, new THREE.CylinderGeometry(0.032, 0.03, 0.034, 18), frameM, -0.42, 0.89, dz, 0, 0, 0.42);
    addMesh(body, new THREE.CylinderGeometry(0.029, 0.029, 0.005, 18), dialM, -0.412, 0.908, dz, 0, 0, 0.42);
  }
  addTube(body, [[-0.39, 0.86, -0.04], [-0.35, 0.94, -0.17], [-0.3, 0.93, -0.34]], 0.011, chromeM);
  addTube(body, [[-0.39, 0.86, 0.04], [-0.35, 0.94, 0.17], [-0.3, 0.93, 0.34]], 0.011, chromeM);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.CylinderGeometry(0.0155, 0.0155, 0.115, 14).rotateX(Math.PI / 2), rubberM, -0.3, 0.93, s * 0.31);
    addTube(body, [[-0.32, 0.925, s * 0.22], [-0.38, 0.92, s * 0.3]], 0.0045, aluM); // Brems-/Kupplungshebel
  }
  addTube(body, [[-0.33, 0.94, 0.23], [-0.34, 1.09, 0.29]], 0.004, chromeM);
  addMesh(body, new THREE.CylinderGeometry(0.048, 0.048, 0.014, 18).rotateZ(Math.PI / 2), frameM, -0.34, 1.11, 0.3);

  // Echte gewölbte C-Profil-Schutzbleche (Silberlack!)
  const fFend = makeCurvedFender(0.325, 0.115, 0.028, Math.PI * 0.22, Math.PI * 0.96, 26);
  addMesh(body, fFend, aluM, -0.605, 0.29, 0);
  const rFend = makeCurvedFender(0.33, 0.125, 0.032, -Math.PI * 0.06, Math.PI * 0.78, 28);
  addMesh(body, rFend, aluM, 0.605, 0.29, 0);

  // Gelofteter organischer Simson-Büffeltank (breit vorne, tailliert hinten, weiche Rundungen!)
  const tankGeo = makeSymmetricLoft([
    { x: -0.38, profile: [[0.72, 0], [0.73, 0.055], [0.77, 0.075], [0.81, 0.05], [0.825, 0]] },
    { x: -0.30, profile: [[0.70, 0], [0.72, 0.11], [0.78, 0.132], [0.84, 0.095], [0.862, 0]] },
    { x: -0.14, profile: [[0.68, 0], [0.70, 0.112], [0.765, 0.125], [0.83, 0.088], [0.85, 0]] },
    { x: 0.01, profile: [[0.67, 0], [0.68, 0.082], [0.735, 0.09], [0.785, 0.064], [0.80, 0]] },
    { x: 0.08, profile: [[0.68, 0], [0.69, 0.045], [0.725, 0.05], [0.75, 0.032], [0.76, 0]] }
  ], { longSteps: 26 });
  addMesh(body, tankGeo, tankM);
  addMesh(body, new THREE.CylinderGeometry(0.032, 0.034, 0.018, 18), chromeM, -0.25, 0.866, 0, 0, 0, -0.06);
  // SIMSON-Schriftzüge links & rechts sauber außerhalb der Tankwölbung
  for (const s of [-1, 1]) {
    const dec = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.044), simsonDecalM);
    dec.position.set(-0.22, 0.778, s * 0.135);
    dec.rotation.y = s > 0 ? 0 : Math.PI;
    body.add(dec);
  }

  // Abgerundeter Herzkasten (geformtes 3D-Loft!) + S51-B-Emblem
  const herzGeo = makeSymmetricLoft([
    { x: -0.03, profile: [[0.46, 0], [0.47, 0.075], [0.56, 0.095], [0.65, 0.075], [0.66, 0]] },
    { x: 0.08, profile: [[0.45, 0], [0.47, 0.108], [0.56, 0.118], [0.65, 0.102], [0.665, 0]] },
    { x: 0.21, profile: [[0.47, 0], [0.49, 0.092], [0.56, 0.105], [0.64, 0.088], [0.655, 0]] },
    { x: 0.25, profile: [[0.50, 0], [0.51, 0.055], [0.56, 0.065], [0.62, 0.05], [0.63, 0]] }
  ], { longSteps: 16 });
  addMesh(body, herzGeo, tankM);
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.092, 0.046), s51BadgeM);
    b.position.set(0.09, 0.56, s * 0.123);
    b.rotation.y = s > 0 ? 0 : Math.PI;
    body.add(b);
  }

  // Geformte weiche Sitzbank + Soziusriemen + Chrom-Gepäckträger + Kennzeichen
  const seatGeo = makeSymmetricLoft([
    { x: 0.06, profile: [[0.69, 0], [0.70, 0.075], [0.74, 0.085], [0.77, 0.065], [0.785, 0]] },
    { x: 0.24, profile: [[0.69, 0], [0.70, 0.108], [0.75, 0.114], [0.785, 0.092], [0.798, 0]] },
    { x: 0.56, profile: [[0.70, 0], [0.71, 0.104], [0.76, 0.11], [0.795, 0.088], [0.808, 0]] },
    { x: 0.65, profile: [[0.71, 0], [0.72, 0.065], [0.755, 0.072], [0.78, 0.055], [0.79, 0]] }
  ], { longSteps: 18 });
  addMesh(body, seatGeo, seatM);
  addTube(body, [[0.64, 0.72, -0.09], [0.83, 0.72, -0.08], [0.83, 0.72, 0.08], [0.64, 0.72, 0.09]], 0.008, chromeM);
  addTube(body, [[0.64, 0.72, -0.085], [0.74, 0.8, -0.07], [0.74, 0.8, 0.07], [0.64, 0.72, 0.085]], 0.007, chromeM);
  addMesh(body, new THREE.BoxGeometry(0.008, 0.085, 0.135), plateM, 0.86, 0.48, 0, 0, 0, -0.25);

  // Gleaming Chrom-Simson-Auspuff rechts (-Z)
  addTube(body, [[-0.22, 0.44, -0.01], [-0.28, 0.31, -0.11], [-0.14, 0.22, -0.165], [0.06, 0.23, -0.17]], 0.0155, chromeM);
  const pipeProf = [
    new THREE.Vector2(0.0155, 0),
    new THREE.Vector2(0.039, 0.13),
    new THREE.Vector2(0.039, 0.56),
    new THREE.Vector2(0.015, 0.69),
    new THREE.Vector2(0.011, 0.74)
  ];
  const pipeGeo = new THREE.LatheGeometry(pipeProf, 24);
  pipeGeo.rotateZ(-Math.PI / 2);
  addMesh(body, pipeGeo, chromeM, 0.06, 0.23, -0.17, 0, 0, 0.04);

  // Scheinwerfertopf mit Chromring & Reflektor
  addMesh(body, new THREE.SphereGeometry(0.076, 22, 16), frameM, -0.455, 0.79, 0);
  addMesh(body, new THREE.TorusGeometry(0.074, 0.009, 10, 26).rotateY(Math.PI / 2), chromeM, -0.522, 0.79, 0);
  root.add(body);

  // Beleuchtung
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
// 2. SIMSON SCHWALBE KR51/2 (Weich geloftetes Blechkleid: Knieblech, Maske, Panzer!)
// ============================================================================
function buildSimsonSchwalbe() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    id: 'simson-schwalbe',
    hasHood: false,
    isBike: true,
    wheelRadius: 0.27,
    wheelbase: 1.24,
    steerAxis: [0.92, 0.39, 0],
    exhaustTips: [[0.78, 0.22, -0.175]],
    cameras: {
      cockpitEye: [0.16, 1.22, 0],
      cockpitLook: [-11.8, 0.94, 0],
      hoodEye: [-0.25, 1.1, 0],
      hoodLook: [-12.2, 0.82, 0],
      chaseDist: 3.7,
      chaseHeight: 1.38
    },
    engineBay: { min: [-0.26, 0.24, -0.15], max: [0.14, 0.52, 0.15] }
  };

  const paintM = paintMat(0xd97706, 0.2, 0.22, 1.0, 0.07); // Saharabraun Klarlack
  const creamM = stdMat(0xfef3c7, 0.35, 0.08);
  const chromeM = stdMat(0xe8eef6, 0.1, 0.96);
  const aluM = stdMat(0xb4bcc8, 0.32, 0.82);
  const seatM = stdMat(0x1b1918, 0.8, 0.05);
  const rubberM = stdMat(0x14161a, 0.9, 0.03);
  const amberM = paintMat(0xf59e0b, 0.15, 0.1, 1.0, 0.08);
  const plateM = makeTextCanvasMat('KR 51', { bg: '#f8fafc', fg: '#111827', border: '#111827', w: 192, h: 96, font: 'bold 38px sans-serif' });

  root.add(makeSpokedWheel('wheel_fl', -0.62, 0.27, 0, 0.27, 0.037));
  root.add(makeSpokedWheel('wheel_rl', 0.62, 0.27, 0, 0.27, 0.039));

  const body = new THREE.Group();
  body.name = 'body';

  // Geschwungener, abgerundeter Schwalbe-Vorderkotflügel (3D Loft!)
  const fFender = makeSymmetricLoft([
    { x: -0.92, profile: [[0.30, 0], [0.31, 0.05], [0.35, 0.058], [0.38, 0.03], [0.39, 0]] },
    { x: -0.82, profile: [[0.43, 0], [0.44, 0.082], [0.51, 0.088], [0.56, 0.055], [0.575, 0]] },
    { x: -0.60, profile: [[0.48, 0], [0.49, 0.095], [0.57, 0.102], [0.61, 0.068], [0.62, 0]] },
    { x: -0.45, profile: [[0.36, 0], [0.38, 0.088], [0.48, 0.094], [0.55, 0.062], [0.565, 0]] }
  ], { longSteps: 22 });
  addMesh(body, fFender, paintM);

  // Geschwungenes V-förmiges Knieblech (gekrümmte Blechschale, kein Klotz!)
  const kneeShield = makeCurvedShell([
    { x: -0.47, pts: [[0.25, 0.0], [0.255, 0.12], [0.27, 0.22], [0.29, 0.26]] },
    { x: -0.52, pts: [[0.48, 0.0], [0.485, 0.14], [0.49, 0.24], [0.48, 0.27]] },
    { x: -0.55, pts: [[0.72, 0.0], [0.72, 0.13], [0.71, 0.22], [0.69, 0.24]] },
    { x: -0.46, pts: [[0.84, 0.0], [0.83, 0.10], [0.81, 0.17], [0.78, 0.18]] }
  ], { longSteps: 22, thickness: 0.022 });
  addMesh(body, kneeShield, paintM);

  // Aerodynamisch gewölbte Lampenmaske & Lenkerblech (Loft!)
  const maskGeo = makeSymmetricLoft([
    { x: -0.63, profile: [[0.71, 0], [0.73, 0.065], [0.81, 0.082], [0.89, 0.06], [0.91, 0]] },
    { x: -0.53, profile: [[0.67, 0], [0.69, 0.108], [0.81, 0.125], [0.93, 0.095], [0.955, 0]] },
    { x: -0.35, profile: [[0.70, 0], [0.72, 0.102], [0.82, 0.114], [0.92, 0.088], [0.945, 0]] },
    { x: -0.28, profile: [[0.75, 0], [0.76, 0.06], [0.82, 0.07], [0.88, 0.05], [0.895, 0]] }
  ], { longSteps: 20 });
  addMesh(body, maskGeo, paintM);
  // Hupengitter unter Scheinwerfer + Parkleuchte oben auf dem Lenkerblech
  addMesh(body, new THREE.CylinderGeometry(0.032, 0.032, 0.015, 16).rotateZ(Math.PI / 2), chromeM, -0.57, 0.64, 0);
  addMesh(body, new THREE.SphereGeometry(0.018, 12, 10), creamM, -0.42, 0.96, 0);

  // Abgerundeter Motortunnel (läuft nahtlos in den Panzer über) + Trittbretter
  const tunnelGeo = makeSymmetricLoft([
    { x: -0.44, profile: [[0.24, 0], [0.25, 0.095], [0.40, 0.106], [0.49, 0.075], [0.51, 0]] },
    { x: -0.14, profile: [[0.24, 0], [0.25, 0.105], [0.42, 0.115], [0.53, 0.082], [0.55, 0]] },
    { x: 0.18, profile: [[0.26, 0], [0.28, 0.135], [0.46, 0.155], [0.60, 0.11], [0.62, 0]] }
  ], { longSteps: 18 });
  addMesh(body, tunnelGeo, paintM);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.46, 0.018, 0.145), aluM, -0.14, 0.245, s * 0.17);
    addMesh(body, new THREE.BoxGeometry(0.42, 0.012, 0.12), rubberM, -0.14, 0.258, s * 0.17);
  }

  // Ikonischer Schwalbe-Panzer (organisch gewölbte Heckhaube, nahtlos am Tunnel anschließend)
  const panzerGeo = makeSymmetricLoft([
    { x: 0.05, profile: [[0.28, 0], [0.30, 0.145], [0.49, 0.185], [0.65, 0.155], [0.68, 0]] },
    { x: 0.34, profile: [[0.35, 0], [0.36, 0.175], [0.52, 0.21], [0.68, 0.165], [0.71, 0]] },
    { x: 0.68, profile: [[0.38, 0], [0.39, 0.165], [0.53, 0.195], [0.67, 0.145], [0.70, 0]] },
    { x: 0.90, profile: [[0.42, 0], [0.43, 0.115], [0.53, 0.135], [0.62, 0.095], [0.645, 0]] },
    { x: 0.97, profile: [[0.47, 0], [0.48, 0.045], [0.53, 0.055], [0.57, 0.035], [0.58, 0]] }
  ], { longSteps: 28 });
  addMesh(body, panzerGeo, paintM);
  // Geschweißte Mittelrippe oben auf dem Schwalbe-Panzer
  addTube(body, [[0.62, 0.705, 0], [0.85, 0.665, 0], [0.955, 0.58, 0]], 0.007, paintM);

  // Geformte 2-Personen-Sitzbank (bündig auf dem Panzer aufliegend) + Chrom-Gepäckträger
  const seatGeo = makeSymmetricLoft([
    { x: 0.08, profile: [[0.65, 0], [0.66, 0.095], [0.72, 0.105], [0.76, 0.075], [0.775, 0]] },
    { x: 0.36, profile: [[0.67, 0], [0.68, 0.13], [0.75, 0.136], [0.79, 0.105], [0.805, 0]] },
    { x: 0.62, profile: [[0.67, 0], [0.68, 0.12], [0.74, 0.126], [0.78, 0.092], [0.795, 0]] },
    { x: 0.68, profile: [[0.67, 0], [0.68, 0.068], [0.725, 0.075], [0.75, 0.052], [0.765, 0]] }
  ], { longSteps: 18 });
  addMesh(body, seatGeo, seatM);
  addTube(body, [[0.64, 0.71, -0.095], [0.87, 0.68, -0.085], [0.87, 0.68, 0.085], [0.64, 0.71, 0.095]], 0.008, chromeM);
  addMesh(body, new THREE.BoxGeometry(0.008, 0.085, 0.135), plateM, 0.94, 0.44, 0, 0, 0, -0.2);

  // Lenkergriffe (Elfenbein), Ochsenaugen-Blinker & Spiegel
  addMesh(body, new THREE.CylinderGeometry(0.015, 0.015, 0.64, 14).rotateX(Math.PI / 2), creamM, -0.35, 0.9, 0);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.CylinderGeometry(0.021, 0.021, 0.042, 14).rotateX(Math.PI / 2), amberM, -0.35, 0.9, s * 0.34);
  }
  addTube(body, [[-0.36, 0.91, 0.22], [-0.37, 1.06, 0.29]], 0.004, chromeM);
  addMesh(body, new THREE.CylinderGeometry(0.045, 0.045, 0.012, 18).rotateZ(Math.PI / 2), chromeM, -0.37, 1.08, 0.3);
  addMesh(body, new THREE.TorusGeometry(0.073, 0.01, 10, 24).rotateY(Math.PI / 2), chromeM, -0.625, 0.815, 0);

  // Chromauspuff rechts (-Z)
  const pipeProf = [new THREE.Vector2(0.014, 0), new THREE.Vector2(0.036, 0.12), new THREE.Vector2(0.036, 0.56), new THREE.Vector2(0.014, 0.68)];
  const pipeGeo = new THREE.LatheGeometry(pipeProf, 22);
  pipeGeo.rotateZ(-Math.PI / 2);
  addMesh(body, pipeGeo, chromeM, 0.08, 0.22, -0.175);
  root.add(body);

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.02, 20).rotateZ(Math.PI / 2), stdMat(0xffffff, 0.12, 0.1));
  head.name = 'light_head';
  head.position.set(-0.632, 0.815, 0);
  root.add(head);

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.032, 18).rotateZ(Math.PI / 2), stdMat(0xb91c1c, 0.28, 0.1));
  tail.name = 'light_tail';
  tail.position.set(0.96, 0.53, 0);
  root.add(tail);

  const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.035, 16).rotateZ(Math.PI / 2), stdMat(0xff2222, 0.28, 0.1));
  brake.name = 'light_brake';
  brake.position.set(0.965, 0.565, 0);
  root.add(brake);

  const outer = new THREE.Group();
  outer.add(root);
  return { scene: outer };
}

// ============================================================================
// 3. TRABANT 601 S (3D-geloftete Duroplast-Karosserie mit Wölbung, Tumblehome,
//    gewölbter Haube, Himmelblau-Dach, Heckflossen, DDR-Kennzeichen & Innenraum!)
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
    steerAxis: [0, 1, 0],
    exhaustTips: [[1.78, 0.22, -0.44]],
    cameras: {
      cockpitEye: [0.16, 1.08, 0.34],
      cockpitLook: [-11.8, 0.84, 0.34],
      hoodEye: [-0.52, 1.12, 0],
      hoodLook: [-12.5, 0.82, 0],
      chaseDist: 5.1,
      chaseHeight: 1.72
    },
    engineBay: { min: [-1.52, 0.24, -0.36], max: [-0.82, 0.72, 0.36] }
  };

  const papyrusM = paintMat(0xe7e1cc, 0.24, 0.12, 1.0, 0.1); // Papyrusweiß Klarlack
  const skyBlueM = paintMat(0x7dd3fc, 0.2, 0.16, 1.0, 0.08); // Himmelblau Dach
  const chromeM = stdMat(0xe8eef6, 0.09, 0.96);
  const darkM = stdMat(0x16191f, 0.68, 0.15);
  const wellM = stdMat(0x0b0d11, 0.95, 0.02);
  const interiorM = stdMat(0x4a3425, 0.84, 0.05);
  const amberM = paintMat(0xf59e0b, 0.15, 0.1, 1.0, 0.08);
  const winM = glassMat(0x1e293b, 0.44);
  const plateM = makeTextCanvasMat('IA 60-12', { bg: '#f8fafc', fg: '#111827', border: '#111827', w: 256, h: 64, font: 'bold 38px sans-serif' });

  // 4× klassische 13"-Stahlfelgen mit Belüftungsschlitzen & Chrom-Radkappen (frei sichtbar im Radhaus!)
  root.add(makeCarWheel('wheel_fl', -1.01, 0.285, 0.71, 0.285, 0.16, { rimColor: 0xd8dce2, hubcap: true }));
  root.add(makeCarWheel('wheel_fr', -1.01, 0.285, -0.71, 0.285, 0.16, { rimColor: 0xd8dce2, hubcap: true }));
  root.add(makeCarWheel('wheel_rl', 1.01, 0.285, 0.71, 0.285, 0.16, { rimColor: 0xd8dce2, hubcap: true }));
  root.add(makeCarWheel('wheel_rr', 1.01, 0.285, -0.71, 0.285, 0.16, { rimColor: 0xd8dce2, hubcap: true }));

  const body = new THREE.Group();
  body.name = 'body';

  // Organisch geloftete Unterkarosserie mit echtem Tumblehome (bauchige Flanken, gewölbte Kotflügel!)
  const hullGeo = makeSymmetricLoft([
    { x: -1.78, profile: [[0.27, 0], [0.28, 0.56], [0.46, 0.65], [0.66, 0.61], [0.71, 0.46], [0.72, 0]] },
    { x: -1.55, profile: [[0.25, 0], [0.27, 0.66], [0.50, 0.745], [0.71, 0.715], [0.77, 0.54], [0.78, 0]] },
    { x: -1.01, profile: [[0.24, 0], [0.26, 0.68], [0.52, 0.76], [0.73, 0.735], [0.79, 0.56], [0.80, 0]] },
    { x: -0.55, profile: [[0.23, 0], [0.25, 0.69], [0.52, 0.765], [0.74, 0.74], [0.805, 0.58], [0.815, 0]] },
    { x: 0.45, profile: [[0.23, 0], [0.25, 0.69], [0.52, 0.765], [0.74, 0.735], [0.80, 0.58], [0.805, 0]] },
    { x: 1.05, profile: [[0.24, 0], [0.26, 0.68], [0.52, 0.755], [0.74, 0.725], [0.79, 0.54], [0.785, 0]] },
    { x: 1.62, profile: [[0.27, 0], [0.29, 0.64], [0.52, 0.725], [0.73, 0.69], [0.76, 0.50], [0.74, 0]] },
    { x: 1.78, profile: [[0.30, 0], [0.31, 0.56], [0.50, 0.66], [0.68, 0.63], [0.71, 0.46], [0.69, 0]] }
  ], { longSteps: 36 });
  addMesh(body, hullGeo, papyrusM);

  // Dunkle innere Radhäuser (streng hinter dem Rad, z <= 0.61) + erhabene Kotflügel-Radläufe!
  for (const ax of [-1.01, 1.01]) {
    for (const s of [-1, 1]) {
      addMesh(body, new THREE.CylinderGeometry(0.325, 0.325, 0.16, 24).rotateX(Math.PI / 2), wellM, ax, 0.29, s * 0.54);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.028, 10, 26, Math.PI), papyrusM);
      arch.position.set(ax, 0.285, s * 0.76);
      body.add(arch);
    }
  }

  // Charakteristische Trabant-601-Heckflossen (weich auslaufend nach hinten!) & Front-Scheinwerfertöpfe
  for (const s of [-1, 1]) {
    const finGeo = makeSymmetricLoft([
      { x: 1.06, profile: [[0.74, 0], [0.77, 0.04], [0.79, 0.025], [0.795, 0]] },
      { x: 1.48, profile: [[0.72, 0], [0.76, 0.055], [0.825, 0.038], [0.835, 0]] },
      { x: 1.77, profile: [[0.67, 0], [0.73, 0.055], [0.81, 0.036], [0.82, 0]] }
    ], { longSteps: 14 });
    addMesh(body, finGeo, papyrusM, 0, 0, s * 0.655);

    // Runde Scheinwerfer-Kotflügelhörner vorne + Chromringe + Blinker darunter
    addMesh(body, new THREE.CylinderGeometry(0.115, 0.125, 0.22, 22).rotateZ(Math.PI / 2), papyrusM, -1.68, 0.63, s * 0.54);
    addMesh(body, new THREE.TorusGeometry(0.11, 0.015, 10, 26).rotateY(Math.PI / 2), chromeM, -1.785, 0.63, s * 0.54);
    addMesh(body, new THREE.BoxGeometry(0.05, 0.042, 0.11), amberM, -1.77, 0.48, s * 0.55);
  }

  // Gewölbtes Greenhouse (Verglasung mit Tumblehome) + Himmelblaues 3D-gewölbtes Dach!
  const cabinGlassGeo = makeSymmetricLoft([
    { x: -0.66, profile: [[0.80, 0], [0.81, 0.63], [0.86, 0.61], [0.88, 0]] },
    { x: -0.44, profile: [[0.82, 0], [0.83, 0.64], [1.22, 0.545], [1.25, 0]] },
    { x: 0.25, profile: [[0.82, 0], [0.83, 0.645], [1.26, 0.55], [1.29, 0]] },
    { x: 0.86, profile: [[0.82, 0], [0.83, 0.63], [1.22, 0.54], [1.25, 0]] },
    { x: 1.12, profile: [[0.79, 0], [0.80, 0.61], [0.86, 0.59], [0.88, 0]] }
  ], { longSteps: 20 });
  addMesh(body, cabinGlassGeo, winM);

  const roofGeo = makeCurvedShell([
    { x: -0.46, pts: [[1.265, 0.0], [1.26, 0.28], [1.238, 0.49], [1.21, 0.575]] },
    { x: -0.05, pts: [[1.315, 0.0], [1.308, 0.3], [1.28, 0.51], [1.242, 0.59]] },
    { x: 0.45, pts: [[1.31, 0.0], [1.302, 0.3], [1.275, 0.505], [1.238, 0.585]] },
    { x: 0.90, pts: [[1.255, 0.0], [1.248, 0.27], [1.225, 0.47], [1.198, 0.56]] }
  ], { longSteps: 20, thickness: 0.042 });
  addMesh(body, roofGeo, skyBlueM);

  // Schlanke A-, B- und C-Säulen, Regenrinne, Chrom-Zierleisten, Türgriffe & Spiegel
  for (const s of [-1, 1]) {
    addTube(body, [[-0.65, 0.79, s * 0.645], [-0.44, 1.22, s * 0.555]], 0.024, papyrusM);
    addTube(body, [[0.22, 0.8, s * 0.655], [0.22, 1.25, s * 0.565]], 0.022, papyrusM);
    addTube(body, [[1.09, 0.78, s * 0.635], [0.86, 1.21, s * 0.55]], 0.042, papyrusM);
    // Chrom-Regenrinne am Dachrand + Seiten-Chromzierleiste + Türgriff
    addTube(body, [[-0.45, 1.21, s * 0.575], [0.22, 1.245, s * 0.59], [0.89, 1.2, s * 0.56]], 0.011, chromeM);
    addTube(body, [[-1.62, 0.64, s * 0.75], [0.0, 0.65, s * 0.768], [1.62, 0.64, s * 0.725]], 0.012, chromeM);
    addMesh(body, new THREE.BoxGeometry(0.11, 0.02, 0.028), chromeM, 0.14, 0.71, s * 0.755);
  }
  // Linker Chrom-Außenspiegel + 2 Scheibenwischer
  addTube(body, [[-0.55, 0.83, 0.68], [-0.52, 0.9, 0.78]], 0.008, chromeM);
  addMesh(body, new THREE.BoxGeometry(0.035, 0.075, 0.125), chromeM, -0.52, 0.92, 0.8);
  for (const wz of [-0.22, 0.18]) {
    addTube(body, [[-0.65, 0.82, wz], [-0.54, 1.04, wz + 0.18]], 0.007, darkM);
  }

  // Innenraum: Sitze mit Kopfstützen, Armaturenbrett & animiertes Lenkrad!
  for (const sz of [-0.3, 0.3]) {
    addMesh(body, new THREE.BoxGeometry(0.42, 0.12, 0.44), interiorM, 0.02, 0.58, sz);
    addMesh(body, new THREE.BoxGeometry(0.14, 0.44, 0.42), interiorM, 0.2, 0.82, sz, 0, 0, -0.2);
    addMesh(body, new THREE.BoxGeometry(0.09, 0.13, 0.2), interiorM, 0.26, 1.07, sz);
  }
  addMesh(body, new THREE.BoxGeometry(0.28, 0.2, 1.18), darkM, -0.54, 0.82, 0);
  const steer = new THREE.Group();
  steer.name = 'steering_wheel';
  steer.position.set(-0.34, 0.92, 0.3);
  addMesh(steer, new THREE.TorusGeometry(0.145, 0.015, 10, 24).rotateY(Math.PI / 2), darkM, 0, 0, 0, 0, 0, -0.35);
  addMesh(steer, new THREE.BoxGeometry(0.02, 0.025, 0.28), chromeM, 0, 0, 0, 0, 0, -0.35);
  root.add(steer);

  // Frontgrill mit Chromrahmen, horizontalen Lamellen, Sachsenring-S, Chromstoßstangen & DDR-Kennzeichen!
  addMesh(body, new THREE.BoxGeometry(0.06, 0.22, 0.78), darkM, -1.77, 0.55, 0);
  addMesh(body, new THREE.BoxGeometry(0.075, 0.24, 0.82), chromeM, -1.762, 0.55, 0);
  addMesh(body, new THREE.BoxGeometry(0.08, 0.19, 0.76), darkM, -1.768, 0.55, 0);
  for (let i = -2; i <= 2; i++) addMesh(body, new THREE.BoxGeometry(0.088, 0.012, 0.74), chromeM, -1.772, 0.55 + i * 0.036, 0);
  addMesh(body, new THREE.TorusGeometry(0.055, 0.011, 10, 20).rotateY(Math.PI / 2), chromeM, -1.815, 0.55, 0);
  // Geschwungene Chromstoßstangen vorne & hinten + Hörner + Kennzeichen
  addTube(body, [[-1.62, 0.33, -0.73], [-1.84, 0.33, -0.62], [-1.86, 0.33, 0], [-1.84, 0.33, 0.62], [-1.62, 0.33, 0.73]], 0.044, chromeM);
  addTube(body, [[1.62, 0.33, -0.71], [1.84, 0.33, -0.6], [1.86, 0.33, 0], [1.84, 0.33, 0.6], [1.62, 0.33, 0.71]], 0.044, chromeM);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.11, 0.15, 0.055), darkM, -1.87, 0.35, s * 0.42);
    addMesh(body, new THREE.BoxGeometry(0.11, 0.15, 0.055), darkM, 1.87, 0.35, s * 0.42);
  }
  addMesh(body, new THREE.BoxGeometry(0.015, 0.095, 0.42), plateM, -1.84, 0.35, 0);
  addMesh(body, new THREE.BoxGeometry(0.015, 0.095, 0.42), plateM, 1.81, 0.56, 0);
  // Auspuffendrohr links/rechts hinten
  addMesh(body, new THREE.CylinderGeometry(0.022, 0.022, 0.25, 14).rotateZ(Math.PI / 2), chromeM, 1.72, 0.22, -0.44);
  root.add(body);

  // Gewölbte, zu öffnende Motorhaube (Scharnier bei x = -0.68)
  const hood = new THREE.Group();
  hood.name = 'hood';
  hood.position.set(-0.68, 0.81, 0);
  const hoodShell = makeCurvedShell([
    { x: -1.04, pts: [[0.01, 0.0], [0.005, 0.26], [-0.015, 0.45], [-0.045, 0.54]] },
    { x: -0.52, pts: [[0.038, 0.0], [0.032, 0.28], [0.01, 0.50], [-0.018, 0.59]] },
    { x: 0.0, pts: [[0.025, 0.0], [0.02, 0.28], [0.0, 0.52], [-0.02, 0.61]] }
  ], { longSteps: 14, thickness: 0.025 });
  addMesh(hood, hoodShell, papyrusM);
  addTube(hood, [[-1.02, 0.018, 0], [-0.52, 0.046, 0], [-0.04, 0.032, 0]], 0.011, chromeM);
  root.add(hood);

  // Beleuchtung
  const head = new THREE.Group();
  head.name = 'light_head';
  addMesh(head, new THREE.CylinderGeometry(0.1, 0.1, 0.025, 22).rotateZ(Math.PI / 2), stdMat(0xffffff, 0.1, 0.1), -1.79, 0.63, 0.54);
  addMesh(head, new THREE.CylinderGeometry(0.1, 0.1, 0.025, 22).rotateZ(Math.PI / 2), stdMat(0xffffff, 0.1, 0.1), -1.79, 0.63, -0.54);
  root.add(head);

  const tail = new THREE.Group();
  tail.name = 'light_tail';
  for (const s of [-1, 1]) {
    addMesh(tail, new THREE.BoxGeometry(0.035, 0.18, 0.072), stdMat(0xb91c1c, 0.25, 0.1), 1.8, 0.67, s * 0.655);
  }
  root.add(tail);

  const brake = new THREE.Group();
  brake.name = 'light_brake';
  for (const s of [-1, 1]) {
    addMesh(brake, new THREE.BoxGeometry(0.04, 0.075, 0.064), stdMat(0xff2222, 0.25, 0.1), 1.805, 0.72, s * 0.655);
  }
  root.add(brake);

  const outer = new THREE.Group();
  outer.add(root);
  return { scene: outer };
}

// ============================================================================
// 4. BIERKASTEN-MOPED (Echter offener Bierkasten mit Fächern & 12 Flaschen + Kart-Rohrrahmen!)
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

  // Breite Kart-Slicks auf goldenen Tiefbett-Alufelgen
  root.add(makeCarWheel('wheel_fl', -0.54, 0.165, 0.39, 0.165, 0.135, { rimColor: 0xf59e0b, hubcap: false, spokes: 5, lugs: 3 }));
  root.add(makeCarWheel('wheel_fr', -0.54, 0.165, -0.39, 0.165, 0.135, { rimColor: 0xf59e0b, hubcap: false, spokes: 5, lugs: 3 }));
  root.add(makeCarWheel('wheel_rl', 0.54, 0.175, 0.43, 0.175, 0.17, { rimColor: 0xf59e0b, hubcap: false, spokes: 5, lugs: 3 }));
  root.add(makeCarWheel('wheel_rr', 0.54, 0.175, -0.43, 0.175, 0.17, { rimColor: 0xf59e0b, hubcap: false, spokes: 5, lugs: 3 }));

  const body = new THREE.Group();
  body.name = 'body';

  // Geschweißter Kart-Rohrrahmen mit Frontrammbügel & seitlichen Nerf-Bars
  addTube(body, [[-0.64, 0.16, -0.22], [-0.66, 0.16, 0.22], [-0.52, 0.16, 0.28], [0.54, 0.175, 0.28], [0.58, 0.175, -0.28], [-0.52, 0.16, -0.28], [-0.64, 0.16, -0.22]], 0.017, frameM);
  addTube(body, [[-0.54, 0.165, -0.34], [-0.54, 0.165, 0.34]], 0.015, frameM); // Vorderachse
  addTube(body, [[0.54, 0.175, -0.39], [0.54, 0.175, 0.39]], 0.02, chromeM); // Hinterachse
  // Kettenrad & Bremsscheibe auf Hinterachse
  addMesh(body, new THREE.CylinderGeometry(0.088, 0.088, 0.01, 20).rotateX(Math.PI / 2), aluM, 0.54, 0.175, -0.18);
  addMesh(body, new THREE.CylinderGeometry(0.082, 0.082, 0.012, 20).rotateX(Math.PI / 2), chromeM, 0.54, 0.175, 0.18);
  for (const s of [-1, 1]) {
    addTube(body, [[-0.3, 0.16, s * 0.28], [-0.24, 0.19, s * 0.42], [0.24, 0.19, s * 0.42], [0.3, 0.17, s * 0.28]], 0.012, chromeM); // Nerf-Bars
    addMesh(body, new THREE.BoxGeometry(0.045, 0.11, 0.04), aluM, -0.49, 0.23, s * 0.22, 0, 0, -0.35); // Gas-/Bremspedal
  }

  // Echter hohler Bierkasten (4 Außenwände mit Griffmulden, Rippen, Boden & Flaschenfächern!)
  addMesh(body, new THREE.BoxGeometry(0.58, 0.028, 0.44), crateDarkM, 0.06, 0.2, 0);
  // Seitenwände links & rechts + Vorder- & Rückwand + oberer Randwulst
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

  // 12 realistische gedrehte Bierflaschen (LatheGeometry mit Etikett & Kronkorken!) im vorderen Kastenfach
  const bottleProf = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.031, 0),
    new THREE.Vector2(0.031, 0.13),
    new THREE.Vector2(0.016, 0.19),
    new THREE.Vector2(0.013, 0.24),
    new THREE.Vector2(0.015, 0.248),
    new THREE.Vector2(0, 0.248)
  ];
  const bottleGeo = new THREE.LatheGeometry(bottleProf, 14);
  for (let ix = 0; ix < 3; ix++) {
    for (let iz = 0; iz < 4; iz++) {
      const bx = -0.165 + ix * 0.088;
      const bz = -0.135 + iz * 0.09;
      addMesh(body, bottleGeo, bottleM, bx, 0.33, bz);
      addMesh(body, new THREE.CylinderGeometry(0.0315, 0.0315, 0.055, 12), labelM, bx, 0.42, bz);
      addMesh(body, new THREE.CylinderGeometry(0.0155, 0.0155, 0.01, 10), capM, bx, 0.582, bz);
    }
  }

  // Gepolsterte Rennsitz-Auflage auf der hinteren Kastenhälfte
  const padGeo = makeSymmetricLoft([
    { x: 0.06, profile: [[0.51, 0], [0.52, 0.17], [0.565, 0.175], [0.585, 0.12], [0.59, 0]] },
    { x: 0.20, profile: [[0.51, 0], [0.52, 0.195], [0.57, 0.2], [0.595, 0.14], [0.60, 0]] },
    { x: 0.35, profile: [[0.51, 0], [0.52, 0.18], [0.57, 0.185], [0.59, 0.13], [0.595, 0]] }
  ], { longSteps: 12 });
  addMesh(body, padGeo, seatM);

  // Lenksäule, BMX-Lenker mit Querstrebe & Griffen + Chrom-Resonanzauspuff rechts
  addTube(body, [[-0.45, 0.17, 0], [-0.31, 0.72, 0]], 0.015, chromeM);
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
// 5. MONSTERTRUCK (Gelofteter Classic American Pickup mit 4-Link-Fahrwerk,
//    8 Federbeinen, Kardanwellen, Blower-Scoop, V-Chevron-Monsterreifen & Stacks!)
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
    steerAxis: [0, 1, 0],
    exhaustTips: [[0.66, 2.58, -0.94], [0.66, 2.58, 0.94]],
    cameras: {
      cockpitEye: [-0.22, 2.08, 0.44],
      cockpitLook: [-12.2, 1.72, 0.44],
      hoodEye: [-1.05, 2.02, 0],
      hoodLook: [-13.0, 1.65, 0],
      chaseDist: 7.8,
      chaseHeight: 2.65
    },
    engineBay: { min: [-2.05, 1.05, -0.52], max: [-1.1, 1.62, 0.52] }
  };

  const paintM = paintMat(0xdc2626, 0.2, 0.35, 1.0, 0.06); // Metallic Candy Red
  const stripeM = paintMat(0xf8fafc, 0.22, 0.15, 1.0, 0.08);
  const accentM = paintMat(0xfacc15, 0.24, 0.35, 0.8, 0.15); // Gelbes 4-Link-Fahrwerk
  const frameM = stdMat(0x141820, 0.58, 0.58);
  const chromeM = stdMat(0xe8eef6, 0.09, 0.96);
  const winM = glassMat(0x0f172a, 0.65);
  const amberM = paintMat(0xf59e0b, 0.15, 0.1, 1.0, 0.08);
  const plateM = makeTextCanvasMat('BIGFOOT', { bg: '#facc15', fg: '#111827', border: '#111827', w: 256, h: 64, font: 'bold 38px sans-serif' });

  // 4× 66" Terra-Monsterreifen mit echten V-Chevron-Stollen & Beadlock-Felgen!
  root.add(makeCarWheel('wheel_fl', -1.43, 0.62, 1.06, 0.62, 0.48, { rimColor: 0xd6dce4, hubcap: false, chevron: true, spokes: 6, beadlock: true, lugs: 8 }));
  root.add(makeCarWheel('wheel_fr', -1.43, 0.62, -1.06, 0.62, 0.48, { rimColor: 0xd6dce4, hubcap: false, chevron: true, spokes: 6, beadlock: true, lugs: 8 }));
  root.add(makeCarWheel('wheel_rl', 1.43, 0.62, 1.06, 0.62, 0.48, { rimColor: 0xd6dce4, hubcap: false, chevron: true, spokes: 6, beadlock: true, lugs: 8 }));
  root.add(makeCarWheel('wheel_rr', 1.43, 0.62, -1.06, 0.62, 0.48, { rimColor: 0xd6dce4, hubcap: false, chevron: true, spokes: 6, beadlock: true, lugs: 8 }));

  const body = new THREE.Group();
  body.name = 'body';

  // Schwerlast-Starrachsen, Differentiale, Verteilergetriebe, Kardanwellen, 4-Link & 8 Federbeine!
  addMesh(body, new THREE.BoxGeometry(0.45, 0.28, 0.38), frameM, -0.1, 0.96, 0); // Verteilergetriebe
  for (const ax of [-1.43, 1.43]) {
    addMesh(body, new THREE.CylinderGeometry(0.082, 0.082, 1.92, 16).rotateX(Math.PI / 2), frameM, ax, 0.62, 0);
    addMesh(body, new THREE.SphereGeometry(0.18, 16, 12), frameM, ax, 0.62, 0);
    addTube(body, [[-0.1, 0.94, 0], [ax, 0.62, 0]], 0.042, chromeM); // Kardanwelle
    for (const s of [-1, 1]) {
      // Obere & untere 4-Link-Längslenker (gelb)
      addTube(body, [[ax, 0.56, s * 0.58], [ax * 0.24, 0.98, s * 0.46]], 0.028, accentM);
      addTube(body, [[ax, 0.72, s * 0.5], [ax * 0.28, 1.1, s * 0.4]], 0.024, accentM);
      // Doppel-Coilover-Federbeine pro Rad!
      for (const off of [-0.09, 0.09]) {
        addTube(body, [[ax + off, 0.66, s * 0.64], [ax * 0.94 + off, 1.24, s * 0.56]], 0.022, chromeM);
        addSpring(body, [ax + off, 0.74, s * 0.64], [ax * 0.95 + off, 1.18, s * 0.57], 0.048, 0.01, 7, accentM);
      }
    }
  }
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(4.05, 0.16, 0.12), frameM, 0, 1.1, s * 0.48);
    // Seitliche Einstiegsbügel (Step Bars)
    addTube(body, [[-0.65, 1.12, s * 0.52], [-0.55, 0.88, s * 0.92], [0.35, 0.88, s * 0.92], [0.45, 1.12, s * 0.52]], 0.032, chromeM);
  }

  // Geloftete gewölbte Pickup-Unterkarosserie (geschwungene Kotflügel, keine gerade Kiste!)
  const truckLower = makeSymmetricLoft([
    { x: -2.22, profile: [[1.18, 0], [1.20, 0.80], [1.44, 0.92], [1.66, 0.88], [1.70, 0.65], [1.71, 0]] },
    { x: -1.45, profile: [[1.15, 0], [1.18, 0.88], [1.48, 0.99], [1.71, 0.94], [1.76, 0.70], [1.77, 0]] },
    { x: -0.78, profile: [[1.14, 0], [1.17, 0.89], [1.48, 0.995], [1.72, 0.945], [1.76, 0.72], [1.77, 0]] },
    { x: 0.65, profile: [[1.14, 0], [1.17, 0.89], [1.48, 0.995], [1.71, 0.94], [1.75, 0.72], [1.75, 0]] },
    { x: 2.18, profile: [[1.16, 0], [1.19, 0.87], [1.47, 0.97], [1.70, 0.92], [1.73, 0.70], [1.72, 0]] },
    { x: 2.28, profile: [[1.20, 0], [1.22, 0.80], [1.46, 0.91], [1.67, 0.86], [1.70, 0.65], [1.69, 0]] }
  ], { longSteps: 28 });
  addMesh(body, truckLower, paintM);

  // Offene Ladeflächen-Wanne hinten + weiße Racing-Seitenstreifen + abgerundete Fender Flares!
  addMesh(body, new THREE.BoxGeometry(1.45, 0.06, 1.56), frameM, 1.44, 1.74, 0);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(4.2, 0.11, 0.025), stripeM, 0.02, 1.48, s * 0.99);
    // Runde Kotflügel-Verbreiterungen über den riesigen Rädern
    for (const ax of [-1.43, 1.43]) {
      const flare = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.075, 10, 22, Math.PI * 0.78), frameM);
      flare.position.set(ax, 1.08, s * 0.99);
      flare.rotation.z = Math.PI * 0.11;
      body.add(flare);
    }
  }

  // Geloftete aerodynamisch angeschrägte Pickup-Kabine (schräge A-Säule, gewölbtes Dach!)
  const cabGlassGeo = makeSymmetricLoft([
    { x: -0.96, profile: [[1.73, 0], [1.74, 0.87], [1.80, 0.84], [1.82, 0]] },
    { x: -0.62, profile: [[1.74, 0], [1.75, 0.88], [2.25, 0.76], [2.30, 0]] },
    { x: 0.42, profile: [[1.74, 0], [1.75, 0.88], [2.26, 0.76], [2.30, 0]] },
    { x: 0.62, profile: [[1.73, 0], [1.74, 0.87], [2.20, 0.75], [2.24, 0]] }
  ], { longSteps: 16 });
  addMesh(body, cabGlassGeo, winM);

  const cabRoof = makeCurvedShell([
    { x: -0.66, pts: [[2.31, 0], [2.30, 0.4], [2.26, 0.72], [2.22, 0.79]] },
    { x: -0.05, pts: [[2.34, 0], [2.33, 0.42], [2.28, 0.73], [2.24, 0.80]] },
    { x: 0.58, pts: [[2.31, 0], [2.30, 0.4], [2.26, 0.72], [2.22, 0.79]] }
  ], { longSteps: 14, thickness: 0.055 });
  addMesh(body, cabRoof, paintM);

  // Kabinen-Säulen, Heckwand, Chrom-Truckspiegel & Türgriffe
  for (const s of [-1, 1]) {
    addTube(body, [[-0.94, 1.74, s * 0.88], [-0.62, 2.26, s * 0.77]], 0.038, paintM);
    addTube(body, [[0.56, 1.74, s * 0.88], [0.54, 2.26, s * 0.77]], 0.058, paintM);
    // Große Chrom-Truck-Spiegel am Bügel
    addTube(body, [[-0.78, 1.78, s * 0.91], [-0.74, 1.9, s * 1.12], [-0.72, 2.12, s * 1.12], [-0.66, 2.18, s * 0.82]], 0.012, chromeM);
    addMesh(body, new THREE.BoxGeometry(0.05, 0.24, 0.12), chromeM, -0.74, 2.0, s * 1.12);
    addMesh(body, new THREE.BoxGeometry(0.14, 0.032, 0.04), chromeM, 0.22, 1.62, s * 0.97);
  }
  addMesh(body, new THREE.BoxGeometry(0.12, 0.56, 1.64), paintM, 0.58, 2.0, 0);

  // Kühlergrill + Chrom-Rammschutz + Kennzeichen + Überrollbügel mit 4 KC-Dachscheinwerfern + Dual Chrome Stacks!
  addMesh(body, new THREE.BoxGeometry(0.08, 0.38, 1.64), chromeM, -2.23, 1.44, 0);
  addMesh(body, new THREE.BoxGeometry(0.09, 0.32, 1.56), frameM, -2.235, 1.44, 0);
  for (let i = -2; i <= 2; i++) addMesh(body, new THREE.BoxGeometry(0.105, 0.022, 1.54), chromeM, -2.24, 1.44 + i * 0.058, 0);
  addTube(body, [[-2.35, 1.18, -0.94], [-2.35, 1.18, 0.94]], 0.05, chromeM);
  addTube(body, [[-2.35, 1.18, -0.48], [-2.35, 1.66, -0.44], [-2.35, 1.66, 0.44], [-2.35, 1.18, 0.48]], 0.038, chromeM);
  addMesh(body, new THREE.BoxGeometry(0.02, 0.14, 0.44), plateM, -2.38, 1.24, 0);
  addMesh(body, new THREE.BoxGeometry(0.02, 0.14, 0.44), plateM, 2.31, 1.38, 0);
  // 5 orange Dach-Positionsleuchten (US Pickup-Stil!)
  for (const lz of [-0.54, -0.26, 0, 0.26, 0.54]) addMesh(body, new THREE.BoxGeometry(0.07, 0.04, 0.06), amberM, -0.56, 2.34, lz);

  // Verchromter Überrollbügel + 4 KC-Scheinwerfer + 2 hohe Auspuff-Stacks mit abgeschrägter Spitze!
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

  // Gewölbte, zu öffnende Haube mit Chrom-Supercharger-Blower-Scoop & 3 roten Klappen!
  const hood = new THREE.Group();
  hood.name = 'hood';
  hood.position.set(-0.98, 1.76, 0);
  const hoodShell = makeCurvedShell([
    { x: -1.20, pts: [[0.01, 0], [0.005, 0.42], [-0.025, 0.74], [-0.06, 0.85]] },
    { x: -0.60, pts: [[0.045, 0], [0.038, 0.44], [0.0, 0.78], [-0.04, 0.89]] },
    { x: 0.0, pts: [[0.03, 0], [0.024, 0.44], [-0.01, 0.78], [-0.04, 0.89]] }
  ], { longSteps: 14, thickness: 0.035 });
  addMesh(hood, hoodShell, paintM);
  // Verchromter V8-Kompressor-Scoop durch die Haube!
  addMesh(hood, new THREE.BoxGeometry(0.54, 0.18, 0.44), chromeM, -0.56, 0.13, 0);
  for (const bz of [-0.13, 0, 0.13]) {
    addMesh(hood, new THREE.CylinderGeometry(0.055, 0.055, 0.05, 16).rotateZ(Math.PI / 2), paintMat(0xef4444, 0.2, 0.3), -0.84, 0.15, bz);
  }
  root.add(hood);

  // Quad-Scheinwerfer & Rückleuchten
  const head = new THREE.Group();
  head.name = 'light_head';
  for (const s of [-1, 1]) {
    addMesh(head, new THREE.BoxGeometry(0.05, 0.14, 0.16), stdMat(0xffffff, 0.1, 0.1), -2.26, 1.5, s * 0.66);
    addMesh(head, new THREE.BoxGeometry(0.05, 0.12, 0.16), amberM, -2.26, 1.35, s * 0.66);
  }
  root.add(head);

  const tail = new THREE.Group();
  tail.name = 'light_tail';
  for (const s of [-1, 1]) addMesh(tail, new THREE.BoxGeometry(0.05, 0.28, 0.13), stdMat(0xb91c1c, 0.25, 0.1), 2.29, 1.48, s * 0.82);
  root.add(tail);

  const brake = new THREE.Group();
  brake.name = 'light_brake';
  for (const s of [-1, 1]) addMesh(brake, new THREE.BoxGeometry(0.055, 0.12, 0.11), stdMat(0xff2222, 0.25, 0.1), 2.295, 1.54, s * 0.82);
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
