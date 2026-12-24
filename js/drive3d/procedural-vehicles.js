// Hochdetaillierte prozedurale 3D-Fahrzeugmodelle (vehicle-v1-Format) für:
//   - Simson S51 B2-4 (Moped)
//   - Simson Schwalbe KR51/2 (Roller)
//   - Trabant 601 S (Sachsenring Limousine)
//   - Bierkasten-Moped (Fun-Kart)
//   - Monstertruck (Lifted Offroad Fun-Truck)
// Koordinaten: Front = -X, Heck = +X, Oben = +Y, Links/Rechts = ±Z.
import * as THREE from '../vendor/three/three.module.min.js';

function mat(color, roughness = 0.35, metalness = 0.2, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function addMesh(parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function addTube(parent, pts, radius, material, tubularSegs = 20, radialSegs = 10) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false), material);
  parent.add(m);
  return m;
}

function addSpring(parent, p0, p1, radius, wireR, turns, material) {
  const a = new THREE.Vector3(...p0);
  const b = new THREE.Vector3(...p1);
  const dir = b.clone().sub(a);
  const len = dir.length();
  const up = dir.clone().normalize();
  const ref = Math.abs(up.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(up, ref).normalize();
  const v = new THREE.Vector3().crossVectors(up, u).normalize();
  const pts = [];
  const steps = turns * 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * turns * Math.PI * 2;
    pts.push(
      a.clone()
        .addScaledVector(up, t * len)
        .addScaledVector(u, Math.cos(ang) * radius)
        .addScaledVector(v, Math.sin(ang) * radius)
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, steps, wireR, 6, false), material);
  parent.add(m);
  return m;
}

function makeDetailedCarWheel(name, x, y, z, radius, width, { rimColor = 0xd6dbe2, hubcap = true, knobby = false, lugs = 4 } = {}) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);

  const tireM = mat(0x16181c, 0.88, 0.04);
  const rimM = mat(rimColor, 0.24, 0.78);
  const chromeM = mat(0xe6eaf0, 0.12, 0.95);
  const darkM = mat(0x2a2f38, 0.55, 0.5);

  // Profilierter Reifen (Lathe mit gewölbter Flanke)
  const rIn = radius * 0.58;
  const hw = width * 0.5;
  const pts = [
    new THREE.Vector2(rIn, -hw * 0.88),
    new THREE.Vector2(radius * 0.92, -hw),
    new THREE.Vector2(radius, -hw * 0.82),
    new THREE.Vector2(radius, hw * 0.82),
    new THREE.Vector2(radius * 0.92, hw),
    new THREE.Vector2(rIn, hw * 0.88)
  ];
  const tireGeo = new THREE.LatheGeometry(pts, 28);
  tireGeo.rotateX(Math.PI / 2);
  g.add(new THREE.Mesh(tireGeo, tireM));

  if (knobby) {
    const lugCount = 18;
    for (let i = 0; i < lugCount; i++) {
      const a = (i / lugCount) * Math.PI * 2;
      for (const side of [-1, 1]) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.14, 0.045, width * 0.36), tireM);
        block.position.set(Math.cos(a) * radius, Math.sin(a) * radius, side * width * 0.22);
        block.rotation.z = a + Math.PI / 2;
        g.add(block);
      }
    }
  }

  // Tiefbett-Felge + Bremsscheibe/Trommel
  const rimRing = new THREE.Mesh(new THREE.CylinderGeometry(rIn + 0.012, rIn + 0.012, width * 0.86, 22).rotateX(Math.PI / 2), rimM);
  g.add(rimRing);
  const face = new THREE.Mesh(new THREE.CylinderGeometry(rIn * 0.92, rIn * 0.86, width * 0.25, 22).rotateX(Math.PI / 2), rimM);
  face.position.z = z >= 0 ? width * 0.26 : -width * 0.26;
  g.add(face);

  const outSign = z >= 0 ? 1 : -1;
  if (hubcap) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(rIn * 0.54, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), chromeM);
    cap.rotation.x = outSign > 0 ? Math.PI / 2 : -Math.PI / 2;
    cap.position.z = outSign * (width * 0.36);
    g.add(cap);
  } else {
    for (let i = 0; i < lugs; i++) {
      const a = (i / lugs) * Math.PI * 2;
      const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.025, 6).rotateX(Math.PI / 2), chromeM);
      nut.position.set(Math.cos(a) * rIn * 0.44, Math.sin(a) * rIn * 0.44, outSign * width * 0.39);
      g.add(nut);
    }
    const centerHub = new THREE.Mesh(new THREE.CylinderGeometry(rIn * 0.24, rIn * 0.24, width * 0.42, 14).rotateX(Math.PI / 2), darkM);
    centerHub.position.z = outSign * width * 0.24;
    g.add(centerHub);
  }

  return g;
}

function makeDetailedSpokedWheel(name, x, y, z, radius = 0.29, tireTube = 0.042) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);

  const tireM = mat(0x16181c, 0.88, 0.04);
  const chromeM = mat(0xe8ecf2, 0.12, 0.96);
  const aluM = mat(0xa8b2be, 0.35, 0.82);

  // Reifen + Felgenbett
  g.add(new THREE.Mesh(new THREE.TorusGeometry(radius - tireTube, tireTube, 14, 32), tireM));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(radius - tireTube * 1.85, 0.017, 10, 32), chromeM));
  // Bremstrommel-Nabe mit Kühlrippen
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.088, 20).rotateX(Math.PI / 2), aluM);
  g.add(hub);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.13, 10).rotateX(Math.PI / 2), chromeM);
  g.add(axle);

  // 18 gekreuzte Speichen auf beiden Nabenseiten
  const rimR = radius - tireTube * 1.85;
  const spokeLen = rimR - 0.056;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const side = i % 2 === 0 ? 1 : -1;
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, spokeLen, 5), chromeM);
    const midR = 0.056 + spokeLen * 0.5;
    sp.position.set(Math.cos(a) * midR, Math.sin(a) * midR, side * 0.016);
    sp.rotation.z = a + Math.PI / 2 + side * 0.14;
    sp.rotation.x = side * 0.14;
    g.add(sp);
  }
  return g;
}

// ============================================================================
// 1. SIMSON S51 B2-4 (Klassisches DDR-Moped mit Büffeltank, Herzkasten & Reso)
// ============================================================================
function buildSimsonS51() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    hasHood: false,
    isBike: true,
    wheelRadius: 0.29,
    wheelbase: 1.21,
    steerAxis: [0.91, 0.41, 0],
    engineBay: { min: [-0.28, 0.26, -0.17], max: [0.16, 0.62, 0.17] }
  };

  const frameM = mat(0x16191f, 0.42, 0.55);
  const tankM = mat(0x16a34a, 0.22, 0.25); // Billardgrün (klassische Simson S51 Farbe!)
  const stripeM = mat(0xfef08a, 0.3, 0.15);
  const chromeM = mat(0xe8ecf2, 0.1, 0.96);
  const seatM = mat(0x191817, 0.82, 0.06);
  const rubberM = mat(0x14161a, 0.9, 0.03);
  const aluM = mat(0xb4bcc8, 0.32, 0.84);

  root.add(makeDetailedSpokedWheel('wheel_fl', -0.605, 0.29, 0, 0.29, 0.04));
  root.add(makeDetailedSpokedWheel('wheel_rl', 0.605, 0.29, 0, 0.29, 0.042));

  const body = new THREE.Group();
  body.name = 'body';

  // Geschwungener S51-Rohrrahmen (Hauptrahmen, Obergurt, Unterzug, Schwinge)
  addTube(body, [[-0.39, 0.78, 0], [-0.08, 0.72, 0], [0.06, 0.44, 0], [-0.04, 0.29, 0]], 0.019, frameM);
  addTube(body, [[0.02, 0.68, 0], [0.36, 0.68, 0], [0.68, 0.66, 0]], 0.015, frameM);
  // Hinterradschwinge & Streben
  for (const s of [-1, 1]) {
    addTube(body, [[0.06, 0.31, s * 0.075], [0.605, 0.29, s * 0.085]], 0.014, frameM);
    addTube(body, [[0.04, 0.33, s * 0.08], [0.38, 0.67, s * 0.08]], 0.011, frameM);
    // Federbeine hinten mit echten Chromfedern!
    addTube(body, [[0.56, 0.31, s * 0.1], [0.39, 0.66, s * 0.095]], 0.01, chromeM);
    addSpring(body, [0.53, 0.36, s * 0.1], [0.42, 0.6, s * 0.096], 0.022, 0.0045, 7, chromeM);
    // Telegabel vorne + Faltenbälge + Gabelbrücken
    addTube(body, [[-0.605, 0.29, s * 0.075], [-0.38, 0.85, s * 0.075]], 0.016, chromeM);
    addMesh(body, new THREE.CylinderGeometry(0.023, 0.023, 0.14, 12), rubberM, -0.5, 0.55, s * 0.075, 0, 0, 0.39);
    // Fußrasten
    addMesh(body, new THREE.CylinderGeometry(0.012, 0.012, 0.11, 10).rotateX(Math.PI / 2), rubberM, -0.05, 0.28, s * 0.18);
  }
  // Gabelbrücken + Tacho + geschwungener Lenker mit Griffen & Spiegeln
  addMesh(body, new THREE.BoxGeometry(0.06, 0.022, 0.19), aluM, -0.4, 0.83, 0, 0, 0, 0.39);
  addMesh(body, new THREE.BoxGeometry(0.06, 0.022, 0.19), aluM, -0.46, 0.68, 0, 0, 0, 0.39);
  addMesh(body, new THREE.CylinderGeometry(0.036, 0.034, 0.035, 16), chromeM, -0.41, 0.88, 0.04, 0, 0, 0.35);
  addTube(body, [[-0.39, 0.86, -0.05], [-0.35, 0.94, -0.18], [-0.31, 0.93, -0.34]], 0.011, chromeM);
  addTube(body, [[-0.39, 0.86, 0.05], [-0.35, 0.94, 0.18], [-0.31, 0.93, 0.34]], 0.011, chromeM);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.CylinderGeometry(0.015, 0.015, 0.11, 10).rotateX(Math.PI / 2), rubberM, -0.31, 0.93, s * 0.31);
  }
  // Linker Rückspiegel
  addTube(body, [[-0.33, 0.94, 0.24], [-0.34, 1.08, 0.29]], 0.004, chromeM);
  addMesh(body, new THREE.CylinderGeometry(0.048, 0.048, 0.012, 16).rotateZ(Math.PI / 2), frameM, -0.34, 1.1, 0.3);

  // Schutzbleche vorne & hinten (Silber/Chrom mit Streben)
  const fFender = new THREE.Mesh(new THREE.TorusGeometry(0.322, 0.036, 10, 22, Math.PI * 0.68), aluM);
  fFender.position.set(-0.605, 0.29, 0);
  fFender.rotation.z = Math.PI * 0.2;
  body.add(fFender);
  const rFender = new THREE.Mesh(new THREE.TorusGeometry(0.328, 0.04, 10, 22, Math.PI * 0.72), aluM);
  rFender.position.set(0.605, 0.29, 0);
  rFender.rotation.z = Math.PI * 0.08;
  body.add(rFender);

  // Charakteristischer abgerundeter Simson-Büffeltank + Tankdeckel + Zierstreifen
  const tankProfile = [
    new THREE.Vector2(0.01, -0.23),
    new THREE.Vector2(0.095, -0.21),
    new THREE.Vector2(0.115, -0.06),
    new THREE.Vector2(0.105, 0.12),
    new THREE.Vector2(0.065, 0.22),
    new THREE.Vector2(0.01, 0.24)
  ];
  const tankGeo = new THREE.LatheGeometry(tankProfile, 22);
  tankGeo.rotateZ(Math.PI / 2);
  tankGeo.scale(1.0, 0.82, 1.12);
  addMesh(body, tankGeo, tankM, -0.14, 0.77, 0, 0, 0, -0.1);
  addMesh(body, new THREE.CylinderGeometry(0.032, 0.032, 0.018, 16), chromeM, -0.22, 0.87, 0, 0, 0, -0.1);
  // Zierstreifen am Tank
  addMesh(body, new THREE.BoxGeometry(0.28, 0.018, 0.252), stripeM, -0.15, 0.77, 0, 0, 0, -0.1);

  // Herzkasten (Seitendeckel) links & rechts
  const boxShape = new THREE.Shape();
  boxShape.moveTo(-0.11, -0.09);
  boxShape.lineTo(0.1, -0.09);
  boxShape.quadraticCurveTo(0.13, 0, 0.09, 0.1);
  boxShape.lineTo(-0.09, 0.1);
  boxShape.quadraticCurveTo(-0.13, 0, -0.11, -0.09);
  const herzGeo = new THREE.ExtrudeGeometry(boxShape, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.016, bevelSegments: 3 });
  herzGeo.translate(0, 0, -0.1);
  addMesh(body, herzGeo, tankM, 0.1, 0.56, 0);

  // Gesteppte Sitzbank + verchromter Gepäckträger hinten
  const seatShape = new THREE.Shape();
  seatShape.moveTo(-0.28, -0.04);
  seatShape.lineTo(0.28, -0.04);
  seatShape.quadraticCurveTo(0.31, 0.03, 0.25, 0.075);
  seatShape.lineTo(-0.24, 0.065);
  seatShape.quadraticCurveTo(-0.3, 0.02, -0.28, -0.04);
  const seatGeo = new THREE.ExtrudeGeometry(seatShape, { depth: 0.19, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.018, bevelSegments: 3 });
  seatGeo.translate(0, 0, -0.095);
  addMesh(body, seatGeo, seatM, 0.35, 0.73, 0, 0, 0, 0.03);
  addTube(body, [[0.64, 0.72, -0.09], [0.82, 0.72, -0.08], [0.82, 0.72, 0.08], [0.64, 0.72, 0.09]], 0.008, chromeM);

  // Simson-Chrom-Auspuff rechts (geschwungener Krümmer + langes Auspuffrohr + Endtüte)
  addTube(body, [[-0.22, 0.45, -0.02], [-0.28, 0.32, -0.12], [-0.14, 0.22, -0.16], [0.06, 0.23, -0.165]], 0.016, chromeM);
  const auspuffProfile = [
    new THREE.Vector2(0.016, 0.0),
    new THREE.Vector2(0.038, 0.12),
    new THREE.Vector2(0.038, 0.54),
    new THREE.Vector2(0.015, 0.66),
    new THREE.Vector2(0.012, 0.7)
  ];
  const auspuffGeo = new THREE.LatheGeometry(auspuffProfile, 20);
  auspuffGeo.rotateZ(-Math.PI / 2);
  addMesh(body, auspuffGeo, chromeM, 0.05, 0.23, -0.165, 0, 0, 0.05);

  // Scheinwerfergehäuse (Tittenlampe / S51-Lampentopf)
  addMesh(body, new THREE.SphereGeometry(0.075, 18, 14), frameM, -0.45, 0.79, 0);
  addMesh(body, new THREE.TorusGeometry(0.073, 0.008, 8, 22).rotateY(Math.PI / 2), chromeM, -0.515, 0.79, 0);
  root.add(body);

  // Beleuchtung
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.069, 0.069, 0.018, 18).rotateZ(Math.PI / 2), mat(0xffffff, 0.15, 0.1));
  head.name = 'light_head';
  head.position.set(-0.522, 0.79, 0);
  root.add(head);

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.035, 16).rotateZ(Math.PI / 2), mat(0xb91c1c, 0.3, 0.1));
  tail.name = 'light_tail';
  tail.position.set(0.84, 0.62, 0);
  root.add(tail);

  const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.038, 14).rotateZ(Math.PI / 2), mat(0xff2222, 0.3, 0.1));
  brake.name = 'light_brake';
  brake.position.set(0.845, 0.66, 0);
  root.add(brake);

  const outer = new THREE.Group();
  outer.add(root);
  return { scene: outer };
}

// ============================================================================
// 2. SIMSON SCHWALBE KR51/2 (Vollverkleideter Blechroller in Saharabraun)
// ============================================================================
function buildSimsonSchwalbe() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    hasHood: false,
    isBike: true,
    wheelRadius: 0.27,
    wheelbase: 1.24,
    steerAxis: [0.92, 0.39, 0],
    engineBay: { min: [-0.26, 0.24, -0.16], max: [0.16, 0.54, 0.16] }
  };

  const paintM = mat(0xd97706, 0.24, 0.18); // Saharabraun
  const creamM = mat(0xfef3c7, 0.35, 0.1);
  const chromeM = mat(0xe8ecf2, 0.12, 0.95);
  const seatM = mat(0x1c1917, 0.82, 0.06);
  const rubberM = mat(0x16181c, 0.88, 0.04);

  root.add(makeDetailedSpokedWheel('wheel_fl', -0.62, 0.27, 0, 0.27, 0.04));
  root.add(makeDetailedSpokedWheel('wheel_rl', 0.62, 0.27, 0, 0.27, 0.042));

  const body = new THREE.Group();
  body.name = 'body';

  // Charakteristischer geschwungener Kotflügel vorne
  const fenderShape = new THREE.Shape();
  fenderShape.moveTo(-0.84, 0.3);
  fenderShape.quadraticCurveTo(-0.78, 0.56, -0.5, 0.57);
  fenderShape.lineTo(-0.46, 0.42);
  fenderShape.quadraticCurveTo(-0.62, 0.45, -0.74, 0.28);
  fenderShape.closePath();
  const fGeo = new THREE.ExtrudeGeometry(fenderShape, { depth: 0.17, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.015, bevelSegments: 3 });
  fGeo.translate(0, 0, -0.085);
  addMesh(body, fGeo, paintM);

  // Knieblech + Lampenmaske (geschwungenes Blechkleid!)
  const legShape = new THREE.Shape();
  legShape.moveTo(-0.46, 0.26);
  legShape.lineTo(-0.36, 0.26);
  legShape.quadraticCurveTo(-0.26, 0.54, -0.34, 0.86);
  legShape.lineTo(-0.56, 0.84);
  legShape.quadraticCurveTo(-0.52, 0.58, -0.46, 0.26);
  const legGeo = new THREE.ExtrudeGeometry(legShape, { depth: 0.44, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.018, bevelSegments: 3 });
  legGeo.translate(0, 0, -0.22);
  addMesh(body, legGeo, paintM);

  // Lampenmaske oben + Lenkerblech
  const maskShape = new THREE.Shape();
  maskShape.moveTo(-0.58, 0.72);
  maskShape.lineTo(-0.31, 0.74);
  maskShape.quadraticCurveTo(-0.28, 0.92, -0.39, 0.94);
  maskShape.lineTo(-0.58, 0.9);
  maskShape.closePath();
  const maskGeo = new THREE.ExtrudeGeometry(maskShape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.018, bevelSegments: 3 });
  maskGeo.translate(0, 0, -0.11);
  addMesh(body, maskGeo, paintM);

  // Motortunnel + geriffelte Trittbretter
  const tunShape = new THREE.Shape();
  tunShape.moveTo(-0.36, 0.26);
  tunShape.lineTo(0.14, 0.26);
  tunShape.lineTo(0.14, 0.52);
  tunShape.quadraticCurveTo(-0.1, 0.55, -0.36, 0.48);
  tunShape.closePath();
  const tunGeo = new THREE.ExtrudeGeometry(tunShape, { depth: 0.19, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.014, bevelSegments: 3 });
  tunGeo.translate(0, 0, -0.095);
  addMesh(body, tunGeo, paintM);
  addMesh(body, new THREE.BoxGeometry(0.46, 0.028, 0.48), rubberM, -0.12, 0.26, 0);

  // Ikonischer Schwalbe-Panzer (abgerundete Heckhaube!)
  const panzerShape = new THREE.Shape();
  panzerShape.moveTo(0.08, 0.34);
  panzerShape.lineTo(0.78, 0.36);
  panzerShape.quadraticCurveTo(0.92, 0.44, 0.86, 0.64);
  panzerShape.quadraticCurveTo(0.55, 0.72, 0.1, 0.67);
  panzerShape.closePath();
  const panzerGeo = new THREE.ExtrudeGeometry(panzerShape, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.032, bevelSize: 0.026, bevelSegments: 4 });
  panzerGeo.translate(0, 0, -0.17);
  addMesh(body, panzerGeo, paintM);

  // Sitzbank + Gepäckträger + Lenkergriffe (Elfenbein) + Ochsenaugen-Blinker + Rückspiegel + Chrom-Auspuff
  const seatGeo = new THREE.ExtrudeGeometry(
    new THREE.Shape().moveTo(-0.26, -0.04).lineTo(0.28, -0.04).quadraticCurveTo(0.32, 0.04, 0.25, 0.08).lineTo(-0.22, 0.07).closePath(),
    { depth: 0.22, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.018, bevelSegments: 3 }
  );
  seatGeo.translate(0, 0, -0.11);
  addMesh(body, seatGeo, seatM, 0.34, 0.73, 0);
  addTube(body, [[0.62, 0.71, -0.09], [0.85, 0.68, -0.08], [0.85, 0.68, 0.08], [0.62, 0.71, 0.09]], 0.008, chromeM);
  addMesh(body, new THREE.CylinderGeometry(0.014, 0.014, 0.64, 12).rotateX(Math.PI / 2), creamM, -0.35, 0.9, 0);
  // Ikonische Schwalbe-Ochsenaugen-Blinker an den Lenkerenden + Spiegel
  const blinkerM = mat(0xf59e0b, 0.25, 0.1);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.CylinderGeometry(0.02, 0.02, 0.04, 12).rotateX(Math.PI / 2), blinkerM, -0.35, 0.9, s * 0.34);
  }
  addTube(body, [[-0.36, 0.91, 0.22], [-0.37, 1.05, 0.28]], 0.004, chromeM);
  addMesh(body, new THREE.CylinderGeometry(0.044, 0.044, 0.012, 16).rotateZ(Math.PI / 2), chromeM, -0.37, 1.07, 0.29);
  addMesh(body, new THREE.TorusGeometry(0.072, 0.009, 8, 20).rotateY(Math.PI / 2), chromeM, -0.6, 0.82, 0);

  // Auspuff links (bei KR51/1) bzw. rechts (KR51/2)
  addMesh(body, new THREE.CylinderGeometry(0.034, 0.022, 0.72, 18).rotateZ(Math.PI / 2), chromeM, 0.3, 0.21, -0.17);
  root.add(body);

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.022, 18).rotateZ(Math.PI / 2), mat(0xffffff, 0.15, 0.1));
  head.name = 'light_head';
  head.position.set(-0.605, 0.82, 0);
  root.add(head);

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.03, 16).rotateZ(Math.PI / 2), mat(0xb91c1c, 0.3, 0.1));
  tail.name = 'light_tail';
  tail.position.set(0.9, 0.54, 0);
  root.add(tail);

  const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.034, 14).rotateZ(Math.PI / 2), mat(0xff2222, 0.3, 0.1));
  brake.name = 'light_brake';
  brake.position.set(0.905, 0.58, 0);
  root.add(brake);

  const outer = new THREE.Group();
  outer.add(root);
  return { scene: outer };
}

// ============================================================================
// 3. TRABANT 601 S (Sachsenring Limousine in Papyrusweiß + Himmelblau-Dach)
// ============================================================================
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

  const papyrusM = mat(0xe8e2cf, 0.32, 0.08);
  const skyBlueM = mat(0x7dd3fc, 0.26, 0.1);
  const chromeM = mat(0xe6eaf0, 0.12, 0.94);
  const darkM = mat(0x1a1e24, 0.72, 0.15);
  const interiorM = mat(0x3f2e21, 0.85, 0.05);
  const glassM = mat(0x93c5fd, 0.08, 0.18, { transparent: true, opacity: 0.38 });

  root.add(makeDetailedCarWheel('wheel_fl', -1.01, 0.28, 0.67, 0.28, 0.155, { rimColor: 0xd8dce2, hubcap: true }));
  root.add(makeDetailedCarWheel('wheel_fr', -1.01, 0.28, -0.67, 0.28, 0.155, { rimColor: 0xd8dce2, hubcap: true }));
  root.add(makeDetailedCarWheel('wheel_rl', 1.01, 0.28, 0.67, 0.28, 0.155, { rimColor: 0xd8dce2, hubcap: true }));
  root.add(makeDetailedCarWheel('wheel_rr', 1.01, 0.28, -0.67, 0.28, 0.155, { rimColor: 0xd8dce2, hubcap: true }));

  const body = new THREE.Group();
  body.name = 'body';

  // Charakteristische Trabant-601-Seitenkontur mit Radläufen & Heckflossen (Extrude + Bevel!)
  const sideShape = new THREE.Shape();
  sideShape.moveTo(-1.72, 0.28);
  sideShape.lineTo(-1.38, 0.28);
  sideShape.absarc(-1.01, 0.28, 0.34, Math.PI, 0, true); // Radhaus vorne
  sideShape.lineTo(0.67, 0.28);
  sideShape.absarc(1.01, 0.28, 0.34, Math.PI, 0, true); // Radhaus hinten
  sideShape.lineTo(1.74, 0.3);
  sideShape.lineTo(1.76, 0.76); // Heckflossen-Oberkante
  sideShape.lineTo(1.16, 0.78); // Kofferraumkante
  sideShape.lineTo(0.92, 0.82);
  sideShape.lineTo(-0.72, 0.8); // Gürtellinie
  sideShape.lineTo(-1.7, 0.74); // Kotflügel vorne
  sideShape.quadraticCurveTo(-1.75, 0.56, -1.72, 0.28);

  const lowerGeo = new THREE.ExtrudeGeometry(sideShape, { depth: 1.38, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.032, bevelSegments: 4 });
  lowerGeo.translate(0, 0, -0.69);
  addMesh(body, lowerGeo, papyrusM);

  // Himmelblaues abgerundetes Dach (gewölbte Dachschale)
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.46, 1.24);
  roofShape.quadraticCurveTo(0.24, 1.34, 0.9, 1.24);
  roofShape.lineTo(0.84, 1.19);
  roofShape.lineTo(-0.42, 1.19);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 1.18, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 3 });
  roofGeo.translate(0, 0, -0.59);
  addMesh(body, roofGeo, skyBlueM);

  // Scheibenkörper (schräg angestellte Front- & Heckscheibe)
  const cabShape = new THREE.Shape();
  cabShape.moveTo(-0.68, 0.8);
  cabShape.lineTo(-0.44, 1.22);
  cabShape.lineTo(0.86, 1.22);
  cabShape.lineTo(1.12, 0.8);
  cabShape.closePath();
  const glassGeo = new THREE.ExtrudeGeometry(cabShape, { depth: 1.16, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2 });
  glassGeo.translate(0, 0, -0.58);
  addMesh(body, glassGeo, glassM);

  // Innenraum (Sitze, Armaturenbrett, Lenkrad durch Glas sichtbar!)
  addMesh(body, new THREE.BoxGeometry(0.32, 0.36, 0.44), interiorM, 0.05, 0.78, 0.3, 0, 0, -0.18);
  addMesh(body, new THREE.BoxGeometry(0.32, 0.36, 0.44), interiorM, 0.05, 0.78, -0.3, 0, 0, -0.18);
  addMesh(body, new THREE.BoxGeometry(0.24, 0.22, 1.14), darkM, -0.5, 0.84, 0);
  addMesh(body, new THREE.TorusGeometry(0.14, 0.014, 8, 20).rotateY(Math.PI / 2), darkM, -0.32, 0.92, 0.3, 0, 0, -0.35);

  // A-, B- und C-Säulen + Chrom-Zierleisten an der Seite
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.055, 0.48, 0.055), papyrusM, -0.55, 1.01, s * 0.6, 0, 0, -0.52);
    addMesh(body, new THREE.BoxGeometry(0.05, 0.44, 0.05), papyrusM, 0.24, 1.01, s * 0.6);
    addMesh(body, new THREE.BoxGeometry(0.11, 0.48, 0.055), papyrusM, 0.98, 1.01, s * 0.6, 0, 0, 0.48);
    // Seitliche Chromzierleiste + Türgriff
    addMesh(body, new THREE.BoxGeometry(3.25, 0.02, 0.025), chromeM, 0.02, 0.64, s * 0.735);
    addMesh(body, new THREE.BoxGeometry(0.11, 0.022, 0.03), chromeM, 0.14, 0.72, s * 0.74);
    // Runde Chrom-Scheinwerferringe vorne ("Lampenringe")
    addMesh(body, new THREE.TorusGeometry(0.105, 0.014, 10, 24).rotateY(Math.PI / 2), chromeM, -1.74, 0.62, s * 0.53);
    // Heckflossen-Aufsätze
    addMesh(body, new THREE.BoxGeometry(0.75, 0.09, 0.09), papyrusM, 1.38, 0.81, s * 0.66);
  }

  // Kühlergrill mit horizontalen Rippen + Sachsenring-Emblem + Außenspiegel + Chromstoßstangen mit Hörnern
  addMesh(body, new THREE.BoxGeometry(0.06, 0.22, 0.82), darkM, -1.73, 0.56, 0);
  for (let i = -2; i <= 2; i++) {
    addMesh(body, new THREE.BoxGeometry(0.075, 0.012, 0.78), chromeM, -1.74, 0.56 + i * 0.042, 0);
  }
  addMesh(body, new THREE.TorusGeometry(0.055, 0.01, 8, 18).rotateY(Math.PI / 2), chromeM, -1.76, 0.56, 0);
  addMesh(body, new THREE.BoxGeometry(0.05, 0.08, 0.12), chromeM, -0.52, 0.9, 0.74);
  addMesh(body, new THREE.BoxGeometry(0.11, 0.095, 1.54), chromeM, -1.78, 0.32, 0);
  addMesh(body, new THREE.BoxGeometry(0.11, 0.095, 1.54), chromeM, 1.81, 0.32, 0);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.14, 0.14, 0.06), darkM, -1.8, 0.34, s * 0.44);
    addMesh(body, new THREE.BoxGeometry(0.14, 0.14, 0.06), darkM, 1.83, 0.34, s * 0.44);
  }
  root.add(body);

  // Zu öffnende Motorhaube (Scharnier bei x = -0.68)
  const hood = new THREE.Group();
  hood.name = 'hood';
  hood.position.set(-0.68, 0.81, 0);
  const hGeo = new THREE.BoxGeometry(1.02, 0.055, 1.24);
  addMesh(hood, hGeo, papyrusM, -0.51, 0.01, 0, 0, 0, 0.05);
  addMesh(hood, new THREE.BoxGeometry(0.95, 0.02, 0.03), chromeM, -0.52, 0.04, 0, 0, 0, 0.05);
  root.add(hood);

  // Beleuchtung
  const head = new THREE.Group();
  head.name = 'light_head';
  addMesh(head, new THREE.CylinderGeometry(0.098, 0.098, 0.03, 20).rotateZ(Math.PI / 2), mat(0xffffff, 0.12, 0.1), -1.745, 0.62, 0.53);
  addMesh(head, new THREE.CylinderGeometry(0.098, 0.098, 0.03, 20).rotateZ(Math.PI / 2), mat(0xffffff, 0.12, 0.1), -1.745, 0.62, -0.53);
  root.add(head);

  const tail = new THREE.Group();
  tail.name = 'light_tail';
  addMesh(tail, new THREE.BoxGeometry(0.04, 0.19, 0.085), mat(0xb91c1c, 0.3, 0.1), 1.79, 0.64, 0.66);
  addMesh(tail, new THREE.BoxGeometry(0.04, 0.19, 0.085), mat(0xb91c1c, 0.3, 0.1), 1.79, 0.64, -0.66);
  root.add(tail);

  const brake = new THREE.Group();
  brake.name = 'light_brake';
  addMesh(brake, new THREE.BoxGeometry(0.045, 0.085, 0.075), mat(0xff2222, 0.3, 0.1), 1.795, 0.69, 0.66);
  addMesh(brake, new THREE.BoxGeometry(0.045, 0.085, 0.075), mat(0xff2222, 0.3, 0.1), 1.795, 0.69, -0.66);
  root.add(brake);

  const outer = new THREE.Group();
  outer.add(root);
  return { scene: outer };
}

// ============================================================================
// 4. BIERKASTEN-MOPED (Fun-Kart mit Rohrrahmen, Bierkasten, Flaschen & Reso)
// ============================================================================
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

  const frameM = mat(0x1c2129, 0.45, 0.65);
  const crateM = mat(0x15803d, 0.52, 0.06); // Grüner Bierkasten
  const bottleM = mat(0x78350f, 0.18, 0.1);
  const capM = mat(0xfacc15, 0.25, 0.7);
  const seatM = mat(0x1c1917, 0.82, 0.05);
  const chromeM = mat(0xe6eaf0, 0.14, 0.94);

  root.add(makeDetailedCarWheel('wheel_fl', -0.525, 0.16, 0.38, 0.16, 0.13, { rimColor: 0xf59e0b, hubcap: false, lugs: 3 }));
  root.add(makeDetailedCarWheel('wheel_fr', -0.525, 0.16, -0.38, 0.16, 0.13, { rimColor: 0xf59e0b, hubcap: false, lugs: 3 }));
  root.add(makeDetailedCarWheel('wheel_rl', 0.525, 0.17, 0.42, 0.17, 0.16, { rimColor: 0xf59e0b, hubcap: false, lugs: 3 }));
  root.add(makeDetailedCarWheel('wheel_rr', 0.525, 0.17, -0.42, 0.17, 0.16, { rimColor: 0xf59e0b, hubcap: false, lugs: 3 }));

  const body = new THREE.Group();
  body.name = 'body';
  // Geschweißter Rohrrahmen + Achsrohre
  for (const s of [-1, 1]) {
    addTube(body, [[-0.58, 0.16, s * 0.22], [0.58, 0.17, s * 0.24]], 0.018, frameM);
  }
  addTube(body, [[-0.56, 0.16, -0.34], [-0.56, 0.16, 0.34]], 0.016, frameM);
  addTube(body, [[0.525, 0.17, -0.38], [0.525, 0.17, 0.38]], 0.02, chromeM);

  // Detaillierter Bierkasten mit Griffmulden, Seitenrippen + 8 sichtbaren Bierflaschen & Pedalen!
  const crateDarkM = mat(0x14532d, 0.6, 0.06);
  addMesh(body, new THREE.BoxGeometry(0.56, 0.32, 0.42), crateM, 0.06, 0.36, 0);
  addMesh(body, new THREE.BoxGeometry(0.58, 0.035, 0.44), crateM, 0.06, 0.51, 0);
  addMesh(body, new THREE.BoxGeometry(0.58, 0.035, 0.44), crateM, 0.06, 0.21, 0);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.14, 0.055, 0.02), crateDarkM, 0.06, 0.44, s * 0.212);
    for (let r = -2; r <= 2; r++) {
      addMesh(body, new THREE.BoxGeometry(0.016, 0.28, 0.025), crateDarkM, 0.06 + r * 0.11, 0.36, s * 0.21);
    }
    // Fußrasten / Pedale vorne
    addMesh(body, new THREE.BoxGeometry(0.05, 0.09, 0.035), chromeM, -0.46, 0.23, s * 0.24, 0, 0, -0.35);
  }
  addMesh(body, new THREE.BoxGeometry(0.32, 0.06, 0.38), seatM, 0.18, 0.55, 0);
  for (let ix = 0; ix < 2; ix++) {
    for (let iz = 0; iz < 4; iz++) {
      const bx = -0.15 + ix * 0.085;
      const bz = -0.13 + iz * 0.086;
      addMesh(body, new THREE.CylinderGeometry(0.015, 0.03, 0.1, 10), bottleM, bx, 0.54, bz);
      addMesh(body, new THREE.CylinderGeometry(0.016, 0.016, 0.012, 10), capM, bx, 0.595, bz);
    }
  }

  // Lenksäule + BMX-Lenker + Reso-Auspuff
  addTube(body, [[-0.44, 0.18, 0], [-0.31, 0.72, 0]], 0.016, chromeM);
  addTube(body, [[-0.31, 0.72, -0.28], [-0.31, 0.72, 0.28]], 0.012, chromeM);
  addTube(body, [[0.0, 0.26, -0.22], [0.22, 0.25, -0.29], [0.56, 0.28, -0.29]], 0.024, chromeM);
  root.add(body);

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 16).rotateZ(Math.PI / 2), mat(0xffffff, 0.15, 0.1));
  head.name = 'light_head';
  head.position.set(-0.46, 0.56, 0);
  root.add(head);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.055, 0.16), mat(0xb91c1c, 0.3, 0.1));
  tail.name = 'light_tail';
  tail.position.set(0.6, 0.24, 0);
  root.add(tail);

  const outer = new THREE.Group();
  outer.add(root);
  return { scene: outer };
}

// ============================================================================
// 5. MONSTERTRUCK (Lifted Pickup mit 4-Link-Fahrwerk, Knobby-Reifen & Stacks)
// ============================================================================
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
    engineBay: { min: [-2.05, 0.92, -0.52], max: [-1.1, 1.52, 0.52] }
  };

  const paintM = mat(0xdc2626, 0.24, 0.35);
  const accentM = mat(0xfacc15, 0.28, 0.3);
  const frameM = mat(0x141820, 0.6, 0.55);
  const chromeM = mat(0xe6eaf0, 0.12, 0.95);
  const glassM = mat(0x93c5fd, 0.08, 0.2, { transparent: true, opacity: 0.42 });

  // Gigantische Stollenreifen (knobby: true!)
  root.add(makeDetailedCarWheel('wheel_fl', -1.425, 0.62, 1.06, 0.62, 0.46, { rimColor: 0xd4d8de, hubcap: false, knobby: true, lugs: 8 }));
  root.add(makeDetailedCarWheel('wheel_fr', -1.425, 0.62, -1.06, 0.62, 0.46, { rimColor: 0xd4d8de, hubcap: false, knobby: true, lugs: 8 }));
  root.add(makeDetailedCarWheel('wheel_rl', 1.425, 0.62, 1.06, 0.62, 0.46, { rimColor: 0xd4d8de, hubcap: false, knobby: true, lugs: 8 }));
  root.add(makeDetailedCarWheel('wheel_rr', 1.425, 0.62, -1.06, 0.62, 0.46, { rimColor: 0xd4d8de, hubcap: false, knobby: true, lugs: 8 }));

  const body = new THREE.Group();
  body.name = 'body';

  // Starrachsen mit Differentialgehäusen & gelben 4-Link-Fahrwerksstreben + Federbeinen!
  for (const ax of [-1.425, 1.425]) {
    addMesh(body, new THREE.CylinderGeometry(0.075, 0.075, 1.85, 14).rotateX(Math.PI / 2), frameM, ax, 0.62, 0);
    addMesh(body, new THREE.SphereGeometry(0.17, 14, 12), frameM, ax, 0.62, 0);
    for (const s of [-1, 1]) {
      addTube(body, [[ax, 0.66, s * 0.58], [ax * 0.3, 1.0, s * 0.48]], 0.028, accentM);
      addTube(body, [[ax, 0.68, s * 0.62], [ax * 0.92, 1.18, s * 0.56]], 0.024, chromeM);
      addSpring(body, [ax, 0.72, s * 0.62], [ax * 0.93, 1.12, s * 0.57], 0.055, 0.011, 7, accentM);
    }
  }
  // Leiterrahmen
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(3.9, 0.16, 0.12), frameM, 0, 1.04, s * 0.48);
  }

  // Geformte Pickup-Karosserie mit Radläufen
  const truckShape = new THREE.Shape();
  truckShape.moveTo(-2.15, 1.14);
  truckShape.lineTo(2.22, 1.14);
  truckShape.lineTo(2.22, 1.66);
  truckShape.lineTo(0.62, 1.66);
  truckShape.lineTo(0.55, 2.26);
  truckShape.lineTo(-0.72, 2.26);
  truckShape.lineTo(-1.05, 1.68);
  truckShape.lineTo(-2.15, 1.64);
  truckShape.closePath();
  const truckGeo = new THREE.ExtrudeGeometry(truckShape, { depth: 1.76, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.045, bevelSegments: 3 });
  truckGeo.translate(0, 0, -0.88);
  addMesh(body, truckGeo, paintM);

  // Scheiben (Front-, Heck- & Seitenscheiben + Rückspiegel + Radlaufverbreiterungen) + Kühlergrill + Stacks!
  const cabGlassM = mat(0x1e293b, 0.08, 0.35, { transparent: true, opacity: 0.78 });
  addMesh(body, new THREE.BoxGeometry(1.18, 0.44, 1.91), cabGlassM, -0.08, 1.97, 0);
  addMesh(body, new THREE.BoxGeometry(1.48, 0.42, 1.56), cabGlassM, -0.14, 1.96, 0, 0, 0, -0.04);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.08, 0.16, 0.14), chromeM, -0.78, 1.84, s * 1.02);
    // Schwarze Offroad-Kotflügelverbreiterungen (Fender Flares)
    addMesh(body, new THREE.BoxGeometry(0.95, 0.14, 0.16), frameM, -1.425, 1.24, s * 0.96);
    addMesh(body, new THREE.BoxGeometry(0.95, 0.14, 0.16), frameM, 1.425, 1.24, s * 0.96);
  }
  // Ladefläche (dunkle Innenwanne)
  addMesh(body, new THREE.BoxGeometry(1.42, 0.08, 1.62), frameM, 1.42, 1.67, 0);
  addMesh(body, new THREE.BoxGeometry(0.08, 0.34, 1.56), frameM, -2.18, 1.4, 0);
  for (let i = -2; i <= 2; i++) addMesh(body, new THREE.BoxGeometry(0.1, 0.025, 1.5), chromeM, -2.19, 1.4 + i * 0.06, 0);
  // Rammschutz vorne
  addTube(body, [[-2.28, 1.18, -0.88], [-2.28, 1.18, 0.88]], 0.045, chromeM);
  addTube(body, [[-2.28, 1.18, -0.45], [-2.28, 1.56, -0.42], [-2.28, 1.56, 0.42], [-2.28, 1.18, 0.45]], 0.036, chromeM);
  // Überrollbügel + 4 Dachscheinwerfer + 2 hohe Auspuff-Stacks!
  addTube(body, [[0.72, 1.66, -0.76], [0.72, 2.34, -0.68], [0.72, 2.34, 0.68], [0.72, 1.66, 0.76]], 0.046, chromeM);
  for (const lz of [-0.46, -0.16, 0.16, 0.46]) {
    addMesh(body, new THREE.CylinderGeometry(0.085, 0.07, 0.09, 14).rotateZ(Math.PI / 2), chromeM, 0.66, 2.43, lz);
  }
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.CylinderGeometry(0.055, 0.055, 1.15, 14), chromeM, 0.66, 2.02, s * 0.94);
  }
  root.add(body);

  // Zu öffnende Haube
  const hood = new THREE.Group();
  hood.name = 'hood';
  hood.position.set(-1.02, 1.7, 0);
  addMesh(hood, new THREE.BoxGeometry(1.12, 0.075, 1.68), paintM, -0.56, 0.01, 0);
  addMesh(hood, new THREE.BoxGeometry(0.55, 0.11, 0.56), frameM, -0.45, 0.08, 0); // Powerdome / Blower Scoop
  root.add(hood);

  const head = new THREE.Group();
  head.name = 'light_head';
  addMesh(head, new THREE.BoxGeometry(0.05, 0.18, 0.26), mat(0xffffff, 0.15, 0.1), -2.2, 1.44, 0.64);
  addMesh(head, new THREE.BoxGeometry(0.05, 0.18, 0.26), mat(0xffffff, 0.15, 0.1), -2.2, 1.44, -0.64);
  root.add(head);

  const tail = new THREE.Group();
  tail.name = 'light_tail';
  addMesh(tail, new THREE.BoxGeometry(0.05, 0.26, 0.14), mat(0xb91c1c, 0.3, 0.1), 2.27, 1.44, 0.78);
  addMesh(tail, new THREE.BoxGeometry(0.05, 0.26, 0.14), mat(0xb91c1c, 0.3, 0.1), 2.27, 1.44, -0.78);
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
