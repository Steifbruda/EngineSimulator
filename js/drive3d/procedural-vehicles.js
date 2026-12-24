// Fotonahe, maßstabsgetreue prozedurale 3D-Fahrzeugmodelle (vehicle-v1-Format) nach realen Vorbildern:
//   - Simson S51 B2-4 (Billardgrün, Bananentank, gerundeter Herzkasten, Telegabel, Querträger-Blinker, Chrom-Auspuff)
//   - Simson Schwalbe KR51/2 (Saharabraun, langes Schutzblech, eckig-konische Lampenmaske, Ochsenaugen, Knieblech, Sicken-Panzer)
//   - Trabant 601 Limousine (Papyrusweiß + Gletscherblau, echte runde Radläufe, dünne Säulen, Regenrinne, Heckflossen, 13"-Felgen)
//   - Bierkasten-Moped (20er-Bierkiste mit Griffmulden & 16 Flaschen, 40×40-Kartrahmen, 2T-Motor, Reso-Auspuff, breite Kartreifen)
//   - Monstertruck (1979 Ford F-250 „Bigfoot“-Stil: Royalblau, Chrom-Grill, 8-71 Blower, 4-Link, 8 Coilover, 66"-Terra-Tires)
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
  makeNormalShell,
  makeCurvedDecal,
  makeCurvedFender,
  makeTextCanvasMat,
  makeGraphicsCanvasMat,
  makeExtrudedPanel,
  makeWheelWellArch,
  makeCarWheel,
  makeSpokedWheel
} from './vehicle-geo.js?v=20261224aq';

// ============================================================================
// Hilfs-Texturen (Scheinwerfer-Streuscheibe, Analog-Tacho, Kennzeichen)
// ============================================================================
function makeHeadlightLensMat() {
  return makeGraphicsCanvasMat(256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2;
    const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 124);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.52, '#f1f5f9');
    g.addColorStop(0.84, '#cbd5e1');
    g.addColorStop(1, '#64748b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(100,116,139,0.28)';
    ctx.lineWidth = 3;
    for (let x = 22; x < w - 16; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, 12);
      ctx.lineTo(x, h - 12);
      ctx.stroke();
    }
    for (let r = 34; r <= 108; r += 26) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fill();
  }, { roughness: 0.08, metalness: 0.15, clearcoat: 1.0 });
}

function makeAnalogSpeedoMat(maxKmh = 80) {
  return makeGraphicsCanvasMat(256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(cx, cy, 114, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 112, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * 0.78 + (i / 8) * Math.PI * 1.44;
      ctx.strokeStyle = i >= 7 ? '#dc2626' : '#0f172a';
      ctx.lineWidth = i % 2 === 0 ? 5 : 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 84, cy + Math.sin(a) * 84);
      ctx.lineTo(cx + Math.cos(a) * 102, cy + Math.sin(a) * 102);
      ctx.stroke();
    }
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(maxKmh), cx, cy - 34);
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('km/h', cx, cy + 56);
    // Nadel
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - 52, cy + 48);
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
  }, { roughness: 0.2, metalness: 0.1 });
}

// ============================================================================
// 1. SIMSON S51 B2-4 (1980 Original, Billardgrün, 1,92 m, Radstand 1,21 m)
// ============================================================================
function buildSimsonS51() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    id: 'simson-s51',
    hasHood: false,
    hasOpenEngine: true,
    hideMountedExhaust: true,
    isBike: true,
    wheelRadius: 0.285,
    wheelbase: 1.21,
    steerAxis: [0.91, 0.41, 0],
    exhaustTips: [[0.84, 0.24, -0.175]],
    cameras: {
      cockpitEye: [0.16, 1.24, 0],
      cockpitLook: [-11.8, 0.96, 0],
      hoodEye: [-0.22, 1.12, 0],
      hoodLook: [-12.2, 0.82, 0],
      chaseDist: 3.55,
      chaseHeight: 1.34
    },
    engineRotY: Math.PI / 2,
    engineBay: { min: [-0.29, 0.26, -0.18], max: [0.18, 0.60, 0.18] }
  };

  const frameM = stdMat(0x13161c, 0.34, 0.65);
  const tankM = paintMat(0x0c5930, 0.16, 0.26, 1.0, 0.05); // Original Billardgrün Klarlack
  const fenderM = paintMat(0xc4ccd4, 0.22, 0.72, 0.85, 0.12); // Silbermetallic Schutzbleche
  const chromeM = stdMat(0xe8eef6, 0.08, 0.97);
  const aluM = stdMat(0xb6bec8, 0.3, 0.86);
  const darkAluM = stdMat(0x525a66, 0.45, 0.72);
  const seatM = stdMat(0x171615, 0.76, 0.06);
  const rubberM = stdMat(0x121418, 0.9, 0.03);
  const amberM = paintMat(0xf59e0b, 0.12, 0.1, 1.0, 0.08);
  const lensM = makeHeadlightLensMat();
  const speedoM = makeAnalogSpeedoMat(80);
  const plateM = makeTextCanvasMat('DDR 51', { bg: '#f8fafc', fg: '#111827', border: '#111827', w: 192, h: 96, font: 'bold 38px sans-serif' });

  const simsonTankDecalM = makeGraphicsCanvasMat(256, 72, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'italic bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SIMSON', w / 2, h / 2 + 2);
  }, { transparent: true, roughness: 0.2, metalness: 0.15, clearcoat: 0.9 });

  const herzkastenDecalM = makeGraphicsCanvasMat(192, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w / 2, 48, 36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('S 51', w / 2, 50);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('electronic', w / 2, 104);
  }, { transparent: true, roughness: 0.2, metalness: 0.15, clearcoat: 0.9 });

  root.add(makeSpokedWheel('wheel_fl', -0.605, 0.285, 0, 0.285, 0.036));
  root.add(makeSpokedWheel('wheel_rl', 0.605, 0.285, 0, 0.285, 0.039));

  const body = new THREE.Group();
  body.name = 'body';

  // --- Originaler S51-Zentralrohrrahmen + Obergurt + Schwinge ---
  addTube(body, [[-0.415, 0.835, 0], [-0.455, 0.665, 0]], 0.023, frameM);
  addTube(body, [[-0.42, 0.77, 0], [-0.08, 0.715, 0], [0.06, 0.44, 0], [0.02, 0.285, 0]], 0.019, frameM);
  addTube(body, [[0.03, 0.69, 0], [0.36, 0.69, 0], [0.69, 0.67, 0]], 0.015, frameM);
  for (const s of [-1, 1]) {
    // Motor-Unterzug + Rahmenstreben
    addTube(body, [[-0.38, 0.67, s * 0.028], [-0.14, 0.285, s * 0.052], [0.04, 0.285, s * 0.052]], 0.011, frameM);
    // Hinterradschwinge & Obergurtstützstreben
    addTube(body, [[0.055, 0.305, s * 0.074], [0.605, 0.285, s * 0.084]], 0.013, frameM);
    addTube(body, [[0.05, 0.315, s * 0.08], [0.39, 0.68, s * 0.082]], 0.01, frameM);
    // Verchromte Hinterrad-Federbeine mit echten Spiral-Chromfedern
    addTube(body, [[0.56, 0.305, s * 0.098], [0.405, 0.67, s * 0.094]], 0.009, chromeM);
    addMesh(body, new THREE.CylinderGeometry(0.019, 0.019, 0.075, 14), frameM, 0.43, 0.62, s * 0.095, 0, 0, -0.38);
    addSpring(body, [0.54, 0.34, s * 0.098], [0.44, 0.59, s * 0.095], 0.022, 0.0046, 9, chromeM);
    // Telegabel (silberne Tauchrohre, schwarze 7-Rippen-Faltenbälge, verchromte Standrohre)
    addTube(body, [[-0.605, 0.285, s * 0.074], [-0.51, 0.525, s * 0.074]], 0.021, aluM);
    addTube(body, [[-0.51, 0.525, s * 0.074], [-0.39, 0.85, s * 0.074]], 0.015, chromeM);
    for (let b = 0; b < 7; b++) {
      const t = b / 6;
      addMesh(body, new THREE.TorusGeometry(0.0215, 0.0058, 6, 14).rotateX(Math.PI / 2), rubberM, -0.522 + t * 0.056, 0.492 + t * 0.14, s * 0.074, 0, 0, -0.365);
    }
    // Schutzblech-V-Streben vorn
    addTube(body, [[-0.565, 0.38, s * 0.074], [-0.79, 0.455, s * 0.055]], 0.0045, chromeM);
    addTube(body, [[-0.565, 0.38, s * 0.074], [-0.465, 0.56, s * 0.055]], 0.0045, chromeM);
    // Fahrer- & Soziusfußrasten
    addMesh(body, new THREE.CylinderGeometry(0.014, 0.014, 0.115, 12).rotateX(Math.PI / 2), rubberM, -0.05, 0.275, s * 0.15);
    addMesh(body, new THREE.CylinderGeometry(0.012, 0.012, 0.088, 10).rotateX(Math.PI / 2), rubberM, 0.31, 0.38, s * 0.14);
  }
  // Hauptständer
  for (const s of [-1, 1]) addTube(body, [[0.03, 0.27, s * 0.05], [0.16, 0.15, s * 0.08]], 0.009, aluM);

  // Kettenkasten & Gummikettenschläuche rechts (-Z)
  addMesh(body, new THREE.CylinderGeometry(0.09, 0.09, 0.034, 22).rotateX(Math.PI / 2), rubberM, 0.605, 0.285, -0.074);
  addTube(body, [[0.14, 0.34, -0.068], [0.58, 0.355, -0.074]], 0.012, rubberM);
  addTube(body, [[0.14, 0.27, -0.068], [0.58, 0.215, -0.074]], 0.012, rubberM);

  // Fallback-M541-Motor (wird automatisch ausgeblendet, sobald der animierte 3D-Simson-Motor eingehängt wird!)
  const fbEng = new THREE.Group();
  fbEng.name = 'fallback_engine';
  addMesh(fbEng, new THREE.BoxGeometry(0.24, 0.15, 0.15), aluM, -0.06, 0.35, 0);
  addMesh(fbEng, new THREE.CylinderGeometry(0.078, 0.078, 0.17, 18).rotateX(Math.PI / 2), aluM, -0.1, 0.345, 0);
  addMesh(fbEng, new THREE.CylinderGeometry(0.058, 0.058, 0.175, 16).rotateX(Math.PI / 2), aluM, 0.02, 0.35, 0);
  // Verrippter Zylinder & Zylinderkopf
  addMesh(fbEng, new THREE.BoxGeometry(0.085, 0.12, 0.09), darkAluM, -0.14, 0.47, 0, 0, 0, 0.22);
  for (let f = 0; f < 7; f++) {
    addMesh(fbEng, new THREE.BoxGeometry(0.115, 0.006, 0.125), darkAluM, -0.125 - f * 0.004, 0.425 + f * 0.016, 0, 0, 0, 0.22);
  }
  addMesh(fbEng, new THREE.BoxGeometry(0.12, 0.032, 0.125), aluM, -0.16, 0.545, 0, 0, 0, 0.22);
  // Vergaser dahinter + Kickstarter/Schalthebel links (+Z)
  addMesh(fbEng, new THREE.CylinderGeometry(0.022, 0.022, 0.065, 12), aluM, -0.03, 0.47, 0);
  addTube(fbEng, [[-0.02, 0.34, 0.095], [0.06, 0.41, 0.125], [0.06, 0.41, 0.175]], 0.007, chromeM);
  addTube(fbEng, [[-0.08, 0.33, 0.095], [-0.17, 0.30, 0.135]], 0.006, chromeM);
  body.add(fbEng);

  // Obere & untere Gabelbrücke + 1 zentraler Tacho (Original B2-4, zum Fahrer geneigt)
  addMesh(body, new THREE.BoxGeometry(0.065, 0.02, 0.185), aluM, -0.4, 0.84, 0, 0, 0, -0.365);
  addMesh(body, new THREE.BoxGeometry(0.065, 0.022, 0.185), aluM, -0.46, 0.68, 0, 0, 0, -0.365);
  addMesh(body, new THREE.CylinderGeometry(0.034, 0.031, 0.038, 20), frameM, -0.42, 0.892, 0, 0, 0, -0.42);
  addMesh(body, new THREE.TorusGeometry(0.034, 0.0035, 8, 20).rotateX(Math.PI / 2), chromeM, -0.42 + Math.sin(0.42) * 0.018, 0.892 + Math.cos(0.42) * 0.018, 0, 0, 0, -0.42);
  addMesh(body, new THREE.CylinderGeometry(0.031, 0.031, 0.004, 20), speedoM, -0.42 + Math.sin(0.42) * 0.019, 0.892 + Math.cos(0.42) * 0.019, 0, 0, 0, -0.42);

  // --- Originaler Bananentank (flache Unterkante, keilförmig zur Sitzbank, Chrom-Tankdeckel) ---
  const tankGeo = makeSymmetricLoft([
    { x: -0.365, profile: [[0.73, 0], [0.735, 0.055], [0.79, 0.072], [0.838, 0.042], [0.848, 0]] },
    { x: -0.27, profile: [[0.71, 0], [0.718, 0.098], [0.795, 0.118], [0.865, 0.075], [0.882, 0]] },
    { x: -0.14, profile: [[0.692, 0], [0.70, 0.096], [0.785, 0.112], [0.848, 0.072], [0.862, 0]] },
    { x: -0.02, profile: [[0.682, 0], [0.69, 0.082], [0.76, 0.092], [0.812, 0.058], [0.824, 0]] },
    { x: 0.07, profile: [[0.682, 0], [0.69, 0.056], [0.732, 0.062], [0.768, 0.036], [0.778, 0]] }
  ], { longSteps: 28 });
  body.add(new THREE.Mesh(tankGeo, tankM));
  // Verchromter Tankdeckel + Benzinhahn
  addMesh(body, new THREE.CylinderGeometry(0.031, 0.033, 0.018, 22), chromeM, -0.255, 0.886, 0, 0, 0, 0.06);
  addMesh(body, new THREE.CylinderGeometry(0.012, 0.012, 0.035, 10), aluM, -0.04, 0.675, 0.04);
  for (const s of [-1, 1]) {
    const decalGeo = makeCurvedDecal(-0.30, -0.04, 0.745, 0.812, (x, y) => {
      const tx = (x + 0.365) / 0.435;
      const wMax = 0.065 + Math.sin(Math.min(1, tx * 1.15) * Math.PI) * 0.054;
      const ny = Math.max(-1, Math.min(1, (y - 0.785) / 0.06));
      return wMax * Math.sqrt(Math.max(0.25, 1 - ny * ny * 0.42)) + 0.004;
    }, s);
    body.add(new THREE.Mesh(decalGeo, simsonTankDecalM));
  }

  // --- Originaler gerundeter Herzkasten (geformter Trapez-Seitendeckel im Rahmendreieck!) ---
  const hkGeo = makeExtrudedPanel((sh) => {
    sh.moveTo(0.03, 0.465);
    sh.lineTo(0.24, 0.465);
    sh.quadraticCurveTo(0.295, 0.47, 0.295, 0.54);
    sh.lineTo(0.275, 0.655);
    sh.quadraticCurveTo(0.265, 0.685, 0.22, 0.685);
    sh.lineTo(0.06, 0.675);
    sh.quadraticCurveTo(0.005, 0.665, 0.005, 0.60);
    sh.lineTo(0.01, 0.50);
    sh.quadraticCurveTo(0.01, 0.465, 0.03, 0.465);
  }, 0.165, { bevelSize: 0.016, bevelThickness: 0.018, bevelSegments: 4 });
  body.add(new THREE.Mesh(hkGeo, tankM));
  // Schwarzer Luftfilter-Mittelkasten dahinter
  addMesh(body, new THREE.BoxGeometry(0.18, 0.16, 0.12), frameM, 0.13, 0.57, 0);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.PlaneGeometry(0.155, 0.11), herzkastenDecalM, 0.15, 0.578, s * 0.103, 0, s > 0 ? 0 : Math.PI, 0);
    addMesh(body, new THREE.CylinderGeometry(0.008, 0.008, 0.008, 10).rotateX(Math.PI / 2), chromeM, 0.065, 0.59, s * 0.104);
  }

  // --- Flache gesteppte Sitzbank + verchromter Gepäckträger ---
  const seatGeo = makeSymmetricLoft([
    { x: 0.06, profile: [[0.70, 0], [0.71, 0.088], [0.77, 0.095], [0.795, 0.058], [0.802, 0]] },
    { x: 0.26, profile: [[0.695, 0], [0.705, 0.105], [0.778, 0.112], [0.805, 0.072], [0.812, 0]] },
    { x: 0.52, profile: [[0.695, 0], [0.705, 0.108], [0.78, 0.112], [0.805, 0.074], [0.812, 0]] },
    { x: 0.69, profile: [[0.70, 0], [0.71, 0.092], [0.77, 0.096], [0.794, 0.056], [0.802, 0]] }
  ], { longSteps: 20 });
  body.add(new THREE.Mesh(seatGeo, seatM));
  // Haltegurt über Sitzbank
  addMesh(body, new THREE.BoxGeometry(0.032, 0.115, 0.228), rubberM, 0.36, 0.755, 0);
  // Verchromter S51-Gepäckträger hinten
  addTube(body, [[0.67, 0.72, -0.078], [0.87, 0.72, -0.078], [0.87, 0.72, 0.078], [0.67, 0.72, 0.078]], 0.007, chromeM);
  addTube(body, [[0.71, 0.72, -0.075], [0.72, 0.87, -0.072], [0.72, 0.87, 0.072], [0.71, 0.72, 0.075]], 0.0065, chromeM);
  for (const s of [-1, 1]) addTube(body, [[0.84, 0.71, s * 0.075], [0.67, 0.61, s * 0.06]], 0.006, chromeM);

  // --- Silberne enganliegende Schutzbleche vorn & hinten + schwarze Spritzlappen ---
  const fFend = new THREE.Mesh(makeCurvedFender(0.322, 0.11, 0.032, 0.62, 2.52, 28), fenderM);
  fFend.position.set(-0.605, 0.285, 0);
  body.add(fFend);
  // Schwarzer Spritzschutz vorn unten
  addMesh(body, new THREE.BoxGeometry(0.012, 0.09, 0.105), rubberM, -0.34, 0.23, 0, 0, 0, -0.42);
  const rFend = new THREE.Mesh(makeCurvedFender(0.328, 0.118, 0.034, -0.06, 2.24, 28), fenderM);
  rFend.position.set(0.605, 0.285, 0);
  body.add(rFend);
  addMesh(body, new THREE.BoxGeometry(0.012, 0.085, 0.112), rubberM, 0.935, 0.26, 0, 0, 0, 0.18);

  // --- Authentischer langer rechter Chrom-Auspuff (Krümmer -> Zylinderkörper -> Konus-Endstück + Halteschelle) ---
  addTube(body, [[-0.21, 0.45, -0.015], [-0.28, 0.35, -0.105], [-0.14, 0.245, -0.168], [0.14, 0.242, -0.175]], 0.016, chromeM, 28, 14);
  addMesh(body, new THREE.CylinderGeometry(0.036, 0.036, 0.50, 22).rotateZ(Math.PI / 2), chromeM, 0.42, 0.242, -0.175);
  addMesh(body, new THREE.CylinderGeometry(0.016, 0.036, 0.18, 22).rotateZ(Math.PI / 2), chromeM, 0.75, 0.242, -0.175);
  addMesh(body, new THREE.CylinderGeometry(0.01, 0.01, 0.05, 12).rotateZ(Math.PI / 2), darkAluM, 0.85, 0.242, -0.175);
  // Auspuff-Halteschelle an Soziusstrebe
  addMesh(body, new THREE.TorusGeometry(0.037, 0.004, 6, 18).rotateY(Math.PI / 2), chromeM, 0.54, 0.242, -0.175);
  addTube(body, [[0.54, 0.28, -0.175], [0.54, 0.39, -0.125]], 0.005, chromeM);

  // --- Rundscheinwerfer (schwarzes Gehäuse, Chromring, geriffelte Streuscheibe) ---
  addMesh(body, new THREE.SphereGeometry(0.082, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62).rotateZ(-Math.PI / 2), frameM, -0.525, 0.785, 0);
  addMesh(body, new THREE.TorusGeometry(0.079, 0.0085, 10, 24).rotateY(Math.PI / 2), chromeM, -0.562, 0.785, 0);
  const head = new THREE.Group();
  head.name = 'light_head';
  addMesh(head, new THREE.CylinderGeometry(0.075, 0.075, 0.012, 22).rotateZ(Math.PI / 2), lensM, -0.566, 0.785, 0);
  body.add(head);

  // Rücklicht + Kennzeichenhalter
  addMesh(body, new THREE.CylinderGeometry(0.036, 0.042, 0.052, 18).rotateZ(Math.PI / 2), frameM, 0.905, 0.56, 0);
  const brake = new THREE.Group();
  brake.name = 'light_brake';
  addMesh(brake, new THREE.CylinderGeometry(0.034, 0.034, 0.022, 18).rotateZ(Math.PI / 2), paintMat(0xdc2626, 0.15, 0.1, 1, 0.08), 0.935, 0.56, 0);
  body.add(brake);
  addMesh(body, new THREE.BoxGeometry(0.008, 0.10, 0.12), plateM, 0.945, 0.43, 0, 0, 0, 0.22);

  // Original-Querträger-Blinker (große runde gelbe DDR-Blinker vorn & hinten auf schwarzer Stange!)
  addMesh(body, new THREE.CylinderGeometry(0.006, 0.006, 0.36, 8).rotateX(Math.PI / 2), frameM, -0.47, 0.695, 0);
  addMesh(body, new THREE.CylinderGeometry(0.006, 0.006, 0.34, 8).rotateX(Math.PI / 2), frameM, 0.87, 0.56, 0);
  const tl = new THREE.Group(); tl.name = 'light_turn_l';
  const tr = new THREE.Group(); tr.name = 'light_turn_r';
  for (const [bx, by] of [[-0.47, 0.695], [0.87, 0.56]]) {
    for (const [grp, s] of [[tl, 1], [tr, -1]]) {
      addMesh(body, new THREE.CylinderGeometry(0.029, 0.029, 0.038, 16).rotateZ(Math.PI / 2), frameM, bx, by, s * 0.185);
      addMesh(grp, new THREE.CylinderGeometry(0.027, 0.027, 0.042, 16).rotateZ(Math.PI / 2), amberM, bx, by, s * 0.185);
    }
  }
  body.add(tl, tr);
  root.add(body);

  // Breiter schwarzer Lenker mit Griffen, Hebeln & rundem linken Chromspiegel
  const steer = new THREE.Group();
  steer.name = 'steering_wheel';
  steer.position.set(-0.4, 0.86, 0);
  addTube(steer, [[0, 0.01, -0.34], [0.02, 0.095, -0.18], [0.01, 0.055, -0.05], [0.01, 0.055, 0.05], [0.02, 0.095, 0.18], [0, 0.01, 0.34]], 0.011, frameM, 24, 10);
  for (const s of [-1, 1]) {
    addMesh(steer, new THREE.CylinderGeometry(0.0155, 0.0155, 0.115, 12).rotateX(Math.PI / 2), rubberM, 0.002, 0.022, s * 0.31);
    addMesh(steer, new THREE.BoxGeometry(0.01, 0.012, 0.095), aluM, -0.028, 0.025, s * 0.25, 0, s * 0.24, 0);
  }
  // Linker runder Spiegel auf Chromarm
  addTube(steer, [[0.015, 0.085, 0.20], [0.02, 0.23, 0.28]], 0.0045, chromeM);
  addMesh(steer, new THREE.CylinderGeometry(0.046, 0.046, 0.014, 20).rotateZ(Math.PI / 2), frameM, 0.024, 0.235, 0.28);
  addMesh(steer, new THREE.CylinderGeometry(0.041, 0.041, 0.005, 20).rotateZ(Math.PI / 2), chromeM, 0.03, 0.235, 0.28);
  root.add(steer);

  return { scene: root };
}

// ============================================================================
// 2. SIMSON SCHWALBE KR51/2 (1981 Original, Saharabraun, 2,00 m, Radstand 1,20 m)
//    5 authentische Blechteile: langes Frontschutzblech, eckig-konische Lampenmaske,
//    geschwungenes Knieblech, Motortunnel mit Keder & Sicken-Panzer + Ochsenaugen!
// ============================================================================
function buildSimsonSchwalbe() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    id: 'simson-schwalbe',
    hasHood: false,
    isBike: true,
    wheelRadius: 0.275,
    wheelbase: 1.20,
    steerAxis: [0.92, 0.39, 0],
    exhaustTips: [[0.88, 0.225, -0.18]],
    cameras: {
      cockpitEye: [0.18, 1.22, 0],
      cockpitLook: [-11.8, 0.94, 0],
      hoodEye: [-0.25, 1.08, 0],
      hoodLook: [-12.2, 0.80, 0],
      chaseDist: 3.55,
      chaseHeight: 1.32
    },
    engineBay: { min: [-0.2, 0.22, -0.15], max: [0.15, 0.5, 0.15] }
  };

  const paintM = paintMat(0xe08b0c, 0.16, 0.2, 1.0, 0.05); // Original Saharabraun / Narzissengelb
  const paintBeadM = paintMat(0xd48109, 0.18, 0.2, 1.0, 0.06); // Dezente geprägte Blech-Sicke (gleicher Lackton)
  const chromeM = stdMat(0xe8eef6, 0.08, 0.97);
  const aluM = stdMat(0xbec6d0, 0.3, 0.84);
  const darkM = stdMat(0x16191f, 0.42, 0.55);
  const seatM = stdMat(0x181716, 0.78, 0.05);
  const rubberM = stdMat(0x121418, 0.9, 0.03);
  const amberM = paintMat(0xf59e0b, 0.12, 0.1, 1.0, 0.08);
  const lensM = makeHeadlightLensMat();
  const speedoM = makeAnalogSpeedoMat(60);
  const plateM = makeTextCanvasMat('KR 51', { bg: '#f8fafc', fg: '#111827', border: '#111827', w: 192, h: 96, font: 'bold 38px sans-serif' });
  const hornGrilleM = makeGraphicsCanvasMat(128, 128, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2;
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.arc(cx, cy, 60, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(cx, cy, 56, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#1e293b';
    for (let y = 24; y <= 104; y += 14) ctx.fillRect(22, y - 3, 84, 6);
  }, { roughness: 0.25, metalness: 0.75 });
  const schwalbeScriptM = makeGraphicsCanvasMat(192, 56, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic bold 36px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Schwalbe', w / 2, h / 2 + 2);
  }, { transparent: true, roughness: 0.18, metalness: 0.25, clearcoat: 0.9 });

  root.add(makeSpokedWheel('wheel_fl', -0.60, 0.275, 0, 0.275, 0.037));
  root.add(makeSpokedWheel('wheel_rl', 0.60, 0.275, 0, 0.275, 0.039));

  const body = new THREE.Group();
  body.name = 'body';

  // --- 1. Langes, tief gezogenes Schwalbe-Vorderradschutzblech (mit Vorderschwinge) ---
  const frontFenderSides = makeExtrudedPanel((sh) => {
    // Schwalbenschnabel weit über das Vorderrad (-0.96) bis tief hinter die Gabel (-0.31)
    sh.moveTo(-0.955, 0.455);
    sh.quadraticCurveTo(-0.84, 0.615, -0.58, 0.635);
    sh.quadraticCurveTo(-0.36, 0.625, -0.32, 0.48);
    sh.lineTo(-0.35, 0.235);
    sh.lineTo(-0.46, 0.22);
    // Sauberer unterer Ausschnitt über die Vorderrad-Nabe
    sh.quadraticCurveTo(-0.52, 0.43, -0.62, 0.48);
    sh.quadraticCurveTo(-0.77, 0.49, -0.955, 0.455);
  }, 0.145, { bevelSize: 0.016, bevelThickness: 0.016, bevelSegments: 4 });
  body.add(new THREE.Mesh(frontFenderSides, paintM));
  // Feiner geprägter Mittelgrat oben auf dem Vorderschutzblech
  addTube(body, [[-0.95, 0.468, 0], [-0.78, 0.595, 0], [-0.56, 0.648, 0], [-0.36, 0.59, 0]], 0.008, paintM, 24, 8);
  // Vorderrad-Kurzschwinge (unten sichtbar!)
  for (const s of [-1, 1]) {
    addTube(body, [[-0.60, 0.275, s * 0.072], [-0.45, 0.285, s * 0.076]], 0.011, darkM);
  }

  // --- 2. Authentische eckig-konische Lampenmaske (KEIN runder Ballon!) ---
  const maskGeo = makeSymmetricLoft([
    { x: -0.555, profile: [[0.62, 0], [0.625, 0.088], [0.76, 0.098], [0.895, 0.088], [0.91, 0]] },
    { x: -0.47, profile: [[0.615, 0], [0.62, 0.112], [0.78, 0.122], [0.915, 0.106], [0.93, 0]] },
    { x: -0.36, profile: [[0.61, 0], [0.618, 0.115], [0.77, 0.118], [0.895, 0.095], [0.908, 0]] },
    { x: -0.295, profile: [[0.615, 0], [0.625, 0.088], [0.75, 0.092], [0.865, 0.072], [0.875, 0]] }
  ], { longSteps: 22 });
  body.add(new THREE.Mesh(maskGeo, paintM));
  // Markanter schwarzer KR51/2-Lampenring (eckig-gerundete Blende!) + runder Scheinwerfer
  addMesh(body, new THREE.BoxGeometry(0.028, 0.168, 0.168), rubberM, -0.552, 0.798, 0, 0, 0, 0.08);
  addMesh(body, new THREE.TorusGeometry(0.068, 0.008, 10, 24).rotateY(Math.PI / 2), chromeM, -0.566, 0.798, 0);
  const head = new THREE.Group();
  head.name = 'light_head';
  addMesh(head, new THREE.CylinderGeometry(0.065, 0.065, 0.012, 22).rotateZ(Math.PI / 2), lensM, -0.568, 0.798, 0);
  body.add(head);
  // Runde verchromte Hupe direkt unter dem Scheinwerfer
  addMesh(body, new THREE.CylinderGeometry(0.032, 0.032, 0.014, 18).rotateZ(Math.PI / 2), hornGrilleM, -0.556, 0.675, 0);

  // --- 3. Geschwungenes, weit ausladendes Knieblech (Blechschale + seitliche Rückwände + schwarzer Keder!) ---
  const shieldGeo = makeNormalShell([
    { x: -0.495, pts: [[0.64, 0], [0.635, 0.105], [0.615, 0.178]] },
    { x: -0.40, pts: [[0.56, 0], [0.555, 0.155], [0.53, 0.248]] },
    { x: -0.29, pts: [[0.42, 0], [0.415, 0.185], [0.39, 0.278]] },
    { x: -0.215, pts: [[0.25, 0], [0.248, 0.195], [0.242, 0.274]] }
  ], { longSteps: 22, thickness: 0.016 });
  body.add(new THREE.Mesh(shieldGeo, paintM));
  // Seitliche Knieblech-Wangen schließen sauber zum Trittbrett & Motortunnel hin ab
  const shieldSideGeo = makeExtrudedPanel((sh) => {
    sh.moveTo(-0.46, 0.615);
    sh.quadraticCurveTo(-0.34, 0.48, -0.21, 0.25);
    sh.lineTo(-0.14, 0.25);
    sh.quadraticCurveTo(-0.24, 0.48, -0.32, 0.635);
    sh.lineTo(-0.46, 0.615);
  }, 0.018, { bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3 });
  for (const s of [-1, 1]) {
    const sw = new THREE.Mesh(shieldSideGeo, paintM);
    sw.position.z = s * 0.195;
    sw.rotation.y = s * 0.24;
    body.add(sw);
    addTube(body, [[-0.495, 0.615, s * 0.18], [-0.40, 0.53, s * 0.25], [-0.29, 0.39, s * 0.281], [-0.215, 0.242, s * 0.277]], 0.006, rubberM, 18, 6);
  }
  addMesh(body, new THREE.PlaneGeometry(0.115, 0.034), schwalbeScriptM, -0.37, 0.54, -0.205, 0, Math.PI + 0.52, -0.18);

  // Geriffelte Alu-Trittbretter mit schwarzen Gummistreifen
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.42, 0.016, 0.125), aluM, -0.02, 0.245, s * 0.195);
    for (let r = -2; r <= 2; r++) {
      addMesh(body, new THREE.BoxGeometry(0.39, 0.006, 0.014), rubberM, -0.02, 0.255, s * (0.195 + r * 0.022));
    }
  }

  // --- 4. Abnehmbarer Motortunnel mit Kederband & Rändelmutter + Kickstarter/Hauptständer ---
  const tunnelGeo = makeSymmetricLoft([
    { x: -0.22, profile: [[0.24, 0], [0.245, 0.118], [0.41, 0.122], [0.495, 0.088], [0.515, 0]] },
    { x: -0.05, profile: [[0.24, 0], [0.245, 0.128], [0.43, 0.132], [0.52, 0.095], [0.54, 0]] },
    { x: 0.12, profile: [[0.24, 0], [0.245, 0.132], [0.45, 0.138], [0.545, 0.098], [0.565, 0]] }
  ], { longSteps: 18 });
  body.add(new THREE.Mesh(tunnelGeo, paintM));
  // Rändelmutter oben auf dem Tunnel + Keder-Naht zum Panzer
  addMesh(body, new THREE.CylinderGeometry(0.016, 0.014, 0.018, 12), chromeM, -0.03, 0.545, 0);
  addTube(body, [[0.115, 0.25, -0.135], [0.115, 0.45, -0.14], [0.115, 0.568, 0], [0.115, 0.45, 0.14], [0.115, 0.25, 0.135]], 0.006, rubberM, 20, 6);
  // Kickstarter & Schaltwippe links (+Z), Fußbremse rechts (-Z), Hauptständer
  addTube(body, [[-0.02, 0.30, 0.135], [0.06, 0.37, 0.175], [0.06, 0.37, 0.22]], 0.0065, chromeM);
  addTube(body, [[-0.08, 0.28, 0.135], [-0.18, 0.27, 0.175]], 0.006, chromeM);
  for (const s of [-1, 1]) addTube(body, [[0.08, 0.24, s * 0.06], [0.18, 0.12, s * 0.09]], 0.009, aluM);

  // --- 5. Ikonischer Schwalbe-Panzer (waagerechte Oberlinie, runder Heckabschluss,
  //        echter halbrunder Hinterrad-Ausschnitt & tief geprägte Oval-Sicke auf beiden Flanken!) ---
  const panzerSideGeo = makeExtrudedPanel((sh) => {
    // Geschwungene Vorderkante am Motortunnel -> flache Oberlinie unter der Sitzbank -> rundes Heck -> echter Radlauf!
    sh.moveTo(0.06, 0.265);
    sh.quadraticCurveTo(0.075, 0.48, 0.115, 0.652);
    sh.lineTo(0.70, 0.675);
    sh.quadraticCurveTo(0.92, 0.665, 0.96, 0.52);
    sh.quadraticCurveTo(0.975, 0.41, 0.935, 0.34);
    sh.lineTo(0.875, 0.335);
    // Echter kreisrunder Ausschnitt über dem Hinterrad (Zentrum x=0.60, y=0.275, r=0.305 -> 3 cm Luft!)
    sh.absarc(0.60, 0.275, 0.305, 0.20, 2.86, false);
    sh.lineTo(0.28, 0.265);
    sh.lineTo(0.06, 0.265);
  }, 0.045, { bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 4 });

  for (const s of [-1, 1]) {
    const flank = new THREE.Mesh(panzerSideGeo, paintM);
    flank.position.z = s * 0.155;
    body.add(flank);
    // Dezente geprägte Schwalbe-Seiten-Sicke im selben Lackton (reines Blech-Relief!)
    const beadGeo = makeExtrudedPanel((sh) => {
      sh.moveTo(0.22, 0.43);
      sh.lineTo(0.76, 0.45);
      sh.quadraticCurveTo(0.825, 0.485, 0.80, 0.545);
      sh.quadraticCurveTo(0.77, 0.59, 0.68, 0.595);
      sh.lineTo(0.24, 0.578);
      sh.quadraticCurveTo(0.175, 0.558, 0.175, 0.495);
      sh.quadraticCurveTo(0.175, 0.435, 0.22, 0.43);
    }, 0.008, { bevelSize: 0.009, bevelThickness: 0.009, bevelSegments: 4 });
    const bead = new THREE.Mesh(beadGeo, paintBeadM);
    bead.position.z = s * 0.183;
    body.add(bead);
  }
  // Gewölbte Panzer-Ober- und Heckschale (schließt links & rechts nahtlos über dem Hinterrad!)
  const panzerCrownGeo = makeNormalShell([
    { x: 0.105, pts: [[0.672, 0], [0.668, 0.125], [0.635, 0.172]] },
    { x: 0.36, pts: [[0.692, 0], [0.688, 0.135], [0.648, 0.178]] },
    { x: 0.68, pts: [[0.692, 0], [0.686, 0.132], [0.645, 0.175]] },
    { x: 0.86, pts: [[0.648, 0], [0.640, 0.115], [0.595, 0.162]] },
    { x: 0.955, pts: [[0.535, 0], [0.525, 0.095], [0.485, 0.142]] },
    { x: 0.962, pts: [[0.385, 0], [0.382, 0.088], [0.355, 0.138]] }
  ], { longSteps: 26, thickness: 0.022 });
  body.add(new THREE.Mesh(panzerCrownGeo, paintM));
  // Dunkles inneres Hinterrad-Radhaus
  body.add(makeWheelWellArch(0.60, 0.275, 0.312, 0.26, darkM, 0));

  // --- Flache schwarze Zweier-Sitzbank + Chrom-Gepäckträger ---
  const seatGeo = makeSymmetricLoft([
    { x: 0.10, profile: [[0.672, 0], [0.68, 0.11], [0.745, 0.118], [0.768, 0.085], [0.774, 0]] },
    { x: 0.36, profile: [[0.678, 0], [0.686, 0.125], [0.755, 0.132], [0.778, 0.095], [0.785, 0]] },
    { x: 0.66, profile: [[0.678, 0], [0.686, 0.122], [0.752, 0.128], [0.774, 0.092], [0.78, 0]] },
    { x: 0.74, profile: [[0.675, 0], [0.682, 0.098], [0.735, 0.104], [0.758, 0.068], [0.764, 0]] }
  ], { longSteps: 20 });
  body.add(new THREE.Mesh(seatGeo, seatM));
  addMesh(body, new THREE.BoxGeometry(0.03, 0.105, 0.268), rubberM, 0.42, 0.73, 0);
  // Verchromter Gepäckträger mit Haltebügel
  addTube(body, [[0.73, 0.695, -0.095], [0.95, 0.675, -0.092], [0.95, 0.675, 0.092], [0.73, 0.695, 0.095]], 0.007, chromeM);
  addTube(body, [[0.76, 0.695, -0.085], [0.76, 0.79, -0.082], [0.76, 0.79, 0.082], [0.76, 0.695, 0.085]], 0.006, chromeM);

  // --- KR51/2-spezifischer langer rechter Chrom-Zigarrenauspuff (-Z) ---
  addTube(body, [[-0.14, 0.32, -0.08], [-0.18, 0.23, -0.175], [0.12, 0.225, -0.18]], 0.015, chromeM, 20, 12);
  addMesh(body, new THREE.CylinderGeometry(0.036, 0.036, 0.52, 22).rotateZ(Math.PI / 2), chromeM, 0.42, 0.225, -0.18);
  addMesh(body, new THREE.CylinderGeometry(0.015, 0.036, 0.20, 22).rotateZ(Math.PI / 2), chromeM, 0.77, 0.225, -0.18);
  addMesh(body, new THREE.CylinderGeometry(0.01, 0.01, 0.045, 10).rotateZ(Math.PI / 2), darkM, 0.88, 0.225, -0.18);

  // --- Großes rundes KR51/2-Rücklicht + Kennzeichen ---
  addMesh(body, new THREE.CylinderGeometry(0.044, 0.048, 0.05, 20).rotateZ(Math.PI / 2), darkM, 0.96, 0.515, 0);
  const brake = new THREE.Group();
  brake.name = 'light_brake';
  addMesh(brake, new THREE.CylinderGeometry(0.041, 0.041, 0.024, 20).rotateZ(Math.PI / 2), paintMat(0xdc2626, 0.14, 0.1, 1, 0.08), 0.986, 0.515, 0);
  body.add(brake);
  addMesh(body, new THREE.BoxGeometry(0.008, 0.095, 0.118), plateM, 0.985, 0.405, 0, 0, 0, 0.12);
  root.add(body);

  // --- Originales Lenkerblech mit eingelassenem Rundtacho + Ochsenaugen-Lenkerendenblinkern! ---
  const steer = new THREE.Group();
  steer.name = 'steering_wheel';
  steer.position.set(-0.42, 0.915, 0);
  const cowlCover = makeSymmetricLoft([
    { x: -0.09, profile: [[0, 0], [0.005, 0.088], [0.038, 0.092], [0.046, 0]] },
    { x: 0.0, profile: [[0.005, 0], [0.01, 0.135], [0.055, 0.132], [0.068, 0]] },
    { x: 0.085, profile: [[0.01, 0], [0.015, 0.105], [0.048, 0.098], [0.056, 0]] }
  ], { longSteps: 12 });
  steer.add(new THREE.Mesh(cowlCover, paintM));
  // Runder eingelassener Tacho + Parklicht auf dem Lenkerblech
  addMesh(steer, new THREE.CylinderGeometry(0.031, 0.031, 0.012, 20), chromeM, 0.01, 0.065, 0, 0, 0, -0.25);
  addMesh(steer, new THREE.CylinderGeometry(0.028, 0.028, 0.004, 20), speedoM, 0.012, 0.072, 0, 0, 0, -0.25);
  addMesh(steer, new THREE.CylinderGeometry(0.012, 0.014, 0.022, 12), chromeM, -0.045, 0.062, 0);
  // Lenkerenden + geriffelte Griffe + Ochsenaugen-Blinker!
  addTube(steer, [[0.02, 0.03, -0.30], [0.01, 0.032, 0], [0.02, 0.03, 0.30]], 0.012, chromeM, 16, 10);
  const tl = new THREE.Group(); tl.name = 'light_turn_l';
  const tr = new THREE.Group(); tr.name = 'light_turn_r';
  for (const [grp, s] of [[tl, 1], [tr, -1]]) {
    addMesh(steer, new THREE.CylinderGeometry(0.016, 0.016, 0.11, 12).rotateX(Math.PI / 2), rubberM, 0.018, 0.03, s * 0.245);
    addMesh(steer, new THREE.BoxGeometry(0.01, 0.012, 0.09), aluM, -0.012, 0.03, s * 0.21, 0, s * 0.2, 0);
    // Ikonische Schwalbe-Ochsenaugen-Blinker an den Lenkerenden!
    addMesh(steer, new THREE.CylinderGeometry(0.017, 0.017, 0.018, 14).rotateX(Math.PI / 2), chromeM, 0.018, 0.03, s * 0.308);
    addMesh(grp, new THREE.SphereGeometry(0.023, 14, 10).scale(0.85, 0.85, 1.3), amberM, 0.018, 0.03, s * 0.335);
  }
  steer.add(tl, tr);
  // Linker runder Chromspiegel
  addTube(steer, [[0.015, 0.042, 0.175], [0.025, 0.195, 0.255]], 0.0045, chromeM);
  addMesh(steer, new THREE.CylinderGeometry(0.045, 0.045, 0.012, 20).rotateZ(Math.PI / 2), chromeM, 0.028, 0.20, 0.255);
  root.add(steer);

  return { scene: root };
}

// ============================================================================
// 3. TRABANT 601 LIMOUSINE (1985 Original, 3,55 m × 1,51 m × 1,44 m, Radstand 2,02 m)
//    Nahtlose extrudierte Seitenwände mit echten kreisrunden Radläufen, dünne Säulen,
//    gewölbtes Duroplast-Dach mit Regenrinne, Heckflossen, Chrom-Zierleiste & 13"-Felgen!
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
    steerAxis: [0.92, 0.39, 0],
    exhaustTips: [[1.79, 0.21, -0.44]],
    cameras: {
      cockpitEye: [0.16, 1.16, 0.30],
      cockpitLook: [-11.8, 0.90, 0.24],
      hoodEye: [-0.66, 1.07, 0],
      hoodLook: [-12.6, 0.78, 0],
      chaseDist: 5.05,
      chaseHeight: 1.72
    },
    engineBay: { min: [-1.56, 0.32, -0.46], max: [-0.80, 0.78, 0.46] }
  };

  const bodyM = paintMat(0xeae6d5, 0.2, 0.1, 1.0, 0.07); // Papyrusweiß Duroplast
  const roofM = paintMat(0x7eb8d4, 0.18, 0.14, 1.0, 0.06); // Gletscherblau Dach (Zweifarblackierung)
  const chromeM = stdMat(0xe8eef6, 0.08, 0.97);
  const darkM = stdMat(0x181b21, 0.65, 0.22);
  const rubberM = stdMat(0x131519, 0.88, 0.04);
  const seatM = stdMat(0x6b4428, 0.76, 0.06);
  const winM = glassMat(0x1c2b3a, 0.44);
  const amberM = paintMat(0xf59e0b, 0.14, 0.1, 1.0, 0.08);
  const redLensM = paintMat(0xdc2626, 0.14, 0.1, 1.0, 0.08);
  const lensM = makeHeadlightLensMat();
  const plateM = makeTextCanvasMat('IA 60-12', { bg: '#f8fafc', fg: '#111827', border: '#111827', w: 256, h: 64, font: 'bold 38px sans-serif' });
  const scriptBadgeM = makeGraphicsCanvasMat(256, 48, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#334155';
    ctx.font = 'italic bold 28px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Trabant 601 S', w / 2, h / 2 + 1);
  }, { transparent: true, roughness: 0.22, metalness: 0.35 });

  // 4 authentische 13"-Trabant-Stahlfelgen mit 12 Ovalschlitzen & Chrom-Radkappen
  root.add(makeCarWheel('wheel_fl', -1.01, 0.285, 0.635, 0.285, 0.155, { rimColor: 0xd0d6de, trabantRim: true }));
  root.add(makeCarWheel('wheel_fr', -1.01, 0.285, -0.635, 0.285, 0.155, { rimColor: 0xd0d6de, trabantRim: true }));
  root.add(makeCarWheel('wheel_rl', 1.01, 0.285, 0.645, 0.285, 0.155, { rimColor: 0xd0d6de, trabantRim: true }));
  root.add(makeCarWheel('wheel_rr', 1.01, 0.285, -0.645, 0.285, 0.155, { rimColor: 0xd0d6de, trabantRim: true }));

  const body = new THREE.Group();
  body.name = 'body';

  // --- Durchgehende Seitenflanken (mit ECHTEN kreisrunden Radläufen & ikonischen Heckflossen!) ---
  const sidePanelGeo = makeExtrudedPanel((sh) => {
    sh.moveTo(-1.73, 0.28);
    sh.lineTo(-1.755, 0.72);
    sh.quadraticCurveTo(-1.745, 0.80, -1.67, 0.815);
    sh.lineTo(-0.72, 0.848);
    sh.lineTo(1.22, 0.842);
    // Charakteristische sanft ansteigende Trabant-Heckflossen!
    sh.lineTo(1.755, 0.872);
    sh.lineTo(1.76, 0.45);
    sh.quadraticCurveTo(1.74, 0.295, 1.66, 0.28);
    sh.lineTo(1.36, 0.275);
    // Echter kreisrunder Hinterrad-Ausschnitt (Zentrum +1.01, 0.285, r=0.335)
    sh.absarc(1.01, 0.285, 0.335, 0.0, Math.PI, false);
    sh.lineTo(-0.675, 0.265);
    // Echter kreisrunder Vorderrad-Ausschnitt (Zentrum -1.01, 0.285, r=0.335)
    sh.absarc(-1.01, 0.285, 0.335, 0.0, Math.PI, false);
    sh.lineTo(-1.73, 0.28);
  }, 0.155, { bevelSize: 0.016, bevelThickness: 0.016, bevelSegments: 4 });

  for (const s of [-1, 1]) {
    const flank = new THREE.Mesh(sidePanelGeo, bodyM);
    flank.position.z = s * 0.66; // Innenkante ±0.566, Außenkante ±0.754 (exakt 1,508 m!)
    body.add(flank);
    // Dunkle Radhaus-Innenschalen vorn & hinten (kein Durchblick!)
    body.add(makeWheelWellArch(-1.01, 0.285, 0.342, 0.25, rubberM, s * 0.62));
    body.add(makeWheelWellArch(1.01, 0.285, 0.342, 0.25, rubberM, s * 0.62));
    // Durchgehende Aluminium-Zierleiste vom Scheinwerfer bis zur Heckflosse
    addMesh(body, new THREE.BoxGeometry(3.40, 0.016, 0.014), chromeM, 0.015, 0.785, s * 0.757);
    // Untere Schweller-Zierleiste zwischen den Rädern
    addMesh(body, new THREE.BoxGeometry(1.32, 0.018, 0.014), chromeM, 0.0, 0.272, s * 0.754);
    // Chrom-Türgriff + feine vertikale Türfugen
    addMesh(body, new THREE.BoxGeometry(0.115, 0.02, 0.022), chromeM, 0.30, 0.745, s * 0.762);
    addMesh(body, new THREE.BoxGeometry(0.008, 0.56, 0.006), darkM, -0.58, 0.555, s * 0.756);
    addMesh(body, new THREE.BoxGeometry(0.008, 0.56, 0.006), darkM, 0.44, 0.555, s * 0.756);
  }

  // Unterboden, offener Motorraum (nur Bodenwanne + Spritzwand + vorderer Querträger!)
  addMesh(body, new THREE.BoxGeometry(2.54, 0.055, 1.18), darkM, 0.44, 0.265, 0);
  addMesh(body, new THREE.BoxGeometry(0.92, 0.035, 1.06), darkM, -1.24, 0.265, 0);
  addMesh(body, new THREE.BoxGeometry(0.06, 0.56, 1.24), darkM, -0.71, 0.56, 0); // Spritzwand

  // --- Authentische Frontmaske (Grill-Ausschnitt, waagerechte Lamellen, Sachsenring-S, runde Scheinwerfertöpfe!) ---
  // Untere Frontschürze + obere Querblende bündig zwischen den Kotflügeln
  addMesh(body, new THREE.BoxGeometry(0.09, 0.22, 1.24), bodyM, -1.70, 0.39, 0);
  addMesh(body, new THREE.BoxGeometry(0.11, 0.085, 1.24), bodyM, -1.69, 0.768, 0);
  // Zurückgesetzter dunkelgrauer Horizontal-Grill
  addMesh(body, new THREE.BoxGeometry(0.06, 0.23, 0.90), darkM, -1.72, 0.615, 0);
  addMesh(body, new THREE.BoxGeometry(0.015, 0.24, 0.93), chromeM, -1.745, 0.615, 0);
  addMesh(body, new THREE.BoxGeometry(0.02, 0.215, 0.895), darkM, -1.748, 0.615, 0);
  for (let i = 0; i < 6; i++) {
    addMesh(body, new THREE.BoxGeometry(0.018, 0.008, 0.88), chromeM, -1.755, 0.53 + i * 0.034, 0);
  }
  // Mittiges Sachsenring-„S“-Chromemblem
  addMesh(body, new THREE.TorusGeometry(0.044, 0.007, 8, 22).rotateY(Math.PI / 2), chromeM, -1.762, 0.615, 0);
  addMesh(body, new THREE.BoxGeometry(0.012, 0.056, 0.014), chromeM, -1.762, 0.615, 0, 0.42, 0, 0);

  // Runde Scheinwerfertöpfe (harmonisch in die Kotflügelspitzen integriert, realistische 19 cm Größe!)
  const head = new THREE.Group();
  head.name = 'light_head';
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.CylinderGeometry(0.104, 0.11, 0.12, 24).rotateZ(Math.PI / 2), bodyM, -1.71, 0.652, s * 0.585);
    addMesh(body, new THREE.TorusGeometry(0.095, 0.011, 10, 26).rotateY(Math.PI / 2), chromeM, -1.768, 0.652, s * 0.585);
    addMesh(head, new THREE.CylinderGeometry(0.088, 0.088, 0.016, 24).rotateZ(Math.PI / 2), lensM, -1.768, 0.652, s * 0.585);
  }
  body.add(head);

  // --- Schlanke Chrom-Stoßstangen vorn & hinten mit schwarzen Gummi-Endkappen & Hörnern ---
  addTube(body, [[-1.56, 0.34, -0.75], [-1.77, 0.34, -0.71], [-1.83, 0.34, -0.45], [-1.83, 0.34, 0.45], [-1.77, 0.34, 0.71], [-1.56, 0.34, 0.75]], 0.030, chromeM, 28, 12);
  addTube(body, [[1.58, 0.34, -0.75], [1.79, 0.34, -0.71], [1.84, 0.34, -0.45], [1.84, 0.34, 0.45], [1.79, 0.34, 0.71], [1.58, 0.34, 0.75]], 0.030, chromeM, 28, 12);
  for (const s of [-1, 1]) {
    // Schwarze Endkappen & vertikale Stoßstangenhörner
    addMesh(body, new THREE.BoxGeometry(0.12, 0.068, 0.042), rubberM, -1.66, 0.34, s * 0.745);
    addMesh(body, new THREE.BoxGeometry(0.12, 0.068, 0.042), rubberM, 1.68, 0.34, s * 0.745);
    addMesh(body, new THREE.BoxGeometry(0.045, 0.125, 0.046), rubberM, -1.84, 0.355, s * 0.39);
    addMesh(body, new THREE.BoxGeometry(0.045, 0.125, 0.046), rubberM, 1.85, 0.355, s * 0.39);
  }
  addMesh(body, new THREE.BoxGeometry(0.012, 0.105, 0.42), plateM, -1.78, 0.39, 0);

  // --- Windlauf (Cowl), luftiges Gewächshaus mit dünnen Säulen, Gummi-Fensterdichtungen & gewölbtem Dach ---
  addMesh(body, new THREE.BoxGeometry(0.16, 0.055, 1.22), bodyM, -0.65, 0.835, 0);
  addMesh(body, new THREE.BoxGeometry(0.05, 0.012, 0.72), darkM, -0.66, 0.865, 0); // Lüftungsschlitze
  // Echte trapezförmige Seitenscheiben (schließen lückenlos an schräge A- & C-Säulen an!)
  const trabiSideGlassGeo = makeExtrudedPanel((sh) => {
    sh.moveTo(-0.575, 0.855);
    sh.lineTo(-0.345, 1.375);
    sh.lineTo(0.965, 1.375);
    sh.lineTo(1.145, 0.855);
    sh.lineTo(-0.575, 0.855);
  }, 0.01, { bevelSize: 0, bevelThickness: 0 });
  for (const s of [-1, 1]) {
    // A-Säule
    addTube(body, [[-0.59, 0.84, s * 0.65], [-0.34, 1.38, s * 0.56]], 0.022, bodyM, 8, 8);
    // B-Säule (schlank!)
    addTube(body, [[0.42, 0.84, s * 0.655], [0.40, 1.39, s * 0.565]], 0.020, bodyM, 6, 8);
    // C-Säule (nach hinten geneigt + feine Chrom-Zierleiste am Fuß)
    addTube(body, [[1.16, 0.84, s * 0.645], [0.97, 1.38, s * 0.56]], 0.036, bodyM, 8, 8);
    addMesh(body, new THREE.BoxGeometry(0.09, 0.016, 0.018), chromeM, 1.12, 0.855, s * 0.655);
    // Passgenau schräg sitzende Trapez-Seitenscheibe + Chrom-Dreiecksfenster-Steg!
    const sg = new THREE.Mesh(trabiSideGlassGeo, winM);
    sg.position.set(0, 0, s * 0.605);
    sg.rotation.x = s * 0.16;
    // Rotation um X=0 verschiebt y=1.11 in Z um sin(0.16)*1.11 -> stattdessen sauber um y=1.11 schwenken:
    const pivot = new THREE.Group();
    pivot.position.set(0, 1.11, s * 0.605);
    pivot.rotation.x = s * 0.162;
    sg.position.set(0, -1.11, 0);
    sg.rotation.set(0, 0, 0);
    pivot.add(sg);
    body.add(pivot);
    addMesh(body, new THREE.BoxGeometry(0.014, 0.49, 0.018), chromeM, -0.26, 1.11, s * 0.606, s * 0.16, 0, 0);
    // Fensterrahmen-Gummis oben & unten
    addTube(body, [[-0.58, 0.855, s * 0.655], [1.14, 0.855, s * 0.65]], 0.01, rubberM, 8, 6);
    addTube(body, [[-0.35, 1.375, s * 0.565], [0.97, 1.375, s * 0.565]], 0.01, rubberM, 8, 6);
  }
  // Front- & Heckscheibe inkl. schwarzem Scheibengummi
  addMesh(body, new THREE.BoxGeometry(0.014, 0.59, 1.16), winM, -0.465, 1.11, 0, 0, 0, -0.43);
  addTube(body, [[-0.585, 0.85, -0.63], [-0.585, 0.85, 0.63]], 0.012, rubberM, 6, 6);
  addTube(body, [[-0.35, 1.372, -0.55], [-0.35, 1.372, 0.55]], 0.012, rubberM, 6, 6);
  addMesh(body, new THREE.BoxGeometry(0.014, 0.57, 1.14), winM, 1.07, 1.11, 0, 0, 0, 0.34);
  addTube(body, [[1.155, 0.85, -0.62], [1.155, 0.85, 0.62]], 0.012, rubberM, 6, 6);
  addTube(body, [[0.975, 1.372, -0.55], [0.975, 1.372, 0.55]], 0.012, rubberM, 6, 6);

  // Weich gewölbtes, leicht überstehendes Duroplast-Dach (Gletscherblau) + umlaufende Chrom-Regenrinne!
  const roofGeo = makeNormalShell([
    { x: -0.37, pts: [[1.392, 0], [1.386, 0.32], [1.372, 0.565]] },
    { x: -0.05, pts: [[1.448, 0], [1.438, 0.35], [1.392, 0.595]] },
    { x: 0.42, pts: [[1.452, 0], [1.442, 0.35], [1.394, 0.595]] },
    { x: 0.78, pts: [[1.440, 0], [1.430, 0.34], [1.390, 0.59]] },
    { x: 1.01, pts: [[1.392, 0], [1.386, 0.31], [1.372, 0.565]] }
  ], { longSteps: 22, thickness: 0.024 });
  body.add(new THREE.Mesh(roofGeo, roofM));
  // Umlaufende Dach-Regenrinne (ikonisches Trabant-Detail!)
  addTube(body, [
    [-0.375, 1.378, -0.57], [-0.05, 1.394, -0.602], [0.42, 1.396, -0.602], [0.78, 1.392, -0.596], [1.015, 1.378, -0.57],
    [1.02, 1.378, 0], [1.015, 1.378, 0.57], [0.78, 1.392, 0.596], [0.42, 1.396, 0.602], [-0.05, 1.394, 0.602], [-0.375, 1.378, 0.57],
    [-0.38, 1.378, 0], [-0.375, 1.378, -0.57]
  ], 0.010, chromeM, 48, 8);

  // Scheibenwischer + linker Chrom-Außenspiegel
  for (const wz of [-0.24, 0.24]) {
    addMesh(body, new THREE.BoxGeometry(0.01, 0.26, 0.01), darkM, -0.56, 0.96, wz, 0, 0, -0.44);
  }
  addTube(body, [[-0.45, 0.87, 0.66], [-0.47, 0.95, 0.78]], 0.006, chromeM);
  addMesh(body, new THREE.BoxGeometry(0.042, 0.078, 0.115), chromeM, -0.47, 0.96, 0.81);

  // --- Gewölbter Kofferraumdeckel, Heckblech, vertikale Flossen-Rückleuchten & Auspuff ---
  const trunkGeo = makeNormalShell([
    { x: 1.15, pts: [[0.855, 0], [0.85, 0.32], [0.842, 0.585]] },
    { x: 1.46, pts: [[0.842, 0], [0.836, 0.32], [0.828, 0.585]] },
    { x: 1.72, pts: [[0.765, 0], [0.76, 0.32], [0.752, 0.585]] },
    { x: 1.755, pts: [[0.67, 0], [0.668, 0.32], [0.665, 0.585]] }
  ], { longSteps: 16, thickness: 0.022 });
  body.add(new THREE.Mesh(trunkGeo, bodyM));
  // Geschlossenes Heckblech zwischen den Flossen
  addMesh(body, new THREE.BoxGeometry(0.06, 0.44, 1.20), bodyM, 1.725, 0.49, 0);
  // Kofferraumgriff, „Trabant 601 S“-Schriftzug, Kennzeichen + Chrom-Kennzeichenleuchte
  addMesh(body, new THREE.BoxGeometry(0.025, 0.022, 0.09), chromeM, 1.762, 0.635, 0);
  addMesh(body, new THREE.PlaneGeometry(0.24, 0.045), scriptBadgeM, 1.76, 0.62, -0.34, 0, Math.PI / 2, 0);
  addMesh(body, new THREE.BoxGeometry(0.012, 0.108, 0.42), plateM, 1.762, 0.49, 0);
  addMesh(body, new THREE.BoxGeometry(0.036, 0.026, 0.16), chromeM, 1.768, 0.562, 0);
  // Dünnes Auspuffendrohr hinten rechts
  addTube(body, [[1.35, 0.22, -0.44], [1.79, 0.21, -0.44]], 0.017, chromeM, 10, 10);

  // Hohe vertikale 3-Kammer-Rückleuchten bündig in den Heckflossen!
  const brake = new THREE.Group(); brake.name = 'light_brake';
  const tl = new THREE.Group(); tl.name = 'light_turn_l';
  const tr = new THREE.Group(); tr.name = 'light_turn_r';
  for (const [grp, s] of [[tl, 1], [tr, -1]]) {
    // Vorne kleine runde/ovale Blinker unter den Scheinwerfern
    addMesh(body, new THREE.CylinderGeometry(0.026, 0.028, 0.025, 14).rotateZ(Math.PI / 2), chromeM, -1.745, 0.455, s * 0.56);
    addMesh(grp, new THREE.SphereGeometry(0.024, 12, 10), amberM, -1.758, 0.455, s * 0.56);
    // Hinten schmale hohe Flossen-Rückleuchte (Chromrahmen + Blinker oben + Bremslicht Mitte/Unten)
    addMesh(body, new THREE.BoxGeometry(0.042, 0.235, 0.068), chromeM, 1.755, 0.675, s * 0.66);
    addMesh(grp, new THREE.BoxGeometry(0.028, 0.072, 0.052), amberM, 1.772, 0.742, s * 0.66);
    addMesh(brake, new THREE.BoxGeometry(0.028, 0.132, 0.052), redLensM, 1.772, 0.632, s * 0.66);
  }
  const rev = new THREE.Group(); rev.name = 'light_reverse';
  addMesh(rev, new THREE.BoxGeometry(0.024, 0.046, 0.088), stdMat(0xf8fafc, 0.12, 0.1), 1.768, 0.425, 0.44);
  body.add(brake, tl, tr, rev);

  // --- Innenraum (sauber hinter der Frontscheibe!) ---
  addMesh(body, new THREE.BoxGeometry(0.20, 0.15, 1.16), darkM, -0.45, 0.80, 0);
  addMesh(body, new THREE.CylinderGeometry(0.036, 0.036, 0.02, 16).rotateZ(Math.PI / 2), makeAnalogSpeedoMat(120), -0.345, 0.835, 0.30);
  addTube(body, [[-0.50, 0.84, 0.30], [-0.30, 0.96, 0.30]], 0.015, darkM);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.42, 0.10, 0.44), seatM, 0.18, 0.50, s * 0.30);
    addMesh(body, new THREE.BoxGeometry(0.11, 0.46, 0.42), seatM, 0.34, 0.77, s * 0.30, 0, 0, -0.15);
  }
  addMesh(body, new THREE.BoxGeometry(0.42, 0.11, 1.06), seatM, 0.86, 0.51, 0);
  addMesh(body, new THREE.BoxGeometry(0.12, 0.44, 1.04), seatM, 1.02, 0.78, 0, 0, 0, -0.14);
  root.add(body);

  // --- Öffnungsfähige gewölbte Motorhaube (bündig ohne Spalt!) ---
  const hood = new THREE.Group();
  hood.name = 'hood';
  hood.position.set(-0.70, 0.848, 0);
  const hoodShell = makeNormalShell([
    { x: -1.03, pts: [[-0.072, 0], [-0.076, 0.32], [-0.088, 0.592]] },
    { x: -0.70, pts: [[-0.018, 0], [-0.024, 0.33], [-0.042, 0.592]] },
    { x: -0.34, pts: [[0.008, 0], [0.002, 0.33], [-0.015, 0.592]] },
    { x: 0.01, pts: [[0.012, 0], [0.006, 0.33], [-0.005, 0.592]] }
  ], { longSteps: 18, thickness: 0.02 });
  hood.add(new THREE.Mesh(hoodShell, bodyM));
  // Charakteristische mittige Hauben-Chromleiste
  addTube(hood, [[-1.01, -0.064, 0], [-0.68, -0.01, 0], [-0.32, 0.016, 0], [-0.02, 0.02, 0]], 0.008, chromeM, 14, 8);
  root.add(hood);

  // --- Trabant-Zweispeichenlenkrad (exakt auf steerAxis [0.92, 0.39, 0] ausgerichtet!) ---
  const steer = new THREE.Group();
  steer.name = 'steering_wheel';
  steer.position.set(-0.30, 0.96, 0.30);
  addMesh(steer, new THREE.TorusGeometry(0.148, 0.014, 12, 28).rotateY(Math.PI / 2), darkM, 0, 0, 0, 0, 0, 0.401);
  addMesh(steer, new THREE.BoxGeometry(0.018, 0.024, 0.285), chromeM, 0, 0, 0, 0, 0, 0.401);
  addMesh(steer, new THREE.CylinderGeometry(0.032, 0.032, 0.026, 16).rotateZ(Math.PI / 2), darkM, 0, 0, 0, 0, 0, 0.401);
  root.add(steer);

  return { scene: root };
}

// ============================================================================
// 4. BIERKASTEN-MOPED / BIERKISTEN-RACER (1,36 m × 0,88 m, Radstand 1,06 m)
//    Echte 20er-Bierkiste mit Griffmulden & 16 Flaschen, 40×40-Kartrahmen,
//    Achsschenkel-Lenkung, 2T-Tuningmotor, Reso-Auspuff & breite Kart-Regenreifen!
// ============================================================================
function buildBierkastenMoped() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    id: 'bierkasten-moped',
    hasHood: false,
    isBike: false,
    wheelRadius: 0.165,
    wheelbase: 1.06,
    steerAxis: [0.92, 0.39, 0],
    exhaustTips: [[0.71, 0.425, -0.285]],
    cameras: {
      cockpitEye: [0.14, 1.04, 0],
      cockpitLook: [-11.8, 0.78, 0],
      hoodEye: [-0.26, 0.88, 0],
      hoodLook: [-12.2, 0.60, 0],
      chaseDist: 3.15,
      chaseHeight: 1.18
    },
    engineBay: { min: [-0.22, 0.14, -0.22], max: [0.36, 0.46, 0.22] }
  };

  const crateM = paintMat(0x166534, 0.42, 0.04, 0.35, 0.32); // Polypropylen-Bierkistengrün
  const crateRibM = stdMat(0x14532d, 0.5, 0.04);
  const frameM = stdMat(0x1f242d, 0.36, 0.78); // Pulverbeschichteter 40×40-Stahlrahmen
  const chromeM = stdMat(0xe8eef6, 0.08, 0.97);
  const aluM = stdMat(0xc0c8d4, 0.28, 0.88);
  const goldM = stdMat(0xd4a017, 0.24, 0.88);
  const redAnodM = paintMat(0xdc2626, 0.2, 0.72, 0.8, 0.15);
  const carbonM = stdMat(0x181b20, 0.35, 0.45);
  const heatBlueM = stdMat(0x4f6d9a, 0.22, 0.92);
  const seatM = stdMat(0x181615, 0.72, 0.08);
  const rubberM = stdMat(0x121418, 0.9, 0.03);
  const bottleM = glassMat(0x522607, 0.86);
  const lensM = makeHeadlightLensMat();
  const speedoM = makeAnalogSpeedoMat(100);

  const labelM = makeGraphicsCanvasMat(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#14532d';
    ctx.fillRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 34px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SIMSON PILS', w / 2, 48);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('20 × 0,5L • RACER', w / 2, 88);
  }, { roughness: 0.35, metalness: 0.1 });

  // 4 breite Go-Kart-Regenreifen auf goldenen Tiefbett-Kartfelgen
  root.add(makeCarWheel('wheel_fl', -0.53, 0.165, 0.365, 0.165, 0.145, { rimColor: 0xd4a017, hubcap: false, kartRim: true }));
  root.add(makeCarWheel('wheel_fr', -0.53, 0.165, -0.365, 0.165, 0.145, { rimColor: 0xd4a017, hubcap: false, kartRim: true }));
  root.add(makeCarWheel('wheel_rl', 0.53, 0.165, 0.385, 0.165, 0.17, { rimColor: 0xd4a017, hubcap: false, kartRim: true }));
  root.add(makeCarWheel('wheel_rr', 0.53, 0.165, -0.385, 0.165, 0.17, { rimColor: 0xd4a017, hubcap: false, kartRim: true }));

  const body = new THREE.Group();
  body.name = 'body';

  // --- Geschweißter 40×40-Kart-Stahlrohrrahmen + Chrom-Rammschutzbügel ---
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(1.14, 0.036, 0.036), frameM, 0.0, 0.155, s * 0.255);
    addTube(body, [[-0.53, 0.155, s * 0.255], [-0.42, 0.20, s * 0.255], [0.42, 0.20, s * 0.255], [0.53, 0.155, s * 0.255]], 0.013, frameM);
    // Gerändelte Alu-Fußrasten + Gas-/Bremspedal vorn
    addMesh(body, new THREE.CylinderGeometry(0.014, 0.014, 0.11, 12).rotateX(Math.PI / 2), aluM, -0.44, 0.18, s * 0.32);
    addMesh(body, new THREE.BoxGeometry(0.016, 0.095, 0.042), redAnodM, -0.52, 0.235, s * 0.275, 0, 0, 0.24);
  }
  addMesh(body, new THREE.BoxGeometry(0.036, 0.036, 0.56), frameM, -0.53, 0.155, 0);
  addMesh(body, new THREE.BoxGeometry(0.036, 0.036, 0.56), frameM, 0.53, 0.155, 0);
  addMesh(body, new THREE.BoxGeometry(0.034, 0.034, 0.52), frameM, 0.0, 0.155, 0);
  // Verchromter Front- & Heck-Schutzbügel
  addTube(body, [[-0.53, 0.16, -0.27], [-0.66, 0.18, -0.22], [-0.66, 0.18, 0.22], [-0.53, 0.16, 0.27]], 0.014, chromeM);
  addTube(body, [[0.53, 0.16, -0.27], [0.64, 0.19, -0.24], [0.64, 0.19, 0.24], [0.53, 0.16, 0.27]], 0.013, chromeM);

  // Vollständige Achsschenkel-Vorderachs-Lenkung mit Spurstangen & Lenkhebel
  addMesh(body, new THREE.CylinderGeometry(0.016, 0.016, 0.58, 12).rotateX(Math.PI / 2), frameM, -0.53, 0.165, 0);
  addMesh(body, new THREE.CylinderGeometry(0.013, 0.013, 0.44, 12), frameM, -0.35, 0.40, 0, 0, 0, -0.34);
  addMesh(body, new THREE.BoxGeometry(0.085, 0.018, 0.03), chromeM, -0.42, 0.19, 0);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.CylinderGeometry(0.014, 0.014, 0.075, 10), chromeM, -0.53, 0.168, s * 0.275);
    addTube(body, [[-0.43, 0.185, s * 0.015], [-0.495, 0.175, s * 0.27]], 0.0065, chromeM);
  }

  // --- Starre 25-mm-Hinterachse mit Stehlagern, gelochter Bremsscheibe, rotem Sattel & Kettenantrieb ---
  addMesh(body, new THREE.CylinderGeometry(0.014, 0.014, 0.76, 16).rotateX(Math.PI / 2), chromeM, 0.53, 0.165, 0);
  for (const s of [-1, 1]) addMesh(body, new THREE.BoxGeometry(0.055, 0.055, 0.032), aluM, 0.53, 0.165, s * 0.255);
  // Hydraulische Scheibenbremse hinten links (+Z)
  addMesh(body, new THREE.CylinderGeometry(0.105, 0.105, 0.008, 28).rotateX(Math.PI / 2), chromeM, 0.53, 0.165, 0.16);
  addMesh(body, new THREE.BoxGeometry(0.072, 0.062, 0.044), redAnodM, 0.46, 0.22, 0.16);
  // Großes goldenes CNC-Kettenrad + Antriebskette hinten rechts (-Z)
  addMesh(body, new THREE.CylinderGeometry(0.115, 0.115, 0.01, 28).rotateX(Math.PI / 2), goldM, 0.53, 0.165, -0.155);
  addTube(body, [[0.29, 0.21, -0.155], [0.53, 0.275, -0.155]], 0.007, frameM);
  addTube(body, [[0.29, 0.155, -0.155], [0.53, 0.065, -0.155]], 0.007, frameM);

  // --- Sichtbarer luftgekühlter 2T-Tuningmotor + roter Pilzluftfilter + Alu-Tank + Reso-Auspuff! ---
  addMesh(body, new THREE.BoxGeometry(0.19, 0.12, 0.17), aluM, 0.30, 0.22, -0.02);
  addMesh(body, new THREE.BoxGeometry(0.10, 0.12, 0.11), frameM, 0.39, 0.31, -0.02, 0, 0, -0.35);
  for (let fi = 0; fi < 6; fi++) {
    addMesh(body, new THREE.BoxGeometry(0.135, 0.007, 0.145), frameM, 0.375 + fi * 0.007, 0.275 + fi * 0.016, -0.02, 0, 0, -0.35);
  }
  addMesh(body, new THREE.BoxGeometry(0.135, 0.028, 0.145), aluM, 0.415, 0.37, -0.02, 0, 0, -0.35);
  // Zündkerze + roter Stecker + Vergaser + roter Sport-Pilzluftfilter
  addMesh(body, new THREE.CylinderGeometry(0.008, 0.008, 0.045, 8), redAnodM, 0.435, 0.40, -0.02, 0, 0, -0.35);
  addMesh(body, new THREE.CylinderGeometry(0.022, 0.022, 0.065, 12), aluM, 0.34, 0.33, 0.11);
  addMesh(body, new THREE.CylinderGeometry(0.036, 0.046, 0.075, 16).rotateZ(Math.PI / 2), redAnodM, 0.41, 0.34, 0.15);
  // Mini-Alu-Renntank quer am Heck
  addMesh(body, new THREE.CylinderGeometry(0.052, 0.052, 0.30, 18).rotateX(Math.PI / 2), aluM, 0.50, 0.32, 0.04);
  addMesh(body, new THREE.CylinderGeometry(0.018, 0.018, 0.022, 12), redAnodM, 0.50, 0.375, 0.12);
  // Dramatisch geschwungener Chrom-Resonanzauspuff mit Hitzeverfärbungs-Ringen & Carbon-ESD rechts (-Z, frei über Hinterrad!)
  addTube(body, [[0.43, 0.31, -0.08], [0.45, 0.27, -0.24], [0.30, 0.29, -0.285], [0.16, 0.34, -0.285]], 0.016, chromeM, 24, 12);
  // Konischer Reso-Bauch (Diffusor + Gegenkonus) mit blauen Schweißnähten
  addMesh(body, new THREE.CylinderGeometry(0.044, 0.018, 0.22, 20).rotateZ(Math.PI / 2), chromeM, 0.28, 0.375, -0.285, 0, 0, 0.14);
  addMesh(body, new THREE.TorusGeometry(0.042, 0.005, 6, 18).rotateY(Math.PI / 2), heatBlueM, 0.38, 0.39, -0.285);
  addMesh(body, new THREE.CylinderGeometry(0.016, 0.044, 0.16, 20).rotateZ(Math.PI / 2), chromeM, 0.46, 0.402, -0.285, 0, 0, 0.14);
  // Carbon-Endschalldämpfer (großzügig über dem Hinterrad!)
  addMesh(body, new THREE.CylinderGeometry(0.027, 0.027, 0.17, 16).rotateZ(Math.PI / 2), carbonM, 0.62, 0.418, -0.285, 0, 0, 0.10);
  addMesh(body, new THREE.CylinderGeometry(0.013, 0.013, 0.035, 10).rotateZ(Math.PI / 2), chromeM, 0.71, 0.426, -0.285);

  // --- Echte profilierte 20er-Bierkiste (Rippen, dicke Rahmenkanten, Griffmulden, Brauerei-Schilder!) ---
  const cX0 = -0.34, cX1 = 0.32, cLen = cX1 - cX0, cMid = (cX0 + cX1) * 0.5;
  const cY0 = 0.195, cY1 = 0.545, cH = cY1 - cY0, cMidY = (cY0 + cY1) * 0.5;
  const cW = 0.46, cHW = cW * 0.5;
  // Boden + dicker unterer & oberer Kistenrand
  addMesh(body, new THREE.BoxGeometry(cLen, 0.028, cW), crateM, cMid, cY0 + 0.014, 0);
  addMesh(body, new THREE.BoxGeometry(cLen + 0.016, 0.032, cW + 0.016), crateM, cMid, cY0 + 0.02, 0);
  for (const s of [-1, 1]) {
    // Seitenwände mit senkrechten Verstärkungsrippen
    addMesh(body, new THREE.BoxGeometry(cLen, cH, 0.026), crateM, cMid, cMidY, s * (cHW - 0.013));
    addMesh(body, new THREE.BoxGeometry(cLen + 0.016, 0.032, 0.036), crateM, cMid, cY1 - 0.012, s * (cHW - 0.01));
    for (let ri = 0; ri < 7; ri++) {
      if (ri >= 2 && ri <= 4) continue; // Glattes Logofeld mittig zwischen den geprägten Kistenrippen!
      const rx = cX0 + 0.05 + (ri / 6) * (cLen - 0.10);
      addMesh(body, new THREE.BoxGeometry(0.018, cH - 0.03, 0.014), crateRibM, rx, cMidY, s * (cHW + 0.004));
    }
    // Brauerei-Schild sauber im mittigen Logofeld zwischen den Rippen eingepasst
    addMesh(body, new THREE.PlaneGeometry(0.36, 0.19), labelM, cMid, cMidY - 0.01, s * (cHW + 0.006), 0, s > 0 ? 0 : Math.PI, 0);
  }
  // Front- & Heckwand der Bierkiste mit echten Griffmulden-Ausschnitten!
  for (const [wx, sx] of [[cX0 + 0.013, -1], [cX1 - 0.013, 1]]) {
    addMesh(body, new THREE.BoxGeometry(0.026, cH - 0.085, cW), crateM, wx, cY0 + (cH - 0.085) * 0.5, 0);
    addMesh(body, new THREE.BoxGeometry(0.034, 0.032, cW + 0.016), crateM, wx, cY1 - 0.014, 0);
    for (const s of [-1, 1]) addMesh(body, new THREE.BoxGeometry(0.028, 0.075, 0.13), crateM, wx, cY1 - 0.055, s * (cHW - 0.065));
    // Dunkle Griffloch-Umrandung + Eckpfosten
    addMesh(body, new THREE.BoxGeometry(0.012, 0.048, 0.17), crateRibM, wx + sx * 0.008, cY1 - 0.062, 0);
    for (const s of [-1, 1]) addMesh(body, new THREE.BoxGeometry(0.046, cH + 0.006, 0.046), crateRibM, wx, cMidY, s * (cHW - 0.012));
  }
  // Flaschengitter innen + 16 gedrechselte Glas-Bierflaschen (Schulter, Hals, Goldfolie & Kronkorken!)
  const bottleGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.030, 0),
    new THREE.Vector2(0.030, 0.115),
    new THREE.Vector2(0.024, 0.145),
    new THREE.Vector2(0.012, 0.175),
    new THREE.Vector2(0.011, 0.225),
    new THREE.Vector2(0.0135, 0.232),
    new THREE.Vector2(0.001, 0.234)
  ], 14);
  for (let gx = 0; gx < 5; gx++) {
    for (let gz = 0; gz < 4; gz++) {
      // Mittige 4 Fächer unter dem Sitzkissen frei lassen
      if (gx >= 1 && gx <= 3 && gz >= 1 && gz <= 2) continue;
      const bx = cX0 + 0.085 + gx * 0.122;
      const bz = -0.155 + gz * 0.103;
      addMesh(body, bottleGeo, bottleM, bx, 0.39, bz);
      addMesh(body, new THREE.CylinderGeometry(0.0122, 0.0135, 0.034, 12), goldM, bx, 0.592, bz);
      addMesh(body, new THREE.CylinderGeometry(0.014, 0.014, 0.009, 12), goldM, bx, 0.625, bz);
    }
  }
  // Gestepptes schwarzes Leder-Sitzkissen zentral auf der Bierkiste
  const padGeo = makeSymmetricLoft([
    { x: -0.22, profile: [[0.545, 0], [0.555, 0.125], [0.625, 0.13], [0.642, 0.09], [0.648, 0]] },
    { x: 0.02, profile: [[0.545, 0], [0.555, 0.14], [0.635, 0.145], [0.652, 0.10], [0.658, 0]] },
    { x: 0.24, profile: [[0.545, 0], [0.555, 0.13], [0.63, 0.135], [0.645, 0.095], [0.65, 0]] }
  ], { longSteps: 14 });
  body.add(new THREE.Mesh(padGeo, seatM));

  // Front-Chromscheinwerfer & Heck-LED-Rücklicht
  addMesh(body, new THREE.SphereGeometry(0.052, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62).rotateZ(-Math.PI / 2), chromeM, -0.455, 0.585, 0);
  const head = new THREE.Group(); head.name = 'light_head';
  addMesh(head, new THREE.CylinderGeometry(0.048, 0.048, 0.01, 18).rotateZ(Math.PI / 2), lensM, -0.482, 0.585, 0);
  body.add(head);
  const brake = new THREE.Group(); brake.name = 'light_brake';
  addMesh(brake, new THREE.BoxGeometry(0.022, 0.045, 0.17), paintMat(0xdc2626, 0.14, 0.1, 1, 0.08), 0.645, 0.20, 0);
  body.add(brake);
  root.add(body);

  // Sportlicher BMX-/Kart-Lenker mit Griffen, roten Bremshebeln & Mini-Tacho
  const steer = new THREE.Group();
  steer.name = 'steering_wheel';
  steer.position.set(-0.27, 0.62, 0);
  addTube(steer, [[0, 0.02, -0.32], [0.02, 0.12, -0.18], [0, 0.08, 0], [0.02, 0.12, 0.18], [0, 0.02, 0.32]], 0.011, chromeM, 20, 10);
  addTube(steer, [[0.015, 0.095, -0.17], [0.015, 0.095, 0.17]], 0.007, chromeM); // BMX-Querstrebe
  addMesh(steer, new THREE.CylinderGeometry(0.026, 0.024, 0.026, 16), frameM, -0.01, 0.125, 0, 0, 0, -0.35);
  addMesh(steer, new THREE.CylinderGeometry(0.023, 0.023, 0.004, 16), speedoM, -0.005, 0.139, 0, 0, 0, -0.35);
  for (const s of [-1, 1]) {
    addMesh(steer, new THREE.CylinderGeometry(0.0155, 0.0155, 0.105, 12).rotateX(Math.PI / 2), rubberM, 0.002, 0.032, s * 0.295);
    addMesh(steer, new THREE.BoxGeometry(0.01, 0.012, 0.085), redAnodM, -0.025, 0.035, s * 0.24, 0, s * 0.22, 0);
  }
  root.add(steer);

  return { scene: root };
}

// ============================================================================
// 5. MONSTERTRUCK — 1979 Ford F-250 „BIGFOOT #1“-Stil (4,82 m × 2,94 m × 2,88 m)
//    Metallic Royalblau, Chrom-Split-Grill, 8-71 Blower, echter 1979er Pickup-Aufbau,
//    hohle Ladefläche mit Fuel-Cell, Chrom-Überrollbügel + 4 KC-Lampen, 4-Link,
//    8 Twin-Coilover-Federbeine, 5-Tonnen-Planetenachsen & 66"-Terra-Tires!
// ============================================================================
function buildMonstertruck() {
  const root = new THREE.Group();
  root.userData = {
    format: 'vehicle-v1',
    id: 'monstertruck',
    hasHood: true,
    isBike: false,
    wheelRadius: 0.66,
    wheelbase: 3.00,
    hoodOpenRad: -0.78,
    steerAxis: [0.92, 0.39, 0],
    exhaustTips: [[0.66, 2.74, -0.98], [0.66, 2.74, 0.98]],
    exhaustDirs: [[0, 1, 0], [0, 1, 0]],
    cameras: {
      cockpitEye: [-0.08, 2.34, 0.42],
      cockpitLook: [-12.0, 1.98, 0.38],
      hoodEye: [-0.90, 2.26, 0],
      hoodLook: [-12.9, 1.82, 0],
      chaseDist: 8.6,
      chaseHeight: 3.2
    },
    engineBay: { min: [-2.18, 1.38, -0.58], max: [-0.96, 1.98, 0.58] }
  };

  const paintM = paintMat(0x0d4ca8, 0.16, 0.38, 1.0, 0.05); // Original Bigfoot Metallic Royal Ford Blue!
  const chromeM = stdMat(0xe8eef6, 0.08, 0.97);
  const darkM = stdMat(0x161920, 0.58, 0.42);
  const axleM = stdMat(0x232834, 0.48, 0.72);
  const coilBlueM = paintMat(0x38bdf8, 0.22, 0.45, 0.9, 0.12);
  const fuelRedM = paintMat(0xdc2626, 0.2, 0.35, 0.9, 0.1);
  const seatM = stdMat(0x991b1b, 0.68, 0.08);
  const amberM = paintMat(0xf59e0b, 0.12, 0.1, 1, 0.08);
  const redLensM = paintMat(0xdc2626, 0.14, 0.1, 1, 0.08);
  const winM = glassMat(0x121d2b, 0.48);
  const lensM = makeHeadlightLensMat();
  const plateM = makeTextCanvasMat('BIGFOOT 1', { bg: '#facc15', fg: '#111827', border: '#111827', w: 256, h: 64, font: 'bold 34px sans-serif' });

  // Original-Livery-Seitengrafik auf TRANSPARENTEM Untergrund (kein Aufkleber-Rechteck!)
  const doorGraphicM = makeGraphicsCanvasMat(512, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 14, w, 14);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 32, w, 9);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic bold 58px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BIGFOOT #1', w / 2, 96);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('ORIGINAL MONSTER 4×4', w / 2, 138);
  }, { transparent: true, roughness: 0.18, metalness: 0.25, clearcoat: 1.0 });

  const bedGraphicM = makeGraphicsCanvasMat(512, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 12, w, 12);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 28, w, 8);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TERRA FORCE', w / 2, 82);
  }, { transparent: true, roughness: 0.18, metalness: 0.25, clearcoat: 1.0 });

  // 4 kolossale 66"-Terra-Tires mit 44 V-Stollen, weißer Flankenschrift & 20-Schrauben-Beadlock-Chromfelgen!
  root.add(makeCarWheel('wheel_fl', -1.50, 0.66, 1.12, 0.66, 0.76, { rimColor: 0xdce2ea, hubcap: false, chevron: true, beadlock: true, lugs: 10, sidewallText: 'TERRA FORCE 66x43-25' }));
  root.add(makeCarWheel('wheel_fr', -1.50, 0.66, -1.12, 0.66, 0.76, { rimColor: 0xdce2ea, hubcap: false, chevron: true, beadlock: true, lugs: 10, sidewallText: 'TERRA FORCE 66x43-25' }));
  root.add(makeCarWheel('wheel_rl', 1.50, 0.66, 1.12, 0.66, 0.76, { rimColor: 0xdce2ea, hubcap: false, chevron: true, beadlock: true, lugs: 10, sidewallText: 'TERRA FORCE 66x43-25' }));
  root.add(makeCarWheel('wheel_rr', 1.50, 0.66, -1.12, 0.66, 0.76, { rimColor: 0xdce2ea, hubcap: false, chevron: true, beadlock: true, lugs: 10, sidewallText: 'TERRA FORCE 66x43-25' }));

  const body = new THREE.Group();
  body.name = 'body';

  // --- Schweres 3D-Gitterrohr- & Leiterrahmen-Chassis + 5-Tonnen-Planetenachsen + 4-Link + 8 Coilover! ---
  for (const s of [-1, 1]) {
    // Hohe Hauptrahmen-Längsträger + untere Hilfsrahmen-Wiege
    addMesh(body, new THREE.BoxGeometry(4.45, 0.14, 0.10), darkM, 0.0, 1.24, s * 0.44);
    addTube(body, [[-1.50, 1.22, s * 0.44], [-0.45, 0.90, s * 0.40], [0.45, 0.90, s * 0.40], [1.50, 1.22, s * 0.44]], 0.036, darkM);
    addTube(body, [[-0.45, 0.90, s * 0.40], [-0.45, 1.22, s * 0.44]], 0.032, darkM);
    addTube(body, [[0.45, 0.90, s * 0.40], [0.45, 1.22, s * 0.44]], 0.032, darkM);
    // Chrom-Einstiegsbügel
    addTube(body, [[-0.58, 1.22, s * 0.72], [-0.48, 0.96, s * 0.76], [0.36, 0.96, s * 0.76], [0.46, 1.22, s * 0.72]], 0.022, chromeM);
  }
  // Zentrales Verteilergetriebe + schräge Chrom-Kardanwellen zu beiden Achsen
  addMesh(body, new THREE.BoxGeometry(0.62, 0.34, 0.42), axleM, 0.0, 1.04, 0);
  addTube(body, [[-0.28, 1.02, 0], [-1.42, 0.68, 0]], 0.034, chromeM);
  addTube(body, [[0.28, 1.02, 0], [1.42, 0.68, 0]], 0.034, chromeM);

  // Beide massiven 5-Tonnen-Planetenachsen + 4-Link-Lenker + Hydraulik-Lenkzylinder + 8 Twin-Coilover!
  for (const ax of [-1.50, 1.50]) {
    addMesh(body, new THREE.CylinderGeometry(0.088, 0.088, 1.88, 20).rotateX(Math.PI / 2), axleM, ax, 0.66, 0);
    addMesh(body, new THREE.SphereGeometry(0.22, 18, 14), axleM, ax, 0.66, 0);
    addMesh(body, new THREE.SphereGeometry(0.14, 14, 10), chromeM, ax + (ax < 0 ? -0.14 : 0.14), 0.66, 0);
    // Hydraulischer Lenkzylinder parallel zur Achse
    addMesh(body, new THREE.CylinderGeometry(0.032, 0.032, 0.95, 12).rotateX(Math.PI / 2), chromeM, ax + (ax < 0 ? -0.18 : 0.18), 0.68, 0);
    for (const s of [-1, 1]) {
      // Untere & obere 4-Link-Chromstreben
      addTube(body, [[ax, 0.60, s * 0.58], [ax * 0.28, 0.90, s * 0.42]], 0.026, chromeM);
      addTube(body, [[ax, 0.74, s * 0.46], [ax * 0.28, 1.12, s * 0.42]], 0.022, chromeM);
      // 2 riesige Twin-Nitrogen-Coilover-Federbeine pro Rad (= 8 Stück gesamt!)
      for (const ox of [-0.085, 0.085]) {
        addTube(body, [[ax + ox, 0.72, s * 0.62], [ax + ox * 0.75, 1.38, s * 0.56]], 0.022, chromeM);
        addSpring(body, [ax + ox, 0.80, s * 0.61], [ax + ox * 0.8, 1.30, s * 0.57], 0.056, 0.011, 8, coilBlueM);
      }
    }
  }

  // --- Klassische 1979er Ford F-250 Pickup-Seitenflanken (extruiert mit echten trapezförmigen Radläufen!) ---
  const pickupSideGeo = makeExtrudedPanel((sh) => {
    sh.moveTo(-2.34, 1.34);
    sh.lineTo(-2.36, 1.94);
    sh.quadraticCurveTo(-2.35, 1.99, -2.26, 2.00);
    sh.lineTo(2.30, 2.00);
    sh.quadraticCurveTo(2.36, 1.99, 2.36, 1.92);
    sh.lineTo(2.36, 1.36);
    sh.lineTo(2.04, 1.36);
    // Großer trapezförmig gerundeter 1979er F-250 Radlauf hinten
    sh.lineTo(1.94, 1.72);
    sh.quadraticCurveTo(1.88, 1.78, 1.78, 1.78);
    sh.lineTo(1.22, 1.78);
    sh.quadraticCurveTo(1.12, 1.78, 1.06, 1.72);
    sh.lineTo(0.96, 1.32);
    sh.lineTo(-0.96, 1.32);
    // Großer trapezförmig gerundeter 1979er F-250 Radlauf vorn
    sh.lineTo(-1.06, 1.72);
    sh.quadraticCurveTo(-1.12, 1.78, -1.22, 1.78);
    sh.lineTo(-1.78, 1.78);
    sh.quadraticCurveTo(-1.88, 1.78, -1.94, 1.72);
    sh.lineTo(-2.04, 1.34);
    sh.lineTo(-2.34, 1.34);
  }, 0.16, { bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 4 });

  for (const s of [-1, 1]) {
    const flank = new THREE.Mesh(pickupSideGeo, paintM);
    flank.position.z = s * 0.87; // Außenkante ±0.972
    body.add(flank);
    // Durchgehende klassische 1979er Ford-Chrom-Zierleiste + Tür- & Pritschen-Grafik
    addMesh(body, new THREE.BoxGeometry(4.64, 0.032, 0.018), chromeM, 0.0, 1.84, s * 0.978);
    addMesh(body, new THREE.BoxGeometry(1.90, 0.026, 0.016), chromeM, 0.0, 1.36, s * 0.976);
    addMesh(body, new THREE.PlaneGeometry(1.48, 0.44), doorGraphicM, -0.18, 1.59, s * 0.980, 0, s > 0 ? 0 : Math.PI, 0);
    addMesh(body, new THREE.PlaneGeometry(1.38, 0.24), bedGraphicM, 1.54, 1.90, s * 0.980, 0, s > 0 ? 0 : Math.PI, 0);
    // Türgriff & vertikale Trennfuge zwischen Kabine & Ladefläche
    addMesh(body, new THREE.BoxGeometry(0.14, 0.034, 0.028), chromeM, 0.34, 1.86, s * 0.984);
    addMesh(body, new THREE.BoxGeometry(0.018, 0.66, 0.014), darkM, 0.56, 1.66, s * 0.976);
    // Dunkle Radhaus-Innenbleche
    body.add(makeWheelWellArch(-1.50, 1.24, 0.54, 0.28, darkM, s * 0.82));
    body.add(makeWheelWellArch(1.50, 1.24, 0.54, 0.28, darkM, s * 0.82));
  }

  // Kabinenboden, Spritzwand & hohle Ladefläche mit rotem Aluminium-Renntank (Fuel Cell)
  addMesh(body, new THREE.BoxGeometry(1.50, 0.06, 1.72), darkM, -0.18, 1.34, 0);
  addMesh(body, new THREE.BoxGeometry(0.08, 0.66, 1.70), darkM, -0.88, 1.66, 0);
  addMesh(body, new THREE.BoxGeometry(1.76, 0.06, 1.64), darkM, 1.44, 1.46, 0); // Ladeflächenboden
  addMesh(body, new THREE.BoxGeometry(0.08, 0.52, 1.66), paintM, 0.58, 1.72, 0); // Stirnwand Pritsche
  // Roter Aluminium-Fuel-Cell mit Chrom-Haltebändern & Einfüllstutzen in der Ladefläche
  addMesh(body, new THREE.BoxGeometry(0.56, 0.36, 0.72), fuelRedM, 1.22, 1.67, 0);
  addMesh(body, new THREE.CylinderGeometry(0.045, 0.045, 0.04, 14), chromeM, 1.22, 1.87, 0);
  for (const fz of [-0.22, 0.22]) addMesh(body, new THREE.BoxGeometry(0.58, 0.38, 0.035), chromeM, 1.22, 1.67, fz);

  // --- Klassischer 1979er Ford-Chrom-Split-Grill (hell glänzend wie im Original!), Rechteckscheinwerfer & Chromstoßstange ---
  addMesh(body, new THREE.BoxGeometry(0.11, 0.58, 1.84), chromeM, -2.36, 1.67, 0);
  addMesh(body, new THREE.BoxGeometry(0.05, 0.44, 1.08), darkM, -2.405, 1.67, 0);
  // Breite polierte Chrom-Grill-Lamellen + Mittelsteg
  for (let i = 0; i < 6; i++) {
    addMesh(body, new THREE.BoxGeometry(0.036, 0.024, 1.12), chromeM, -2.42, 1.49 + i * 0.072, 0);
  }
  addMesh(body, new THREE.BoxGeometry(0.042, 0.48, 0.052), chromeM, -2.422, 1.67, 0);
  // Versenkte eckige Scheinwerfer in hellen Chromtöpfen + gelbe Blinker darunter
  const head = new THREE.Group(); head.name = 'light_head';
  const tl = new THREE.Group(); tl.name = 'light_turn_l';
  const tr = new THREE.Group(); tr.name = 'light_turn_r';
  for (const [grp, s] of [[tl, 1], [tr, -1]]) {
    addMesh(body, new THREE.BoxGeometry(0.05, 0.24, 0.30), chromeM, -2.405, 1.73, s * 0.72);
    addMesh(head, new THREE.BoxGeometry(0.026, 0.175, 0.24), lensM, -2.428, 1.73, s * 0.72);
    addMesh(grp, new THREE.BoxGeometry(0.028, 0.074, 0.20), amberM, -2.422, 1.53, s * 0.72);
  }
  body.add(head, tl, tr);
  // Breite gerade Chrom-Stoßstangen vorn & hinten mit Abschlepp-Schäkeln
  addMesh(body, new THREE.BoxGeometry(0.14, 0.18, 1.98), chromeM, -2.46, 1.36, 0);
  addMesh(body, new THREE.BoxGeometry(0.14, 0.18, 1.98), chromeM, 2.44, 1.38, 0);
  for (const s of [-1, 1]) addMesh(body, new THREE.TorusGeometry(0.048, 0.014, 8, 14), chromeM, -2.54, 1.32, s * 0.46);
  addMesh(body, new THREE.BoxGeometry(0.016, 0.12, 0.42), plateM, -2.535, 1.36, 0);

  // --- Klassische Einzelkabine (Single Cab) mit passgenauer Trapez-Seitenscheibe, Chromrahmen & West-Coast-Spiegeln ---
  const cabSideGlassGeo = makeExtrudedPanel((sh) => {
    sh.moveTo(-0.82, 2.00);
    sh.lineTo(-0.47, 2.605);
    sh.lineTo(0.41, 2.605);
    sh.lineTo(0.41, 2.00);
    sh.lineTo(-0.82, 2.00);
  }, 0.014, { bevelSize: 0, bevelThickness: 0 });
  for (const s of [-1, 1]) {
    addTube(body, [[-0.84, 1.99, s * 0.87], [-0.48, 2.62, s * 0.76]], 0.036, paintM, 8, 8); // A-Säule
    addMesh(body, new THREE.BoxGeometry(0.16, 0.65, 0.09), paintM, 0.44, 2.31, s * 0.82); // B-Säule
    const cPivot = new THREE.Group();
    cPivot.position.set(0, 2.30, s * 0.815);
    cPivot.rotation.x = s * 0.15;
    const cg = new THREE.Mesh(cabSideGlassGeo, winM);
    cg.position.set(0, -2.30, 0);
    cPivot.add(cg);
    body.add(cPivot);
    // Chrom-Fensterrahmen + große West-Coast-Truck-Spiegel
    addTube(body, [[-0.82, 2.00, s * 0.86], [-0.48, 2.61, s * 0.77], [0.42, 2.61, s * 0.78], [0.42, 2.00, s * 0.86]], 0.012, chromeM, 16, 6);
    addTube(body, [[-0.50, 2.02, s * 0.90], [-0.52, 2.06, s * 1.14], [-0.52, 2.46, s * 1.14], [-0.46, 2.52, s * 0.82]], 0.012, chromeM);
    addMesh(body, new THREE.BoxGeometry(0.045, 0.28, 0.14), chromeM, -0.52, 2.26, s * 1.14);
  }
  addMesh(body, new THREE.BoxGeometry(0.018, 0.67, 1.56), winM, -0.66, 2.30, 0, 0, 0, -0.49);
  addMesh(body, new THREE.BoxGeometry(0.018, 0.48, 1.48), winM, 0.50, 2.32, 0);
  // Leicht gewölbtes Kabinendach + 5 bernsteinfarbene US-Dach-Positionslampen
  const cabRoof = makeNormalShell([
    { x: -0.50, pts: [[2.625, 0], [2.62, 0.45], [2.60, 0.79]] },
    { x: 0.02, pts: [[2.675, 0], [2.668, 0.46], [2.625, 0.81]] },
    { x: 0.52, pts: [[2.645, 0], [2.638, 0.45], [2.61, 0.80]] }
  ], { longSteps: 14, thickness: 0.032 });
  body.add(new THREE.Mesh(cabRoof, paintM));
  for (let i = -2; i <= 2; i++) addMesh(body, new THREE.BoxGeometry(0.06, 0.035, 0.055), amberM, -0.44, 2.645, i * 0.24);

  // Innenraum: Überrollkäfig, roter Rennsitz & Armaturenbrett
  addMesh(body, new THREE.BoxGeometry(0.32, 0.22, 1.54), darkM, -0.60, 1.96, 0);
  addMesh(body, new THREE.BoxGeometry(0.46, 0.14, 0.50), seatM, 0.06, 1.58, 0.36);
  addMesh(body, new THREE.BoxGeometry(0.14, 0.64, 0.48), seatM, 0.26, 1.94, 0.36, 0, 0, -0.14);
  addTube(body, [[-0.45, 2.54, -0.68], [0.36, 2.54, -0.68], [0.36, 1.40, -0.68]], 0.024, chromeM);
  addTube(body, [[-0.45, 2.54, 0.68], [0.36, 2.54, 0.68], [0.36, 1.40, 0.68]], 0.024, chromeM);

  // --- Verchromter 3-Rohr-Überrollbügel + 4 große KC-Offroad-Scheinwerfer + vertikale Chrom-Stacks ---
  addTube(body, [[0.72, 1.46, -0.78], [0.72, 2.74, -0.72], [0.72, 2.86, -0.50], [0.72, 2.86, 0.50], [0.72, 2.74, 0.72], [0.72, 1.46, 0.78]], 0.044, chromeM, 28, 12);
  for (const s of [-1, 1]) {
    addTube(body, [[0.72, 2.72, s * 0.68], [1.56, 1.46, s * 0.76]], 0.040, chromeM);
    // Dicke vertikale Chrom-Auspuff-Stacks mit abgeschrägtem Ende (Flammen nach +Y!)
    addMesh(body, new THREE.CylinderGeometry(0.064, 0.064, 1.24, 18), chromeM, 0.66, 2.04, s * 0.96);
    addMesh(body, new THREE.CylinderGeometry(0.068, 0.064, 0.18, 18), chromeM, 0.66, 2.68, s * 0.98, s * 0.22, 0, 0);
  }
  for (const lz of [-0.45, -0.15, 0.15, 0.45]) {
    addMesh(body, new THREE.CylinderGeometry(0.092, 0.075, 0.095, 18).rotateZ(Math.PI / 2), chromeM, 0.68, 2.97, lz);
    addMesh(body, new THREE.CylinderGeometry(0.084, 0.084, 0.014, 18).rotateZ(Math.PI / 2), lensM, 0.63, 2.97, lz);
  }

  // --- Heckklappe mit Chrom-Blende, vertikalen Ford-Rückleuchten & Rückfahrscheinwerfern ---
  addMesh(body, new THREE.BoxGeometry(0.10, 0.54, 1.72), paintM, 2.32, 1.71, 0);
  addMesh(body, new THREE.BoxGeometry(0.025, 0.16, 1.44), chromeM, 2.375, 1.74, 0);
  addMesh(body, new THREE.BoxGeometry(0.016, 0.12, 0.42), plateM, 2.40, 1.38, 0);
  const brake = new THREE.Group(); brake.name = 'light_brake';
  const rev = new THREE.Group(); rev.name = 'light_reverse';
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.036, 0.34, 0.12), chromeM, 2.365, 1.74, s * 0.85);
    addMesh(brake, new THREE.BoxGeometry(0.028, 0.22, 0.095), redLensM, 2.382, 1.79, s * 0.85);
    addMesh(rev, new THREE.BoxGeometry(0.028, 0.08, 0.095), stdMat(0xf8fafc, 0.12, 0.1), 2.382, 1.63, s * 0.85);
  }
  body.add(brake, rev);
  root.add(body);

  // --- Öffnungsfähige Motorhaube + riesiger polierter Chrom-8-71-Kompressor-Blower mit 3 roten Drosselklappen! ---
  const hood = new THREE.Group();
  hood.name = 'hood';
  hood.position.set(-0.86, 2.00, 0);
  const hoodShell = makeNormalShell([
    { x: -1.48, pts: [[-0.025, 0], [-0.018, 0.48], [-0.028, 0.84]] },
    { x: -0.74, pts: [[0.035, 0], [0.028, 0.50], [0.005, 0.84]] },
    { x: 0.02, pts: [[0.038, 0], [0.03, 0.50], [0.01, 0.84]] }
  ], { longSteps: 16, thickness: 0.028 });
  hood.add(new THREE.Mesh(hoodShell, paintM));
  // Verrippter Chrom-8-71-Blower + Zahnriemen + Triple-Butterfly-Bug-Catcher-Scoop!
  addMesh(hood, new THREE.BoxGeometry(0.46, 0.22, 0.36), chromeM, -0.72, 0.13, 0);
  for (let ri = -2; ri <= 2; ri++) addMesh(hood, new THREE.BoxGeometry(0.47, 0.014, 0.385), darkM, -0.72, 0.13 + ri * 0.036, 0);
  addMesh(hood, new THREE.CylinderGeometry(0.075, 0.075, 0.08, 18).rotateZ(Math.PI / 2), chromeM, -1.00, 0.14, 0); // Obere Riemenscheibe
  addMesh(hood, new THREE.BoxGeometry(0.05, 0.18, 0.12), darkM, -1.00, 0.04, 0); // Zahnriemen
  addMesh(hood, new THREE.BoxGeometry(0.56, 0.16, 0.42), chromeM, -0.76, 0.30, 0); // Bug-Catcher-Scoop
  addMesh(hood, new THREE.BoxGeometry(0.03, 0.115, 0.37), darkM, -1.045, 0.30, 0);
  for (const bz of [-0.115, 0, 0.115]) {
    addMesh(hood, new THREE.CylinderGeometry(0.048, 0.048, 0.012, 16).rotateZ(Math.PI / 2), fuelRedM, -1.055, 0.30, bz);
  }
  root.add(hood);

  // Lenkrad in der Kabine (exakt auf steerAxis ausgerichtet!)
  const steer = new THREE.Group();
  steer.name = 'steering_wheel';
  steer.position.set(-0.42, 2.08, 0.40);
  addMesh(steer, new THREE.TorusGeometry(0.175, 0.017, 10, 24).rotateY(Math.PI / 2), darkM, 0, 0, 0, 0, 0, 0.401);
  addMesh(steer, new THREE.BoxGeometry(0.02, 0.026, 0.33), chromeM, 0, 0, 0, 0, 0, 0.401);
  root.add(steer);

  return { scene: root };
}

export function buildProceduralVehicle(id) {
  let res = null;
  switch (id) {
    case 'simson-s51': res = buildSimsonS51(); break;
    case 'simson-schwalbe': res = buildSimsonSchwalbe(); break;
    case 'trabant-601': res = buildTrabant601(); break;
    case 'bierkasten-moped': res = buildBierkastenMoped(); break;
    case 'monstertruck': res = buildMonstertruck(); break;
    default: return null;
  }
  const scene = new THREE.Group();
  scene.add(res.scene);
  return { scene };
}
