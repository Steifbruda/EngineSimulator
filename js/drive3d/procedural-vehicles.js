// Prozedurale 3D-Fahrzeugmodelle (vehicle-v1-Format) für Simson S51, Schwalbe KR51/2,
// Trabant 601, Bierkasten-Moped und Monstertruck.
import * as THREE from '../vendor/three/three.module.min.js';

function mat(color, roughness = 0.4, metalness = 0.15, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function addBox(parent, w, h, d, x, y, z, material, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function addCyl(parent, rt, rb, h, seg, x, y, z, material, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function makeCarWheel(name, x, y, z, radius, width, rimColor = 0xd4d8de, lugCount = 4) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  const tireM = mat(0x1b1e23, 0.85, 0.05);
  const rimM = mat(rimColor, 0.28, 0.72);
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 24), tireM);
  tire.rotation.x = Math.PI / 2;
  g.add(tire);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.012, 18), rimM);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.025, 12), mat(0xcbd5e1, 0.2, 0.85));
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  for (let i = 0; i < lugCount; i++) {
    const a = (i / lugCount) * Math.PI * 2;
    const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, width + 0.03, 6), mat(0x94a3b8, 0.2, 0.9));
    lug.rotation.x = Math.PI / 2;
    lug.position.set(Math.cos(a) * radius * 0.36, Math.sin(a) * radius * 0.36, 0);
    g.add(lug);
  }
  return g;
}

function makeSpokedWheel(name, x, y, z, radius = 0.29, width = 0.075) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  const tireM = mat(0x181a1f, 0.88, 0.04);
  const chromeM = mat(0xe2e8f0, 0.16, 0.92);
  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.04, 0.042, 12, 28), tireM);
  g.add(tire);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.078, 0.016, 8, 28), chromeM);
  g.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, width + 0.02, 14), mat(0x94a3b8, 0.3, 0.8));
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, (radius - 0.08) * 2, 5), chromeM);
    sp.rotation.z = a;
    g.add(sp);
  }
  return g;
}

function buildSimsonS51() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    hasHood: false,
    isBike: true,
    wheelRadius: 0.29,
    wheelbase: 1.21,
    steerAxis: [0.91, 0.41, 0],
    engineBay: { min: [-0.32, 0.26, -0.18], max: [0.16, 0.62, 0.18] }
  };

  const frameM = mat(0x181c22, 0.45, 0.5);
  const tankM = mat(0xeab308, 0.24, 0.18); // Saharabraun / Rapsgelb
  const chromeM = mat(0xe5e7eb, 0.14, 0.94);
  const seatM = mat(0x1c1917, 0.82, 0.05);
  const aluM = mat(0xa8b3c2, 0.35, 0.8);

  // Wheels (front -X, rear +X)
  root.add(makeSpokedWheel('wheel_fl', -0.605, 0.29, 0, 0.29));
  root.add(makeSpokedWheel('wheel_rl', 0.605, 0.29, 0, 0.29));

  const body = new THREE.Group();
  body.name = 'body';
  // Main frame backbone & downtube
  addCyl(body, 0.022, 0.022, 0.72, 10, -0.05, 0.66, 0, frameM, 0, 0, 1.38);
  addCyl(body, 0.02, 0.02, 0.52, 10, -0.34, 0.48, 0, frameM, 0, 0, -0.45);
  // Swingarm
  addBox(body, 0.52, 0.032, 0.025, 0.36, 0.29, 0.085, frameM);
  addBox(body, 0.52, 0.032, 0.025, 0.36, 0.29, -0.085, frameM);
  // Rear shocks
  addCyl(body, 0.018, 0.018, 0.34, 8, 0.46, 0.48, 0.095, chromeM, 0, 0, -0.42);
  addCyl(body, 0.018, 0.018, 0.34, 8, 0.46, 0.48, -0.095, chromeM, 0, 0, -0.42);
  // Front telescopic fork
  addCyl(body, 0.018, 0.018, 0.66, 10, -0.5, 0.56, 0.08, chromeM, 0, 0, 0.34);
  addCyl(body, 0.018, 0.018, 0.66, 10, -0.5, 0.56, -0.08, chromeM, 0, 0, 0.34);
  // Handlebar
  addCyl(body, 0.012, 0.012, 0.64, 10, -0.37, 0.91, 0, chromeM, Math.PI / 2, 0, 0);
  // Fenders
  const fFender = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.032, 8, 16, Math.PI * 0.65), chromeM);
  fFender.position.set(-0.605, 0.29, 0);
  fFender.rotation.z = Math.PI * 0.22;
  body.add(fFender);
  const rFender = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.035, 8, 16, Math.PI * 0.65), chromeM);
  rFender.position.set(0.605, 0.29, 0);
  rFender.rotation.z = Math.PI * 0.12;
  body.add(rFender);
  // Büffeltank + Herzkasten + Sitzbank
  addBox(body, 0.44, 0.18, 0.22, -0.15, 0.76, 0, tankM, 0, 0, -0.08);
  addCyl(body, 0.11, 0.11, 0.42, 14, -0.15, 0.78, 0, tankM, 0, 0, Math.PI / 2);
  addBox(body, 0.24, 0.22, 0.21, 0.08, 0.56, 0, tankM);
  addBox(body, 0.56, 0.11, 0.21, 0.35, 0.74, 0, seatM, 0, 0, 0.03);
  // Exhaust (AOA / Reso on right side)
  addCyl(body, 0.017, 0.017, 0.38, 10, -0.16, 0.28, -0.13, chromeM, 0, 0, 1.15);
  addCyl(body, 0.036, 0.036, 0.68, 14, 0.34, 0.22, -0.15, chromeM, 0, 0, Math.PI / 2);
  // Engine block placeholder (shows when engine bay empty / complements engine)
  addBox(body, 0.26, 0.19, 0.18, -0.06, 0.38, 0, aluM);
  root.add(body);

  // Lights
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.09, 14), mat(0xffffff, 0.2, 0.2));
  head.name = 'light_head';
  head.rotation.z = Math.PI / 2;
  head.position.set(-0.48, 0.8, 0);
  root.add(head);

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.04, 12), mat(0xaa1111, 0.3, 0.1));
  tail.name = 'light_tail';
  tail.rotation.z = Math.PI / 2;
  tail.position.set(0.76, 0.62, 0);
  root.add(tail);

  const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.042, 12), mat(0xff2222, 0.3, 0.1));
  brake.name = 'light_brake';
  brake.rotation.z = Math.PI / 2;
  brake.position.set(0.765, 0.65, 0);
  root.add(brake);

  const outer = new THREE.Group();
  outer.add(root);
  return { scene: outer };
}

function buildSimsonSchwalbe() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    hasHood: false,
    isBike: true,
    wheelRadius: 0.26,
    wheelbase: 1.24,
    steerAxis: [0.92, 0.39, 0],
    engineBay: { min: [-0.28, 0.24, -0.18], max: [0.18, 0.56, 0.18] }
  };

  const paintM = mat(0xd97706, 0.26, 0.15); // Saharabraun
  const creamM = mat(0xfef3c7, 0.35, 0.1);
  const chromeM = mat(0xe5e7eb, 0.16, 0.9);
  const seatM = mat(0x1c1917, 0.8, 0.05);

  root.add(makeSpokedWheel('wheel_fl', -0.62, 0.26, 0, 0.26));
  root.add(makeSpokedWheel('wheel_rl', 0.62, 0.26, 0, 0.26));

  const body = new THREE.Group();
  body.name = 'body';
  // Front fender + legshield (Knieblech) + Lampenmaske
  addBox(body, 0.3, 0.22, 0.18, -0.58, 0.42, 0, paintM);
  addBox(body, 0.14, 0.54, 0.42, -0.38, 0.58, 0, paintM, 0, 0, -0.22);
  addBox(body, 0.24, 0.22, 0.24, -0.45, 0.82, 0, paintM, 0, 0, -0.15);
  // Motortunnel + Trittbretter
  addBox(body, 0.42, 0.24, 0.18, -0.12, 0.4, 0, paintM);
  addBox(body, 0.42, 0.04, 0.44, -0.12, 0.28, 0, chromeM);
  // Rear Panzer (Haube) + Sitzbank
  addBox(body, 0.72, 0.34, 0.38, 0.42, 0.52, 0, paintM);
  addBox(body, 0.54, 0.12, 0.24, 0.32, 0.73, 0, seatM);
  // Handlebar grips
  addCyl(body, 0.014, 0.014, 0.6, 10, -0.36, 0.9, 0, creamM, Math.PI / 2, 0, 0);
  // Exhaust
  addCyl(body, 0.032, 0.032, 0.72, 12, 0.3, 0.2, 0.16, chromeM, 0, 0, Math.PI / 2);
  root.add(body);

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.06, 14), mat(0xffffff, 0.2, 0.2));
  head.name = 'light_head';
  head.rotation.z = Math.PI / 2;
  head.position.set(-0.56, 0.82, 0);
  root.add(head);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.07), mat(0xb91c1c, 0.3, 0.1));
  tail.name = 'light_tail';
  tail.position.set(0.79, 0.55, 0);
  root.add(tail);

  const brake = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.05, 0.06), mat(0xff2222, 0.3, 0.1));
  brake.name = 'light_brake';
  brake.position.set(0.795, 0.58, 0);
  root.add(brake);

  const outer = new THREE.Group();
  outer.add(root);
  return { scene: outer };
}

function buildTrabant601() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    hasHood: true,
    isBike: false,
    wheelRadius: 0.28,
    wheelbase: 2.02,
    hoodOpenRad: -0.85,
    steerAxis: [0, 1, 0],
    engineBay: { min: [-1.52, 0.24, -0.36], max: [-0.82, 0.72, 0.36] }
  };

  const papyrusM = mat(0xe8e2cf, 0.35, 0.06); // Papyrusweiß
  const skyBlueM = mat(0x7dd3fc, 0.28, 0.08); // Himmelblau Dach
  const chromeM = mat(0xdbe3ec, 0.15, 0.9);
  const darkM = mat(0x1f2937, 0.75, 0.1);
  const glassM = mat(0x93c5fd, 0.1, 0.15, { transparent: true, opacity: 0.42 });

  // 4 Wheels (13" Trabant)
  root.add(makeCarWheel('wheel_fl', -1.01, 0.28, 0.68, 0.28, 0.16, 0xd4d8de, 4));
  root.add(makeCarWheel('wheel_fr', -1.01, 0.28, -0.68, 0.28, 0.16, 0xd4d8de, 4));
  root.add(makeCarWheel('wheel_rl', 1.01, 0.28, 0.68, 0.28, 0.16, 0xd4d8de, 4));
  root.add(makeCarWheel('wheel_rr', 1.01, 0.28, -0.68, 0.28, 0.16, 0xd4d8de, 4));

  const body = new THREE.Group();
  body.name = 'body';
  // Lower chassis + fenders + doors
  addBox(body, 3.42, 0.44, 1.44, 0.02, 0.48, 0, papyrusM);
  // Front grille & chrome bumper
  addBox(body, 0.06, 0.22, 0.76, -1.7, 0.52, 0, darkM);
  addBox(body, 0.1, 0.09, 1.48, -1.72, 0.3, 0, chromeM);
  addBox(body, 0.1, 0.09, 1.48, 1.74, 0.3, 0, chromeM);
  // Cabin pillars + Himmelblau roof
  addBox(body, 1.56, 0.08, 1.24, 0.18, 1.26, 0, skyBlueM);
  addBox(body, 1.42, 0.46, 1.2, 0.18, 0.98, 0, glassM);
  // A/B/C pillars
  addBox(body, 0.06, 0.52, 0.06, -0.48, 0.98, 0.59, papyrusM, 0, 0, -0.25);
  addBox(body, 0.06, 0.52, 0.06, -0.48, 0.98, -0.59, papyrusM, 0, 0, -0.25);
  addBox(body, 0.12, 0.52, 0.06, 0.88, 0.98, 0.59, papyrusM, 0, 0, 0.22);
  addBox(body, 0.12, 0.52, 0.06, 0.88, 0.98, -0.59, papyrusM, 0, 0, 0.22);
  // Rear trunk deck + subtle tailfins
  addBox(body, 0.72, 0.1, 1.38, 1.36, 0.74, 0, papyrusM);
  addBox(body, 0.65, 0.14, 0.08, 1.38, 0.78, 0.66, papyrusM);
  addBox(body, 0.65, 0.14, 0.08, 1.38, 0.78, -0.66, papyrusM);
  root.add(body);

  // Hinged Hood (hinged near windshield at x = -0.66)
  const hood = new THREE.Group();
  hood.name = 'hood';
  hood.position.set(-0.66, 0.75, 0);
  addBox(hood, 1.0, 0.06, 1.28, -0.5, 0.01, 0, papyrusM, 0, 0, 0.05);
  root.add(hood);

  // Round headlights
  const head = new THREE.Group();
  head.name = 'light_head';
  addCyl(head, 0.095, 0.095, 0.05, 16, -1.71, 0.56, 0.52, mat(0xffffff, 0.15, 0.2), 0, 0, Math.PI / 2);
  addCyl(head, 0.095, 0.095, 0.05, 16, -1.71, 0.56, -0.52, mat(0xffffff, 0.15, 0.2), 0, 0, Math.PI / 2);
  root.add(head);

  const tail = new THREE.Group();
  tail.name = 'light_tail';
  addBox(tail, 0.05, 0.16, 0.09, 1.74, 0.58, 0.64, mat(0xb91c1c, 0.3, 0.1));
  addBox(tail, 0.05, 0.16, 0.09, 1.74, 0.58, -0.64, mat(0xb91c1c, 0.3, 0.1));
  root.add(tail);

  const brake = new THREE.Group();
  brake.name = 'light_brake';
  addBox(brake, 0.052, 0.09, 0.08, 1.745, 0.64, 0.64, mat(0xff2222, 0.3, 0.1));
  addBox(brake, 0.052, 0.09, 0.08, 1.745, 0.64, -0.64, mat(0xff2222, 0.3, 0.1));
  root.add(brake);

  const outer = new THREE.Group();
  outer.add(root);
  return { scene: outer };
}

function buildBierkastenMoped() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    hasHood: false,
    isBike: false,
    wheelRadius: 0.16,
    wheelbase: 1.05,
    steerAxis: [0, 1, 0],
    engineBay: { min: [-0.25, 0.18, -0.18], max: [0.22, 0.45, 0.18] }
  };

  const frameM = mat(0x1f2937, 0.5, 0.6);
  const crateM = mat(0x15803d, 0.55, 0.05); // Grüner Bierkasten
  const seatM = mat(0xfacc15, 0.6, 0.05);
  const chromeM = mat(0xe5e7eb, 0.18, 0.9);

  root.add(makeCarWheel('wheel_fl', -0.525, 0.16, 0.38, 0.16, 0.12, 0xfbbf24, 4));
  root.add(makeCarWheel('wheel_fr', -0.525, 0.16, -0.38, 0.16, 0.12, 0xfbbf24, 4));
  root.add(makeCarWheel('wheel_rl', 0.525, 0.16, 0.42, 0.17, 0.15, 0xfbbf24, 4));
  root.add(makeCarWheel('wheel_rr', 0.525, 0.16, -0.42, 0.17, 0.15, 0xfbbf24, 4));

  const body = new THREE.Group();
  body.name = 'body';
  addBox(body, 1.24, 0.04, 0.52, 0, 0.16, 0, frameM);
  // Beer crate body
  addBox(body, 0.54, 0.32, 0.42, 0.08, 0.36, 0, crateM);
  addBox(body, 0.46, 0.05, 0.36, 0.12, 0.54, 0, seatM);
  // Steering column & handlebar
  addCyl(body, 0.015, 0.015, 0.55, 8, -0.36, 0.42, 0, chromeM, 0, 0, 0.28);
  addCyl(body, 0.012, 0.012, 0.54, 8, -0.29, 0.68, 0, chromeM, Math.PI / 2, 0, 0);
  // Exhaust
  addCyl(body, 0.028, 0.028, 0.58, 10, 0.28, 0.24, -0.26, chromeM, 0, 0, Math.PI / 2);
  root.add(body);

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12), mat(0xffffff, 0.2, 0.2));
  head.name = 'light_head';
  head.rotation.z = Math.PI / 2;
  head.position.set(-0.46, 0.58, 0);
  root.add(head);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.14), mat(0xb91c1c, 0.3, 0.1));
  tail.name = 'light_tail';
  tail.position.set(0.62, 0.24, 0);
  root.add(tail);

  const outer = new THREE.Group();
  outer.add(root);
  return { scene: outer };
}

function buildMonstertruck() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    hasHood: true,
    isBike: false,
    wheelRadius: 0.62,
    wheelbase: 2.85,
    hoodOpenRad: -0.78,
    steerAxis: [0, 1, 0],
    engineBay: { min: [-2.05, 0.85, -0.52], max: [-1.1, 1.45, 0.52] }
  };

  const paintM = mat(0xdc2626, 0.28, 0.25); // Monster Red
  const frameM = mat(0x111827, 0.65, 0.45);
  const chromeM = mat(0xe2e8f0, 0.16, 0.92);
  const glassM = mat(0x93c5fd, 0.1, 0.2, { transparent: true, opacity: 0.45 });

  // Huge offroad wheels
  root.add(makeCarWheel('wheel_fl', -1.425, 0.62, 1.05, 0.62, 0.42, 0x94a3b8, 8));
  root.add(makeCarWheel('wheel_fr', -1.425, 0.62, -1.05, 0.62, 0.42, 0x94a3b8, 8));
  root.add(makeCarWheel('wheel_rl', 1.425, 0.62, 1.05, 0.62, 0.42, 0x94a3b8, 8));
  root.add(makeCarWheel('wheel_rr', 1.425, 0.62, -1.05, 0.62, 0.42, 0x94a3b8, 8));

  const body = new THREE.Group();
  body.name = 'body';
  // High chassis + suspension links
  addBox(body, 3.8, 0.18, 0.95, 0, 0.92, 0, frameM);
  addCyl(body, 0.04, 0.04, 0.72, 8, -1.425, 0.78, 0.52, chromeM, 0, 0, 0.15);
  addCyl(body, 0.04, 0.04, 0.72, 8, -1.425, 0.78, -0.52, chromeM, 0, 0, 0.15);
  addCyl(body, 0.04, 0.04, 0.72, 8, 1.425, 0.78, 0.52, chromeM, 0, 0, -0.15);
  addCyl(body, 0.04, 0.04, 0.72, 8, 1.425, 0.78, -0.52, chromeM, 0, 0, -0.15);
  // Pickup cab & bed lifted high
  addBox(body, 4.3, 0.58, 1.82, 0.05, 1.32, 0, paintM);
  addBox(body, 1.5, 0.62, 1.66, -0.2, 1.9, 0, paintM);
  addBox(body, 1.38, 0.46, 1.68, -0.2, 1.88, 0, glassM);
  // Rollbar
  addCyl(body, 0.045, 0.045, 0.62, 10, 0.68, 1.88, 0.68, chromeM);
  addCyl(body, 0.045, 0.045, 0.62, 10, 0.68, 1.88, -0.68, chromeM);
  addCyl(body, 0.045, 0.045, 1.4, 10, 0.68, 2.18, 0, chromeM, Math.PI / 2, 0, 0);
  // Bullbar
  addBox(body, 0.12, 0.18, 1.88, -2.14, 1.12, 0, chromeM);
  root.add(body);

  const hood = new THREE.Group();
  hood.name = 'hood';
  hood.position.set(-0.96, 1.61, 0);
  addBox(hood, 1.14, 0.08, 1.72, -0.57, 0.01, 0, paintM);
  root.add(hood);

  const head = new THREE.Group();
  head.name = 'light_head';
  addBox(head, 0.06, 0.16, 0.24, -2.12, 1.38, 0.62, mat(0xffffff, 0.2, 0.2));
  addBox(head, 0.06, 0.16, 0.24, -2.12, 1.38, -0.62, mat(0xffffff, 0.2, 0.2));
  root.add(head);

  const tail = new THREE.Group();
  tail.name = 'light_tail';
  addBox(tail, 0.06, 0.24, 0.14, 2.21, 1.38, 0.78, mat(0xb91c1c, 0.3, 0.1));
  addBox(tail, 0.06, 0.24, 0.14, 2.21, 1.38, -0.78, mat(0xb91c1c, 0.3, 0.1));
  root.add(tail);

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
