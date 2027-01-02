// Hochdetaillierte, fotonahe prozedurale 3D-Fahrzeugmodelle (vehicle-v1-Format) nach realen Originalfotos:
//   1. Simson S51 B2-4 (1980 Billardgrün: Bananentank mit Falz, gerundeter Herzkasten, Bowdenzüge, optischer Scheinwerfer)
//   2. Simson Schwalbe KR51/2 (1983 Original: 3D-Monocoque-Panzer mit 2 geprägten Sicken, echtes steiles U-Knieblech,
//      langes hohles Frontschutzblech, eckig-konische Lampenmaske, Motortunnel, Ochsenaugen & rechter Chrom-Auspuff)
//   3. Trabant 601 Limousine (doppelt gekrümmte Karosserieflanken, gewölbte Panoramascheibe, optische Chrom-Scheinwerfer,
//      echte runde Radläufe mit Lippe, Regenrinne, Heckflossen, 13"-Stahlfelgen mit Chrom-Radkappen)
//   4. Bierkasten-Moped (profilierte 20er-Bierkiste mit 16 Glasflaschen inkl. Etikett & Füllung, 40×40-Kartrahmen,
//      Bremsleitung/Gaszug, 2T-Motor, mehrkonischer Chrom-Reso & breite DUNLOP-Kartreifen)
//   5. Monstertruck (1979 Ford F-250 „Bigfoot #1“: Dentside-Seitenmulde mit Chrom-Zierleisten, 3D-Rechteckscheinwerfer,
//      8-71 Chrom-Blower, 4-Link, 8 Twin-Coilover mit Ausgleichsbehältern, 5t-Planetenachsen & 66"-Trapezstollen-Terra-Tires)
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
  makeSculptedShell,
  makeSculptedFenderWall,
  makeOpticalHeadlight,
  makeCurvedDecal,
  makeCurvedFender,
  makeTextCanvasMat,
  makeGraphicsCanvasMat,
  makeExtrudedPanel,
  makeWheelWellArch,
  makeCarWheel,
  makeSpokedWheel
} from './vehicle-geo.js?v=20270102d';

// ============================================================================
// Hilfs-Texturen (geriffelte Streuscheibe, Analog-Tacho, Hupengitter)
// ============================================================================
function makeFlutedGlassMat() {
  return makeGraphicsCanvasMat(256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2;
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 126);
    g.addColorStop(0, 'rgba(255,255,255,0.72)');
    g.addColorStop(0.65, 'rgba(235,244,255,0.42)');
    g.addColorStop(1, 'rgba(180,200,220,0.58)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 3;
    for (let x = 18; x < w - 12; x += 14) {
      ctx.beginPath(); ctx.moveTo(x, 8); ctx.lineTo(x, h - 8); ctx.stroke();
    }
    for (let r = 34; r <= 108; r += 26) {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    }
  }, { transparent: true, roughness: 0.05, metalness: 0.12, clearcoat: 1.0 });
}

function makeAnalogSpeedoMat(maxKmh = 80) {
  return makeGraphicsCanvasMat(256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.arc(cx, cy, 114, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(cx, cy, 112, 0, Math.PI * 2); ctx.stroke();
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
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(maxKmh), cx, cy - 34);
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('km/h', cx, cy + 56);
    ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - 52, cy + 48); ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.arc(cx, cy, 12, 0, Math.PI * 2); ctx.fill();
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
    steerAxis: [0.356, 0.935, 0],
    steerRatio: 1.0,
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

  const frameM = stdMat(0x13161c, 0.32, 0.68);
  const tankM = paintMat(0x0b572e, 0.14, 0.28, 1.0, 0.04); // Tiefes glänzendes Billardgrün
  const fenderM = paintMat(0xc8d0d8, 0.2, 0.76, 0.9, 0.1); // Silbermetallic Schutzbleche
  tankM.userData.vehiclePaint = 'enamel';
  fenderM.userData.vehiclePaint = 'metallic';
  const chromeM = stdMat(0xedf2f7, 0.07, 0.98);
  const aluM = stdMat(0xbcc4ce, 0.28, 0.86);
  const darkAluM = stdMat(0x565e6a, 0.44, 0.72);
  const seatM = stdMat(0x171615, 0.74, 0.07);
  const rubberM = stdMat(0x121418, 0.9, 0.03);
  const amberM = paintMat(0xf59e0b, 0.12, 0.1, 1.0, 0.06);
  const redLensM = paintMat(0xdc2626, 0.12, 0.1, 1.0, 0.06);
  const flutedGlassM = makeFlutedGlassMat();
  const speedoM = makeAnalogSpeedoMat(80);
  const plateM = makeTextCanvasMat('DDR 51', { bg: '#f8fafc', fg: '#111827', border: '#111827', w: 192, h: 96, font: 'bold 38px sans-serif' });

  const simsonTankDecalM = makeGraphicsCanvasMat(256, 72, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'italic bold 46px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('SIMSON', w / 2, h / 2 + 2);
  }, { transparent: true, roughness: 0.18, metalness: 0.15, clearcoat: 1.0 });

  const herzkastenDecalM = makeGraphicsCanvasMat(192, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(w / 2, 48, 35, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('S 51', w / 2, 50);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('electronic', w / 2, 104);
  }, { transparent: true, roughness: 0.18, metalness: 0.15, clearcoat: 1.0 });

  root.add(makeSpokedWheel('wheel_fl', -0.605, 0.285, 0, 0.285, 0.036));
  root.add(makeSpokedWheel('wheel_rl', 0.605, 0.285, 0, 0.285, 0.039));

  const body = new THREE.Group();
  body.name = 'body';
  // Mitlenkende Vordergabel-Baugruppe (Tauchrohre, V-Streben, Schutzblech, Spritzlappen) um Vorderachse
  const frontFork = new THREE.Group();
  frontFork.name = 'caliper_fl';
  frontFork.position.set(-0.605, 0.285, 0);

  // --- Originaler S51-Zentralrohrrahmen, Motorpratzen, Obergurt, Schwinge & Federbeine ---
  addTube(body, [[-0.415, 0.835, 0], [-0.455, 0.665, 0]], 0.023, frameM);
  addTube(body, [[-0.42, 0.77, 0], [-0.08, 0.715, 0], [0.06, 0.44, 0], [0.02, 0.285, 0]], 0.019, frameM);
  addTube(body, [[0.03, 0.69, 0], [0.36, 0.69, 0], [0.69, 0.67, 0]], 0.015, frameM);
  for (const s of [-1, 1]) {
    addTube(body, [[-0.38, 0.67, s * 0.028], [-0.14, 0.285, s * 0.052], [0.04, 0.285, s * 0.052]], 0.011, frameM);
    addTube(body, [[0.055, 0.305, s * 0.074], [0.605, 0.285, s * 0.084]], 0.013, frameM);
    addTube(body, [[0.05, 0.315, s * 0.08], [0.39, 0.68, s * 0.082]], 0.01, frameM);
    // Federbeine mit Chrom-Dämpferhülsen & engen Spiral-Chromfedern
    addTube(body, [[0.56, 0.305, s * 0.098], [0.405, 0.67, s * 0.094]], 0.009, chromeM);
    addMesh(body, new THREE.CylinderGeometry(0.019, 0.019, 0.08, 16), frameM, 0.428, 0.615, s * 0.095, 0, 0, 0.40);
    addSpring(body, [0.54, 0.34, s * 0.098], [0.44, 0.59, s * 0.095], 0.022, 0.0046, 10, chromeM);
    // Telegabel (mitlenkende Alu-Tauchrohre in frontFork, 7-Rippen-Faltenbälge & Chrom-Standrohre am Rahmen)
    addTube(frontFork, [[0, 0, s * 0.074], [0.095, 0.240, s * 0.074]], 0.021, aluM);
    addTube(body, [[-0.51, 0.525, s * 0.074], [-0.39, 0.85, s * 0.074]], 0.015, chromeM);
    for (let b = 0; b < 7; b++) {
      const t = b / 6;
      addMesh(body, new THREE.TorusGeometry(0.0215, 0.0058, 6, 14).rotateX(Math.PI / 2), rubberM, -0.522 + t * 0.056, 0.492 + t * 0.14, s * 0.074, 0, 0, -0.365);
    }
    // Schutzblech-V-Streben vorn (mitlenkend, bis zum Schutzblechradius r ≈ 0.30 m geführt)
    addTube(frontFork, [[0.040, 0.095, s * 0.074], [-0.230, 0.200, s * 0.055]], 0.0045, chromeM);
    addTube(frontFork, [[0.040, 0.095, s * 0.074], [0.140, 0.260, s * 0.055]], 0.0045, chromeM);
    // Fahrer- & Soziusfußrasten
    addMesh(body, new THREE.CylinderGeometry(0.014, 0.014, 0.115, 12).rotateX(Math.PI / 2), rubberM, -0.05, 0.275, s * 0.15);
    addMesh(body, new THREE.CylinderGeometry(0.012, 0.012, 0.088, 10).rotateX(Math.PI / 2), rubberM, 0.31, 0.38, s * 0.14);
  }
  // Hauptständer + Bowdenzüge (Gas-, Kupplungs- & Vorderbremszug für echten Detailgrad!)
  for (const s of [-1, 1]) addTube(body, [[0.03, 0.27, s * 0.05], [0.16, 0.145, s * 0.08]], 0.009, aluM);
  addTube(body, [[-0.40, 0.87, -0.18], [-0.47, 0.65, -0.10], [-0.57, 0.36, -0.075]], 0.0032, rubberM, 16, 6); // Bremszug vorn
  addTube(body, [[-0.40, 0.87, 0.18], [-0.44, 0.72, 0.09], [-0.14, 0.56, 0.06]], 0.0032, rubberM, 16, 6); // Kupplungszug

  // Kettenkasten & Gummikettenschläuche rechts (-Z)
  addMesh(body, new THREE.CylinderGeometry(0.09, 0.09, 0.034, 22).rotateX(Math.PI / 2), rubberM, 0.605, 0.285, -0.074);
  addTube(body, [[0.14, 0.34, -0.068], [0.58, 0.355, -0.074]], 0.012, rubberM);
  addTube(body, [[0.14, 0.27, -0.068], [0.58, 0.215, -0.074]], 0.012, rubberM);

  // Fallback-M541-Motor (wird automatisch ausgeblendet, wenn Drive3D den animierten 3D-Simson-Motor einhängt)
  const fbEng = new THREE.Group();
  fbEng.name = 'fallback_engine';
  addMesh(fbEng, new THREE.BoxGeometry(0.24, 0.15, 0.15), aluM, -0.06, 0.35, 0);
  addMesh(fbEng, new THREE.CylinderGeometry(0.078, 0.078, 0.17, 18).rotateX(Math.PI / 2), aluM, -0.1, 0.345, 0);
  addMesh(fbEng, new THREE.CylinderGeometry(0.058, 0.058, 0.175, 16).rotateX(Math.PI / 2), aluM, 0.02, 0.35, 0);
  addMesh(fbEng, new THREE.BoxGeometry(0.085, 0.12, 0.09), aluM, -0.14, 0.47, 0, 0, 0, 0.22);
  for (let f = 0; f < 7; f++) {
    addMesh(fbEng, new THREE.BoxGeometry(0.118, 0.006, 0.128), aluM, -0.125 - f * 0.004, 0.425 + f * 0.016, 0, 0, 0, 0.22);
  }
  addMesh(fbEng, new THREE.BoxGeometry(0.122, 0.032, 0.128), aluM, -0.16, 0.545, 0, 0, 0, 0.22);
  addMesh(fbEng, new THREE.CylinderGeometry(0.022, 0.022, 0.065, 12), aluM, -0.03, 0.47, 0);
  addTube(fbEng, [[-0.02, 0.34, 0.095], [0.06, 0.41, 0.125], [0.06, 0.41, 0.175]], 0.007, chromeM);
  addTube(fbEng, [[-0.08, 0.33, 0.095], [-0.17, 0.30, 0.135]], 0.006, chromeM);
  body.add(fbEng);

  // Obere & untere Gabelbrücke + 1 zentraler Analog-Tacho (Original B2-4)
  addMesh(body, new THREE.BoxGeometry(0.065, 0.02, 0.185), aluM, -0.4, 0.84, 0, 0, 0, -0.365);
  addMesh(body, new THREE.BoxGeometry(0.065, 0.022, 0.185), aluM, -0.46, 0.68, 0, 0, 0, -0.365);
  addMesh(body, new THREE.CylinderGeometry(0.034, 0.031, 0.038, 20), frameM, -0.42, 0.892, 0, 0, 0, -0.42);
  addMesh(body, new THREE.TorusGeometry(0.034, 0.0035, 8, 20).rotateX(Math.PI / 2), chromeM, -0.42 + Math.sin(0.42) * 0.018, 0.892 + Math.cos(0.42) * 0.018, 0, 0, 0, -0.42);
  addMesh(body, new THREE.CylinderGeometry(0.031, 0.031, 0.004, 20), speedoM, -0.42 + Math.sin(0.42) * 0.019, 0.892 + Math.cos(0.42) * 0.019, 0, 0, 0, -0.42);

  // --- Originaler Bananentank mit unterem Tankfalz, Kniemulden, Chrom-Tankdeckel & Benzinhahn ---
  const tankStations = [
    { x: -0.37, profile: [[0.728, 0], [0.732, 0.062], [0.79, 0.076], [0.842, 0.045], [0.852, 0]] },
    { x: -0.275, profile: [[0.71, 0], [0.716, 0.104], [0.796, 0.122], [0.868, 0.078], [0.885, 0]] },
    { x: -0.145, profile: [[0.692, 0], [0.698, 0.095], [0.782, 0.108], [0.848, 0.072], [0.862, 0]] },
    { x: -0.02, profile: [[0.682, 0], [0.688, 0.078], [0.758, 0.088], [0.812, 0.056], [0.824, 0]] },
    { x: 0.072, profile: [[0.682, 0], [0.688, 0.054], [0.732, 0.060], [0.768, 0.035], [0.778, 0]] }
  ];
  const tankLongSteps = 32;
  const tankGeo = makeSymmetricLoft(tankStations, { longSteps: tankLongSteps });
  body.add(new THREE.Mesh(tankGeo, tankM));
  // Unterer Tank-Schweißfalz + Chrom-Tankdeckel + Benzinhahn & klarer Benzinschlauch
  for (const s of [-1, 1]) {
    addTube(body, [[-0.35, 0.728, s * 0.062], [-0.26, 0.712, s * 0.104], [-0.14, 0.694, s * 0.094], [0.06, 0.685, s * 0.054]], 0.0055, tankM, 18, 6);
  }
  addMesh(body, new THREE.CylinderGeometry(0.031, 0.033, 0.018, 22), chromeM, -0.26, 0.888, 0, 0, 0, 0.06);
  addMesh(body, new THREE.CylinderGeometry(0.011, 0.011, 0.036, 10), aluM, -0.04, 0.672, 0.042);
  addTube(body, [[-0.04, 0.655, 0.042], [-0.04, 0.56, 0.035], [-0.03, 0.49, 0.01]], 0.0035, glassMat(0xfef08a, 0.7), 12, 6);
  const tankProfileCurves = tankStations[0].profile.map((_, j) =>
    new THREE.CatmullRomCurve3(
      tankStations.map((st) => new THREE.Vector3(st.x, st.profile[j][0], st.profile[j][1])),
      false,
      'centripetal',
      0.35
    )
  );
  const tankSampled = Array.from({ length: tankLongSteps + 1 }, (_, s) =>
    tankProfileCurves.map((c) => c.getPoint(s / tankLongSteps))
  );
  const tankSurfaceZ = (x, y) => {
    const prof = tankProfileCurves.map((_, j) => {
      let s = 0;
      while (s < tankLongSteps - 1 && tankSampled[s + 1][j].x < x) s++;
      const p0 = tankSampled[s][j];
      const p1 = tankSampled[s + 1][j];
      const f = p1.x !== p0.x ? Math.max(0, Math.min(1, (x - p0.x) / (p1.x - p0.x))) : 0;
      return [p0.y + (p1.y - p0.y) * f, p0.z + (p1.z - p0.z) * f];
    });
    if (y <= prof[0][0]) return prof[0][1];
    for (let j = 0; j < prof.length - 1; j++) {
      if (y <= prof[j + 1][0]) {
        const dy = prof[j + 1][0] - prof[j][0];
        const f = dy > 1e-6 ? (y - prof[j][0]) / dy : 0;
        return prof[j][1] + (prof[j + 1][1] - prof[j][1]) * f;
      }
    }
    return prof[prof.length - 1][1];
  };
  for (const s of [-1, 1]) {
    const decalGeo = makeCurvedDecal(-0.30, -0.04, 0.745, 0.812, (x, y) => tankSurfaceZ(x, y) + 0.003, s, 16, 8);
    body.add(new THREE.Mesh(decalGeo, simsonTankDecalM));
  }

  // --- Originaler gerundeter Herzkasten (trapezförmiger geprägter Deckel + transparentes S51-Decal!) ---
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
  }, 0.165, { bevelSize: 0.018, bevelThickness: 0.020, bevelSegments: 5 });
  body.add(new THREE.Mesh(hkGeo, tankM));
  addMesh(body, new THREE.BoxGeometry(0.18, 0.16, 0.12), frameM, 0.13, 0.57, 0);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.PlaneGeometry(0.155, 0.11), herzkastenDecalM, 0.15, 0.578, s * 0.105, 0, s > 0 ? 0 : Math.PI, 0);
    addMesh(body, new THREE.CylinderGeometry(0.008, 0.008, 0.008, 10).rotateX(Math.PI / 2), chromeM, 0.065, 0.59, s * 0.106);
  }

  // --- Flache gesteppte Sitzbank + Chrom-Gepäckträger ---
  const seatGeo = makeSymmetricLoft([
    { x: 0.06, profile: [[0.70, 0], [0.71, 0.088], [0.77, 0.095], [0.795, 0.058], [0.802, 0]] },
    { x: 0.26, profile: [[0.695, 0], [0.705, 0.105], [0.778, 0.112], [0.805, 0.072], [0.812, 0]] },
    { x: 0.52, profile: [[0.695, 0], [0.705, 0.108], [0.78, 0.112], [0.805, 0.074], [0.812, 0]] },
    { x: 0.69, profile: [[0.70, 0], [0.71, 0.092], [0.77, 0.096], [0.794, 0.056], [0.802, 0]] }
  ], { longSteps: 22 });
  body.add(new THREE.Mesh(seatGeo, seatM));
  addMesh(body, new THREE.BoxGeometry(0.032, 0.115, 0.228), rubberM, 0.36, 0.755, 0);
  addTube(body, [[0.67, 0.72, -0.078], [0.87, 0.72, -0.078], [0.87, 0.72, 0.078], [0.67, 0.72, 0.078]], 0.007, chromeM);
  addTube(body, [[0.71, 0.72, -0.075], [0.72, 0.87, -0.072], [0.72, 0.87, 0.072], [0.71, 0.72, 0.075]], 0.0065, chromeM);
  for (const s of [-1, 1]) addTube(body, [[0.84, 0.71, s * 0.075], [0.67, 0.61, s * 0.06]], 0.006, chromeM);

  // --- Eng anliegende silberne Schutzbleche vorn (mitlenkend in frontFork) & hinten + schwarze Spritzlappen ---
  const fFend = new THREE.Mesh(makeCurvedFender(0.310, 0.108, 0.030, -0.08, 2.52, 34), fenderM);
  frontFork.add(fFend);
  addMesh(frontFork, new THREE.BoxGeometry(0.012, 0.088, 0.102), rubberM, 0.313, -0.070, 0, 0, 0, -0.18);
  root.add(frontFork);
  const rFend = new THREE.Mesh(makeCurvedFender(0.335, 0.116, 0.032, -0.08, 2.24, 30), fenderM);
  rFend.position.set(0.605, 0.285, 0);
  body.add(rFend);
  addMesh(body, new THREE.BoxGeometry(0.012, 0.085, 0.110), rubberM, 0.922, 0.258, 0, 0, 0, 0.18);

  // --- Authentischer langer rechter Chrom-Auspuff mit Krümmermutter, Schalldämpfer, Konus & Halteschelle ---
  addTube(body, [[-0.20, 0.45, -0.015], [-0.275, 0.35, -0.105], [-0.14, 0.245, -0.168], [0.14, 0.242, -0.175]], 0.016, chromeM, 28, 14);
  addMesh(body, new THREE.CylinderGeometry(0.036, 0.036, 0.50, 24).rotateZ(Math.PI / 2), chromeM, 0.42, 0.242, -0.175);
  addMesh(body, new THREE.CylinderGeometry(0.016, 0.036, 0.18, 24).rotateZ(Math.PI / 2), chromeM, 0.75, 0.242, -0.175);
  addMesh(body, new THREE.CylinderGeometry(0.01, 0.01, 0.05, 12).rotateZ(Math.PI / 2), darkAluM, 0.85, 0.242, -0.175);
  addMesh(body, new THREE.TorusGeometry(0.037, 0.004, 6, 18).rotateY(Math.PI / 2), chromeM, 0.54, 0.242, -0.175);
  addTube(body, [[0.54, 0.28, -0.175], [0.54, 0.39, -0.125]], 0.005, chromeM);

  // --- Echter optischer 3D-Rundscheinwerfer (eng zwischen den Gabelholmen!) ---
  addMesh(body, new THREE.SphereGeometry(0.080, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62).rotateZ(-Math.PI / 2), frameM, -0.505, 0.775, 0);
  const head = new THREE.Group();
  head.name = 'light_head';
  const s51Lamp = makeOpticalHeadlight(0.076, { bezelMat: chromeM, lensMat: flutedGlassM, depth: 0.052 });
  s51Lamp.position.set(-0.542, 0.775, 0);
  head.add(s51Lamp);
  root.add(head);

  // Rücklicht + Kennzeichenhalter + Querträger-Blinker
  addMesh(body, new THREE.CylinderGeometry(0.036, 0.042, 0.052, 18).rotateZ(Math.PI / 2), frameM, 0.895, 0.555, 0);
  const brake = new THREE.Group(); brake.name = 'light_brake';
  addMesh(brake, new THREE.CylinderGeometry(0.034, 0.034, 0.022, 18).rotateZ(Math.PI / 2), redLensM, 0.925, 0.555, 0);
  root.add(brake);
  addMesh(body, new THREE.BoxGeometry(0.008, 0.10, 0.12), plateM, 0.935, 0.425, 0, 0, 0, 0.22);

  addMesh(body, new THREE.CylinderGeometry(0.006, 0.006, 0.36, 8).rotateX(Math.PI / 2), frameM, -0.465, 0.692, 0);
  addMesh(body, new THREE.CylinderGeometry(0.006, 0.006, 0.34, 8).rotateX(Math.PI / 2), frameM, 0.865, 0.555, 0);
  const tl = new THREE.Group(); tl.name = 'light_turn_l';
  const tr = new THREE.Group(); tr.name = 'light_turn_r';
  for (const [bx, by] of [[-0.465, 0.692], [0.865, 0.555]]) {
    for (const [grp, s] of [[tl, 1], [tr, -1]]) {
      addMesh(body, new THREE.CylinderGeometry(0.029, 0.029, 0.036, 16).rotateZ(Math.PI / 2), frameM, bx, by, s * 0.185);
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
  addTube(steer, [[0.015, 0.085, 0.20], [0.02, 0.23, 0.28]], 0.0045, chromeM);
  addMesh(steer, new THREE.CylinderGeometry(0.046, 0.046, 0.014, 20).rotateZ(Math.PI / 2), frameM, 0.024, 0.235, 0.28);
  addMesh(steer, new THREE.CylinderGeometry(0.041, 0.041, 0.005, 20).rotateZ(Math.PI / 2), chromeM, 0.03, 0.235, 0.28);
  root.add(steer);

  return { scene: root };
}

// ============================================================================
// 2. SIMSON SCHWALBE KR51/2 (1983 Original, nach Originalfotos KR51.2 N & L!)
//    - Echtes steiles, U-förmig um die Beine gebogenes Knieblech mit offenem Durchstieg & Batterieklappe!
//    - Einteiliger, seidenweich doppelt gekrümmter 3D-Monocoque-Panzer mit 2 direkt in die Blechoberfläche
//      geprägten Parallel-Sicken (KEIN Kasten-Übergang!), tief über das Hinterrad gezogen!
//    - Hohles, lang gestrecktes Tropfen-Vorderradschutzblech + Vorderschwinge!
//    - Eckig-konische Lampenmaske mit schwarzem Lampenring, optischem Scheinwerfer, Hupe & Ochsenaugen!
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
    steerAxis: [0.17, 0.985, 0],
    steerRatio: 1.0,
    exhaustTips: [[0.88, 0.215, -0.185]],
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

  // Authentisches Atlantikblau / Saharabraun — wir nutzen das klassische leuchtende Saharabraun (#e28d0e) mit Spiegel-Klarlack!
  const paintM = paintMat(0xe28d0e, 0.14, 0.22, 1.0, 0.04);
  paintM.userData.vehiclePaint = 'enamel';
  const chromeM = stdMat(0xedf2f7, 0.07, 0.98);
  const aluM = stdMat(0xc0c8d2, 0.28, 0.86);
  const darkM = stdMat(0x16191f, 0.42, 0.55);
  const seatM = stdMat(0x171615, 0.76, 0.06);
  const rubberM = stdMat(0x111317, 0.9, 0.03);
  const amberM = paintMat(0xf59e0b, 0.12, 0.1, 1.0, 0.06);
  const redLensM = paintMat(0xdc2626, 0.12, 0.1, 1.0, 0.06);
  const flutedGlassM = makeFlutedGlassMat();
  const speedoM = makeAnalogSpeedoMat(60);
  const plateM = makeTextCanvasMat('KR 51', { bg: '#f8fafc', fg: '#111827', border: '#111827', w: 192, h: 96, font: 'bold 38px sans-serif' });
  const hornGrilleM = makeGraphicsCanvasMat(128, 128, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2;
    ctx.fillStyle = '#d5dde6';
    ctx.beginPath(); ctx.arc(cx, cy, 60, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(cx, cy, 56, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#1e293b';
    for (let y = 24; y <= 104; y += 14) ctx.fillRect(22, y - 3, 84, 6);
  }, { roughness: 0.22, metalness: 0.8 });
  const schwalbeScriptM = makeGraphicsCanvasMat(192, 56, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic bold 36px serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Schwalbe', w / 2, h / 2 + 2);
  }, { transparent: true, roughness: 0.16, metalness: 0.3, clearcoat: 1.0 });

  root.add(makeSpokedWheel('wheel_fl', -0.60, 0.275, 0, 0.275, 0.037));
  root.add(makeSpokedWheel('wheel_rl', 0.60, 0.275, 0, 0.275, 0.039));

  const body = new THREE.Group();
  body.name = 'body';

  // --- 1. Einteiliges, hohles, stromlinienförmiges Schwalbe-Vorderradschutzblech (mitlenkend um Vorderachse!) ---
  const frontFork = new THREE.Group();
  frontFork.name = 'caliper_fl';
  frontFork.position.set(-0.60, 0.275, 0);
  const frontFenderCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.335, 0.220, 0), // Elegant nach vorn gezogene Schwalben-Schnabelspitze (Welt: -0.935, 0.495)
    new THREE.Vector3(-0.200, 0.320, 0),
    new THREE.Vector3(-0.020, 0.355, 0), // Flacher gestreckter Scheitel über dem Vorderrad
    new THREE.Vector3(0.160, 0.305, 0),
    new THREE.Vector3(0.265, 0.180, 0),  // Frei hinter dem Reifen hinabgezogene Schürze (Welt: -0.335, 0.455; r > 0.310)
    new THREE.Vector3(0.310, -0.040, 0)  // Welt: -0.290, 0.235; r = 0.313 > 0.310
  ]);
  const frontFenderGeo = makeSculptedShell(34, 18, (u, v) => {
    const s = 2 * v - 1; // -1..+1 quer über das Schutzblech
    const as = Math.abs(s);
    const p = frontFenderCurve.getPoint(u);
    const t = frontFenderCurve.getTangent(u);
    // Breite schmal an der Spitze, weit über Gabel/Radlauf, unten sauber freilaufend über der Reifenflanke
    const halfW = (0.042 + 0.068 * Math.sin(Math.pow(u, 0.72) * Math.PI * 0.92)) * (u > 0.75 ? 1.0 - (u - 0.75) * 0.18 : 1.0);
    // Seitliche Schürzentiefe (umschließt das obere Drittel des Vorderrads tief wie im Original!)
    const skirtDrop = (0.035 + 0.115 * Math.sin(Math.pow(u, 0.85) * Math.PI * 0.88)) * (as * as);
    // Feiner Mittelgrat (Sicke) oben
    const ridge = 0.008 * Math.exp(-as * as * 26) * (1 - u * 0.5);
    // Normalenrichtung im XY-Querschnitt (nach innen zum Radzentrum hin)
    const nx = t.y, ny = -t.x; // zeigt nach unten-innen zum Rad
    const z = s * halfW;
    const x = p.x + nx * (skirtDrop - ridge);
    const y = p.y + ny * (skirtDrop - ridge);
    return [x, y, z];
  }, { thickness: 0.010, flipNormal: false });
  frontFork.add(new THREE.Mesh(frontFenderGeo, paintM));
  // Vorderschwinge + untere Federbein-Aufnahme + Chrom-Gabelschraube mitlenkend unter dem Kotflügel
  for (const s of [-1, 1]) {
    addTube(frontFork, [[0, 0, s * 0.068], [0.17, 0.020, s * 0.072]], 0.011, darkM);
    addTube(frontFork, [[0.06, 0.015, s * 0.074], [0.14, 0.225, s * 0.070]], 0.012, darkM);
    addMesh(frontFork, new THREE.CylinderGeometry(0.011, 0.011, 0.018, 12).rotateX(Math.PI / 2), chromeM, 0.14, 0.205, s * 0.106);
  }
  root.add(frontFork);

  // --- 2. ECHTES SCHWALBE-KNIEBLECH (steil, fast vertikal, U-förmig offen nach hinten um die Beine geschwungen,
  //        mit rundem Übergang ins horizontale Trittbrett — exakt wie auf Originalfoto KR51.2 N 1983!) ---
  const knieblechXFront = (u) => -0.395 + 0.135 * u + 0.012 * Math.sin(u * Math.PI);
  const knieblechGeo = makeSculptedShell(28, 30, (u, v) => {
    // u=0 oben an der Lampenmaske (y=0.71), u=1 unten am Trittbrett (y=0.235)
    // s = 2v - 1 in [-1, +1]: s=0 Frontmitte, |s|=1 hintere Außenkante der Bein-Flügel
    const s = 2 * v - 1;
    const as = Math.abs(s);
    const sign = s < 0 ? -1 : 1;

    // Vertikaler Verlauf: fast steil nach unten (nur ~10° nach hinten geneigt, parallel zum Steuerrohr!)
    const yTop = 0.705 - 0.045 * Math.pow(as, 1.6); // Oberkante fällt außen leicht ab (wie im Foto!)
    const yBot = 0.235;
    const y = yTop + (yBot - yTop) * u;

    // Front-Linie bei s=0: sauber hinter dem mitlenkenden Frontschutzblech mit freiem Lenkspalt
    const xFront = knieblechXFront(u);

    // Horizontale Breite der Knieblech-Flügel (oben am Hals 0.15 m, im Kniebereich volle 0.275 m breit!)
    const widthProfile = 0.155 + 0.125 * Math.sin(Math.pow(u, 0.65) * Math.PI * 0.72) + 0.02 * u;

    // U-förmige Krümmung nach hinten um die Beine des Fahrers!
    const angle = as * (Math.PI * 0.56);
    const z = sign * widthProfile * Math.sin(angle);
    const sweepBack = (0.135 + 0.050 * Math.sin(u * Math.PI) + 0.105 * Math.pow(Math.max(0, (u - 0.60) / 0.40), 1.8)) * (1 - Math.cos(angle));
    const x = xFront + sweepBack;
    return [x, y, z];
  }, { thickness: 0.012, flipNormal: false });
  body.add(new THREE.Mesh(knieblechGeo, paintM));

  // Schwarzes Gummi-Kederband exakt entlang der äußeren Knieblech-Kanten + Oberkante
  for (const s of [-1, 1]) {
    const edgePts = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      const y = (0.705 - 0.045) + (0.235 - (0.705 - 0.045)) * u;
      const xFront = knieblechXFront(u);
      const widthProfile = 0.155 + 0.125 * Math.sin(Math.pow(u, 0.65) * Math.PI * 0.72) + 0.02 * u;
      const angle = Math.PI * 0.56;
      const sweepBack = (0.135 + 0.050 * Math.sin(u * Math.PI) + 0.105 * Math.pow(Math.max(0, (u - 0.60) / 0.40), 1.8)) * (1 - Math.cos(angle));
      edgePts.push([xFront + sweepBack, y, s * widthProfile * Math.sin(angle)]);
    }
    addTube(body, edgePts, 0.0055, rubberM, 20, 6);
  }
  // Inneres Steuerrohr (positiver Nachlauf, passend zu steerAxis) + schwarzer Batteriefachdeckel innen im Knieblech
  addTube(body, [[-0.36, 0.86, 0], [-0.412, 0.56, 0]], 0.024, darkM);
  addMesh(body, new THREE.BoxGeometry(0.02, 0.14, 0.14), darkM, -0.330, 0.58, 0, 0, 0, -0.18);
  // Vintage „Schwalbe“-Schriftzug vorne rechts auf dem Knieblech
  addMesh(body, new THREE.PlaneGeometry(0.125, 0.036), schwalbeScriptM, -0.295, 0.56, -0.228, 0, Math.PI + 0.58, -0.10);

  // --- 3. Eckig-konische Lampenmaske (nahtlos über dem Knieblech, Superellipsen-Querschnitt!) ---
  const maskGeo = makeSculptedShell(18, 32, (u, v) => {
    // u=0 vorne (-0.515), u=1 hinten (-0.285); v umlaufend 0..2*PI
    const ang = v * Math.PI * 2;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    // Superellipse (n=3.4) ergibt exakt den ikonischen gerundet-eckigen 60er-Jahre-Querschnitt!
    const seY = Math.sign(ca) * Math.pow(Math.abs(ca), 0.58);
    const seZ = Math.sign(sa) * Math.pow(Math.abs(sa), 0.58);
    const x = -0.515 + u * 0.235;
    // Leicht nach hinten oben geneigt + leicht konisch nach vorn verjüngt
    const cy = 0.768 - u * 0.015;
    const rY = 0.125 * (0.88 + 0.16 * Math.sin(u * Math.PI * 0.72));
    const rZ = 0.108 * (0.86 + 0.20 * Math.sin(u * Math.PI * 0.78));
    return [x + seY * 0.018, cy + seY * rY, seZ * rZ];
  }, { thickness: 0.012 });
  body.add(new THREE.Mesh(maskGeo, paintM));
  // Frontplatte der Lampenmaske + schwarzer KR51/2-Lampenring + echter optischer 3D-Scheinwerfer + Hupe (bündig geneigt!)
  addMesh(body, new THREE.BoxGeometry(0.02, 0.21, 0.18), paintM, -0.506, 0.768, 0, 0, 0, -0.14);
  addMesh(body, new THREE.BoxGeometry(0.026, 0.158, 0.158), rubberM, -0.516, 0.798, 0, 0, 0, -0.12);
  const head = new THREE.Group();
  head.name = 'light_head';
  const schwLamp = makeOpticalHeadlight(0.066, { bezelMat: chromeM, lensMat: flutedGlassM, depth: 0.048 });
  schwLamp.position.set(-0.530, 0.798, 0);
  schwLamp.rotation.z = -0.12;
  head.add(schwLamp);
  root.add(head);
  // Runde verchromte Hupe direkt unter dem Scheinwerfer (bündig vor der Frontplatte)
  addMesh(body, new THREE.CylinderGeometry(0.030, 0.030, 0.012, 18).rotateZ(Math.PI / 2), hornGrilleM, -0.530, 0.678, 0, 0, 0, -0.14);

  // --- 4. Geriffelte Alu-Trittbretter + geschwungener Motortunnel mit Kederband & Rändelmutter ---
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.42, 0.014, 0.125), aluM, -0.02, 0.238, s * 0.188);
    for (let r = -2; r <= 2; r++) {
      addMesh(body, new THREE.BoxGeometry(0.39, 0.005, 0.013), rubberM, -0.02, 0.247, s * (0.188 + r * 0.022));
    }
  }
  const tunnelGeo = makeSculptedShell(22, 20, (u, v) => {
    // u=0 vorne (-0.28 im Knieblech), u=1 hinten (+0.15 am Panzer); v quer -1..+1
    const s = 2 * v - 1;
    const ang = s * (Math.PI * 0.5);
    const x = -0.27 + u * 0.42;
    const halfW = 0.105 + 0.022 * u;
    const archH = 0.205 + 0.048 * Math.pow(u, 0.8) + 0.035 * Math.pow(1 - u, 2.2); // steigt vorn leicht ins Knieblech an!
    const yBot = 0.242 + 0.024 * Math.sin(u * Math.PI); // leichter Ausschnitt über Trittbrett
    const z = halfW * Math.sin(ang);
    const y = yBot + archH * Math.cos(ang);
    return [x, y, z];
  }, { thickness: 0.010 });
  body.add(new THREE.Mesh(tunnelGeo, paintM));
  addMesh(body, new THREE.CylinderGeometry(0.015, 0.013, 0.018, 12), chromeM, -0.03, 0.488, 0);
  // Kickstarter & Schaltwippe links (+Z), Fußbremse rechts (-Z), Alu-Hauptständer
  addTube(body, [[-0.02, 0.29, 0.125], [0.06, 0.36, 0.165], [0.06, 0.36, 0.21]], 0.0065, chromeM);
  addTube(body, [[-0.08, 0.27, 0.125], [-0.18, 0.26, 0.165]], 0.006, chromeM);
  for (const s of [-1, 1]) addTube(body, [[0.08, 0.23, s * 0.06], [0.17, 0.105, s * 0.085]], 0.009, aluM);

  // --- 5. EINTEILIGER, SEIDENWEICH DOPPELT GEKRÜMMTER 3D-MONOCOQUE-PANZER
  //        MIT 2 DIREKT IN DIE BLECHOBERFLÄCHE GEPRÄGTEN PARALLEL-SICKEN (exakt nach KR51.2 N 1983!) ---
  // Profil-Kurve der oberen Rückenlinie (Sitzbank-Unterkante -> großer runder Fastback-Heckbogen bis y=0.285!)
  const panzerSpine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.145, 0.668, 0),
    new THREE.Vector3(0.38, 0.678, 0),
    new THREE.Vector3(0.64, 0.675, 0),
    new THREE.Vector3(0.83, 0.625, 0),
    new THREE.Vector3(0.945, 0.495, 0),
    new THREE.Vector3(0.978, 0.325, 0)
  ]);
  const panzerGeo = makeSculptedShell(46, 36, (u, v) => {
    // u=0 vorne (Durchstieg), u=1 ganz hinten am runden Heckabschluss
    // v=0 linke Unterkante, v=0.5 Oberseite Mitte, v=1 rechte Unterkante
    const s = 2 * v - 1; // -1..+1
    const as = Math.abs(s);
    const sign = s < 0 ? -1 : 1;

    const topP = panzerSpine.getPoint(u);
    // Vordere Kante (u=0) schwingt unten leicht nach vorn ins Trittbrett (+0.08)
    const xFrontShift = (1 - u) * (1 - u) * (-0.065) * Math.pow(as, 1.4);
    // Hintere Kante schwingt weich rund nach hinten
    const x = topP.x + xFrontShift;

    // Authentische tiefe Unterkante (umschließt obere ~62 % des Hinterrads wie im Foto KR51.2 N 1983!)
    // Leichter flacher Bogen über der Hinterachse (x=0.60, Höhe y=0.275 -> Bogen bis 0.345),
    // seitlich steht das Blech bei z=±0.175 weit außerhalb des Reifens (z=±0.039) -> 0 % Clipping!
    const axleDist = Math.abs(x - 0.60);
    const archLift = axleDist < 0.28 ? 0.062 * Math.cos((axleDist / 0.28) * (Math.PI / 2)) : 0;
    const yBot = 0.272 + archLift;
    const yTop = topP.y;

    // Kontinuierlich gerundete Monocoque-Schulter (Superellipse-Übergang von flachem Deck zu konvexer Flanke!)
    // as in [0, 0.34]: flaches leicht gewölbtes Deck unter Sitzbank
    // as in [0.34, 1.0]: weich gerundete Schulter + sanft bauchige Seitenflanke bis yBot
    const widthEnvelope = 0.178 * Math.pow(Math.sin(Math.min(1, 0.28 + u * 0.72) * Math.PI * 0.86), 0.35) * (u > 0.82 ? 1.0 - Math.pow((u - 0.82) / 0.18, 1.8) * 0.38 : 1.0);
    let y, zAbs;
    if (as < 0.30) {
      const k = as / 0.30;
      zAbs = widthEnvelope * 0.74 * k;
      y = yTop - 0.016 * k * k;
    } else {
      const k = (as - 0.30) / 0.70; // 0 an Schulter -> 1 an Unterkante
      const shoulder = Math.sin(k * Math.PI * 0.5);
      // Sanfter konvexer Bauch auf halber Flankenhöhe
      const belly = 1.0 + 0.08 * Math.sin(k * Math.PI);
      zAbs = widthEnvelope * (0.74 + 0.26 * Math.pow(shoulder, 0.55)) * belly;
      y = (yTop - 0.016) - (yTop - 0.016 - yBot) * Math.pow(k, 1.08);
    }

    // ZWEI DIREKT IN DIE BLECHOBERFLÄCHE GEPRÄGTE PARALLEL-SICKEN (wie im Originalfoto KR51.2 N 1983!)
    if (as > 0.42 && u > 0.10 && u < 0.88) {
      const uFade = Math.min(1, (u - 0.10) / 0.07) * Math.min(1, (0.88 - u) / 0.08);
      // Obere gebogene Sicke folgt der Schulterlinie (~y = 0.575 abfallend zum Heck)
      const yBead1 = 0.575 - Math.max(0, u - 0.55) * 0.30;
      const d1 = (y - yBead1) / 0.015;
      // Untere parallele Sicke (~y = 0.455 abfallend zum Heck)
      const yBead2 = 0.455 - Math.max(0, u - 0.55) * 0.26;
      const d2 = (y - yBead2) / 0.015;
      const emboss = (Math.exp(-d1 * d1) + Math.exp(-d2 * d2)) * 0.011 * uFade;
      zAbs += emboss;
    }

    return [x, y, sign * zAbs];
  }, { thickness: 0.012, flipNormal: false });
  body.add(new THREE.Mesh(panzerGeo, paintM));

  // Schwarzes Kederband entlang der vorderen Panzer-Kante + dunkles inneres Hinterrad-Radhaus
  const panzerFrontKeder = [];
  for (let i = 0; i <= 20; i++) {
    const s = (i / 20) * 2 - 1;
    const as = Math.abs(s);
    const y = 0.668 - 0.395 * Math.pow(as, 1.35);
    const x = 0.145 - 0.065 * Math.pow(as, 1.4);
    const z = Math.sign(s) * 0.145 * Math.sin(as * Math.PI * 0.5);
    panzerFrontKeder.push([x, y, z]);
  }
  addTube(body, panzerFrontKeder, 0.0055, rubberM, 24, 6);
  body.add(makeWheelWellArch(0.60, 0.275, 0.298, 0.22, darkM, 0));

  // Sozius-Fußrasten & Stoßdämpfer-Befestigungsschrauben am unteren Panzer
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.CylinderGeometry(0.012, 0.012, 0.085, 10).rotateX(Math.PI / 2), rubberM, 0.43, 0.315, s * 0.205);
  }

  // --- Flache gesteppte schwarze Zweier-Sitzbank + verchromter Gepäckträger mit Gummiband ---
  const seatGeo = makeSymmetricLoft([
    { x: 0.14, profile: [[0.672, 0], [0.68, 0.105], [0.745, 0.112], [0.768, 0.082], [0.774, 0]] },
    { x: 0.38, profile: [[0.678, 0], [0.686, 0.122], [0.755, 0.128], [0.778, 0.092], [0.785, 0]] },
    { x: 0.66, profile: [[0.678, 0], [0.686, 0.118], [0.752, 0.124], [0.774, 0.088], [0.78, 0]] },
    { x: 0.74, profile: [[0.675, 0], [0.682, 0.095], [0.735, 0.100], [0.758, 0.066], [0.764, 0]] }
  ], { longSteps: 22 });
  body.add(new THREE.Mesh(seatGeo, seatM));
  addMesh(body, new THREE.BoxGeometry(0.03, 0.105, 0.260), rubberM, 0.44, 0.73, 0);
  // Verchromter Gepäckträger schräg auf dem Heckbogen (wie auf KR51.2 N 1983!)
  addTube(body, [[0.73, 0.675, -0.09], [0.955, 0.56, -0.088], [0.955, 0.56, 0.088], [0.73, 0.675, 0.09]], 0.007, chromeM);
  addTube(body, [[0.75, 0.675, -0.082], [0.76, 0.77, -0.078], [0.76, 0.77, 0.078], [0.75, 0.675, 0.082]], 0.006, chromeM);

  // --- KR51/2-spezifischer langer rechter Chrom-Zigarrenauspuff (-Z) mit Halteschelle ---
  addTube(body, [[-0.14, 0.30, -0.08], [-0.18, 0.215, -0.18], [0.12, 0.215, -0.185]], 0.015, chromeM, 20, 12);
  addMesh(body, new THREE.CylinderGeometry(0.036, 0.036, 0.52, 24).rotateZ(Math.PI / 2), chromeM, 0.42, 0.215, -0.185);
  addMesh(body, new THREE.CylinderGeometry(0.015, 0.036, 0.20, 24).rotateZ(Math.PI / 2), chromeM, 0.77, 0.215, -0.185);
  addMesh(body, new THREE.CylinderGeometry(0.01, 0.01, 0.045, 10).rotateZ(Math.PI / 2), darkM, 0.88, 0.215, -0.185);
  addTube(body, [[0.43, 0.25, -0.185], [0.43, 0.315, -0.175]], 0.0055, chromeM);

  // --- Großes rundes KR51/2-Rücklicht tief am Heckbogen + Kennzeichen ---
  addMesh(body, new THREE.CylinderGeometry(0.045, 0.050, 0.055, 22).rotateZ(Math.PI / 2), darkM, 0.965, 0.465, 0);
  const brake = new THREE.Group(); brake.name = 'light_brake';
  addMesh(brake, new THREE.CylinderGeometry(0.042, 0.042, 0.026, 22).rotateZ(Math.PI / 2), redLensM, 0.992, 0.465, 0);
  root.add(brake);
  addMesh(body, new THREE.BoxGeometry(0.008, 0.095, 0.118), plateM, 0.992, 0.355, 0, 0, 0, 0.12);
  root.add(body);

  // --- Originales Lenkerblech mit Rundtacho, Parklicht, Griffen, Ochsenaugen-Blinkern & Chromspiegel ---
  const steer = new THREE.Group();
  steer.name = 'steering_wheel';
  steer.position.set(-0.36, 0.895, 0);
  const cowlCover = makeSymmetricLoft([
    { x: -0.085, profile: [[0, 0], [0.005, 0.088], [0.036, 0.092], [0.044, 0]] },
    { x: 0.0, profile: [[0.005, 0], [0.01, 0.132], [0.052, 0.128], [0.064, 0]] },
    { x: 0.08, profile: [[0.01, 0], [0.015, 0.102], [0.044, 0.095], [0.052, 0]] }
  ], { longSteps: 14 });
  steer.add(new THREE.Mesh(cowlCover, paintM));
  addMesh(steer, new THREE.CylinderGeometry(0.030, 0.030, 0.012, 20), chromeM, 0.008, 0.062, 0, 0, 0, -0.25);
  addMesh(steer, new THREE.CylinderGeometry(0.027, 0.027, 0.004, 20), speedoM, 0.010, 0.069, 0, 0, 0, -0.25);
  addMesh(steer, new THREE.CylinderGeometry(0.011, 0.013, 0.022, 12), chromeM, -0.044, 0.058, 0);
  addTube(steer, [[0.02, 0.03, -0.30], [0.01, 0.032, 0], [0.02, 0.03, 0.30]], 0.012, chromeM, 16, 10);
  const tl = new THREE.Group(); tl.name = 'light_turn_l';
  const tr = new THREE.Group(); tr.name = 'light_turn_r';
  for (const [grp, s] of [[tl, 1], [tr, -1]]) {
    addMesh(steer, new THREE.CylinderGeometry(0.016, 0.016, 0.11, 12).rotateX(Math.PI / 2), rubberM, 0.018, 0.03, s * 0.245);
    addMesh(steer, new THREE.BoxGeometry(0.01, 0.012, 0.09), aluM, -0.012, 0.03, s * 0.21, 0, s * 0.2, 0);
    addMesh(steer, new THREE.CylinderGeometry(0.017, 0.017, 0.018, 14).rotateX(Math.PI / 2), chromeM, 0.018, 0.03, s * 0.308);
    addMesh(grp, new THREE.SphereGeometry(0.023, 14, 10).scale(0.85, 0.85, 1.3), amberM, 0.018, 0.03, s * 0.335);
  }
  steer.add(tl, tr);
  addTube(steer, [[0.015, 0.042, 0.175], [0.025, 0.205, 0.255]], 0.0045, chromeM);
  addMesh(steer, new THREE.CylinderGeometry(0.045, 0.045, 0.012, 20).rotateZ(Math.PI / 2), chromeM, 0.028, 0.21, 0.255);
  root.add(steer);

  return { scene: root };
}

// ============================================================================
// 3. TRABANT 601 LIMOUSINE (1985 Original, 3,55 m × 1,51 m × 1,44 m, Radstand 2,02 m)
//    - Doppelt gekrümmte 3D-Karosserieflanken (makeSculptedFenderWall: Türbauch, Schweller-Einzug,
//      Schulterrundung, Radlauf-Lippen & Heckflossen — KEINE flachen Bretter!)
//    - Leicht gewölbte Panoramascheibe, echte optische 3D-Scheinwerfer in leicht schrägen Chromringen,
//      Lamellen-Grill mit Sachsenring-„S“, Regenrinne, vertikale 3-Kammer-Rückleuchten & 13"-Felgen!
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

  const bodyM = paintMat(0xece7d4, 0.16, 0.12, 1.0, 0.05); // Papyrusweiß Klarlack
  const roofM = paintMat(0x6fb1d2, 0.15, 0.16, 1.0, 0.04); // Gletscherblau Zweifarbdach
  bodyM.userData.vehiclePaint = roofM.userData.vehiclePaint = 'enamel';
  const chromeM = stdMat(0xedf2f7, 0.07, 0.98);
  const darkM = stdMat(0x181b21, 0.65, 0.22);
  const rubberM = stdMat(0x121418, 0.88, 0.04);
  const seatM = stdMat(0x6b4428, 0.74, 0.06);
  const winM = glassMat(0x182634, 0.44);
  const amberM = paintMat(0xf59e0b, 0.12, 0.1, 1.0, 0.06);
  const redLensM = paintMat(0xdc2626, 0.12, 0.1, 1.0, 0.06);
  const flutedGlassM = makeFlutedGlassMat();
  const plateM = makeTextCanvasMat('IA 60-12', { bg: '#f8fafc', fg: '#111827', border: '#111827', w: 256, h: 64, font: 'bold 38px sans-serif' });
  const scriptBadgeM = makeGraphicsCanvasMat(256, 48, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#334155';
    ctx.font = 'italic bold 28px serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Trabant 601 S', w / 2, h / 2 + 1);
  }, { transparent: true, roughness: 0.2, metalness: 0.35 });

  root.add(makeCarWheel('wheel_fl', -1.01, 0.285, 0.635, 0.285, 0.155, { rimColor: 0xd0d6de, trabantRim: true }));
  root.add(makeCarWheel('wheel_fr', -1.01, 0.285, -0.635, 0.285, 0.155, { rimColor: 0xd0d6de, trabantRim: true }));
  root.add(makeCarWheel('wheel_rl', 1.01, 0.285, 0.645, 0.285, 0.155, { rimColor: 0xd0d6de, trabantRim: true }));
  root.add(makeCarWheel('wheel_rr', 1.01, 0.285, -0.645, 0.285, 0.155, { rimColor: 0xd0d6de, trabantRim: true }));

  const body = new THREE.Group();
  body.name = 'body';

  // --- Doppelt gekrümmte 3D-Seitenflanken (makeSculptedFenderWall mit Türbauch, Schulterrundung,
  //     Radlauf-Wulst, echten kreisrunden Radläufen & ansteigenden Heckflossen!) ---
  const yBotTrabi = (x) => {
    let yb = x < -1.35 || x > 1.35 ? 0.282 : 0.262;
    for (const ax of [-1.01, 1.01]) {
      const dx = x - ax;
      if (Math.abs(dx) < 0.335) yb = Math.max(yb, 0.285 + Math.sqrt(0.335 * 0.335 - dx * dx));
    }
    return yb;
  };
  const yTopTrabi = (x) => {
    if (x < -1.65) return 0.802 + ((x + 1.74) / 0.09) * 0.015;
    if (x < -0.70) return 0.817 + ((x + 1.65) / 0.95) * 0.032;
    if (x < 1.20) return 0.849 - ((x + 0.70) / 1.90) * 0.007;
    return 0.842 + ((x - 1.20) / 0.55) * 0.032; // Charakteristische ansteigende Trabant-Heckflosse!
  };
  const zOutTrabi = (x, y, v) => {
    // Sanfter horizontaler Plan-Taper vorn & hinten (echte 3D-Rundung der Ecken!)
    const frontTaper = x < -1.30 ? 0.038 * Math.pow((-1.30 - x) / 0.45, 1.8) : 0;
    const rearTaper = x > 1.30 ? 0.035 * Math.pow((x - 1.30) / 0.46, 1.8) : 0;
    // Vertikaler Querschnitt: Schweller zieht unten nach innen, konvexer Türbauch bei y=0.56,
    // markante Gürtellinien-Sicke bei y=0.77, sanfte Schulterrundung nach oben innen!
    const yn = Math.max(0, Math.min(1, (y - 0.26) / 0.60));
    const belly = 0.026 * Math.sin(yn * Math.PI);
    const rockerTuck = -0.036 * Math.pow(Math.max(0, 1 - yn * 3.2), 1.8);
    const shoulderRoll = -0.042 * Math.pow(Math.max(0, (yn - 0.80) / 0.20), 1.7);
    const crease = 0.008 * Math.exp(-Math.pow((y - 0.785) / 0.022, 2));
    // Dezente ausgestellte Radlauf-Lippe um beide Radhäuser
    let flare = 0;
    for (const ax of [-1.01, 1.01]) {
      const dist = Math.hypot(x - ax, y - 0.285);
      if (dist > 0.32 && dist < 0.39) flare = Math.max(flare, 0.014 * Math.sin(((dist - 0.32) / 0.07) * Math.PI));
    }
    return 0.735 + belly + rockerTuck + shoulderRoll + crease + flare - frontTaper - rearTaper;
  };
  const zInTrabi = (x, y, v) => (v > 0.88 ? 0.578 : 0.572);

  for (const s of [-1, 1]) {
    body.add(new THREE.Mesh(makeSculptedFenderWall({
      xMin: -1.74, xMax: 1.755, xSteps: 96, ySteps: 14, side: s,
      yBottomFn: yBotTrabi, yTopFn: yTopTrabi, zOuterFn: zOutTrabi, zInnerFn: zInTrabi
    }), bodyM));
    // Dunkle innere Radhäuser vorn & hinten
    body.add(makeWheelWellArch(-1.01, 0.285, 0.342, 0.25, rubberM, s * 0.62));
    body.add(makeWheelWellArch(1.01, 0.285, 0.342, 0.25, rubberM, s * 0.62));
    // Durchgehende Aluminium-Zierleiste folgt der gekrümmten Außenkontur!
    const trimPts = [];
    for (let i = 0; i <= 24; i++) {
      const x = -1.66 + (i / 24) * 3.38;
      trimPts.push([x, 0.785, s * (zOutTrabi(x, 0.785, 0.88) + 0.005)]);
    }
    addTube(body, trimPts, 0.0085, chromeM, 30, 8);
    // Untere Chrom-Schwellerleiste + Türgriff + feine vertikale Türfugen
    addMesh(body, new THREE.BoxGeometry(1.30, 0.018, 0.014), chromeM, 0.0, 0.278, s * 0.715);
    addMesh(body, new THREE.BoxGeometry(0.115, 0.02, 0.024), chromeM, 0.30, 0.738, s * (zOutTrabi(0.30, 0.738, 0.8) + 0.012));
    addTube(body, [[-0.58, 0.28, s * 0.728], [-0.58, 0.56, s * 0.764], [-0.58, 0.82, s * 0.735]], 0.0038, darkM, 10, 6);
    addTube(body, [[0.44, 0.28, s * 0.728], [0.44, 0.56, s * 0.764], [0.44, 0.82, s * 0.735]], 0.0038, darkM, 10, 6);
  }

  // Unterboden, offener Motorraum & Spritzwand (vorn verjüngt für volle Lenkfreiheit)
  addMesh(body, new THREE.BoxGeometry(2.54, 0.055, 0.90), darkM, 0.44, 0.265, 0);
  addMesh(body, new THREE.BoxGeometry(0.92, 0.035, 0.90), darkM, -1.24, 0.265, 0);
  addMesh(body, new THREE.BoxGeometry(0.06, 0.56, 0.96), darkM, -0.66, 0.56, 0);

  // --- Authentische sanft nach vorn gewölbte Frontmaske + Lamellen-Grill + Sachsenring-„S“ + echte optische 3D-Scheinwerfer! ---
  const frontValanceGeo = makeSculptedShell(6, 16, (u, v) => {
    const s = 2 * v - 1;
    const y = 0.28 + u * 0.23;
    const x = -1.72 - 0.032 * (1 - s * s);
    return [x, y, s * 0.61];
  }, { thickness: 0.024 });
  body.add(new THREE.Mesh(frontValanceGeo, bodyM));
  const frontHeaderGeo = makeSculptedShell(6, 16, (u, v) => {
    const s = 2 * v - 1;
    const y = 0.725 + u * 0.082;
    const x = -1.72 - 0.032 * (1 - s * s) + u * 0.025;
    return [x, y, s * 0.61];
  }, { thickness: 0.024 });
  body.add(new THREE.Mesh(frontHeaderGeo, bodyM));
  // Zurückgesetzter dunkler Horizontal-Grill mit hellem Alu-Rahmen & Sachsenring-„S“
  const brightAluM = stdMat(0xf1f5f9, 0.15, 0.78);
  addMesh(body, new THREE.BoxGeometry(0.06, 0.225, 0.88), darkM, -1.715, 0.612, 0);
  addMesh(body, new THREE.BoxGeometry(0.016, 0.24, 0.91), brightAluM, -1.742, 0.612, 0);
  addMesh(body, new THREE.BoxGeometry(0.02, 0.212, 0.875), darkM, -1.745, 0.612, 0);
  for (let i = 0; i < 6; i++) addMesh(body, new THREE.BoxGeometry(0.018, 0.009, 0.86), brightAluM, -1.752, 0.528 + i * 0.034, 0);
  addMesh(body, new THREE.TorusGeometry(0.044, 0.0075, 8, 22).rotateY(Math.PI / 2), brightAluM, -1.762, 0.612, 0);
  addMesh(body, new THREE.BoxGeometry(0.012, 0.056, 0.014), brightAluM, -1.762, 0.612, 0, 0.42, 0, 0);

  // Runde Scheinwerfer-Töpfe leicht schräg nach hinten gekippt (wie auf Foto step_14_shot_1!) + optische 3D-Scheinwerfer!
  const head = new THREE.Group(); head.name = 'light_head';
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.CylinderGeometry(0.102, 0.112, 0.13, 24).rotateZ(Math.PI / 2), bodyM, -1.71, 0.652, s * 0.578);
    const lamp = makeOpticalHeadlight(0.092, { bezelMat: chromeM, lensMat: flutedGlassM, depth: 0.055 });
    lamp.position.set(-1.772, 0.652, s * 0.578);
    lamp.rotation.z = 0.14; // Authentische leichte Schrägstellung der Trabant-Lampenringe!
    head.add(lamp);
  }
  root.add(head);

  // Schlanke Chrom-Stoßstangen vorn & hinten mit schwarzen Endkappen & Hörnern
  addTube(body, [[-1.56, 0.34, -0.74], [-1.77, 0.34, -0.69], [-1.83, 0.34, -0.44], [-1.83, 0.34, 0.44], [-1.77, 0.34, 0.69], [-1.56, 0.34, 0.74]], 0.030, chromeM, 28, 12);
  addTube(body, [[1.58, 0.34, -0.74], [1.79, 0.34, -0.69], [1.84, 0.34, -0.44], [1.84, 0.34, 0.44], [1.79, 0.34, 0.69], [1.58, 0.34, 0.74]], 0.030, chromeM, 28, 12);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.12, 0.068, 0.042), rubberM, -1.66, 0.34, s * 0.735);
    addMesh(body, new THREE.BoxGeometry(0.12, 0.068, 0.042), rubberM, 1.68, 0.34, s * 0.735);
    addMesh(body, new THREE.BoxGeometry(0.045, 0.125, 0.046), rubberM, -1.84, 0.355, s * 0.39);
    addMesh(body, new THREE.BoxGeometry(0.045, 0.125, 0.046), rubberM, 1.85, 0.355, s * 0.39);
  }
  addMesh(body, new THREE.BoxGeometry(0.012, 0.105, 0.42), plateM, -1.78, 0.39, 0);

  // --- Windlauf, dünne Säulen, GEWÖLBTE Panoramascheiben & kissenförmiges Duroplast-Dach mit Chrom-Regenrinne ---
  addMesh(body, new THREE.BoxGeometry(0.16, 0.055, 1.20), bodyM, -0.65, 0.835, 0);
  addMesh(body, new THREE.BoxGeometry(0.05, 0.012, 0.72), darkM, -0.66, 0.865, 0);
  const trabiSideGlassGeo = makeExtrudedPanel((sh) => {
    sh.moveTo(-0.575, 0.855);
    sh.lineTo(-0.345, 1.375);
    sh.lineTo(0.965, 1.375);
    sh.lineTo(1.145, 0.855);
    sh.lineTo(-0.575, 0.855);
  }, 0.01, { bevelSize: 0, bevelThickness: 0 });
  for (const s of [-1, 1]) {
    addTube(body, [[-0.59, 0.84, s * 0.65], [-0.34, 1.38, s * 0.56]], 0.021, bodyM, 8, 8);
    addTube(body, [[0.42, 0.84, s * 0.655], [0.40, 1.39, s * 0.565]], 0.019, bodyM, 6, 8);
    addTube(body, [[1.16, 0.84, s * 0.645], [0.97, 1.38, s * 0.56]], 0.035, bodyM, 8, 8);
    addMesh(body, new THREE.BoxGeometry(0.09, 0.016, 0.018), chromeM, 1.12, 0.855, s * 0.655);
    const pivot = new THREE.Group();
    pivot.position.set(0, 1.11, s * 0.605);
    pivot.rotation.x = -s * 0.162;
    const sg = new THREE.Mesh(trabiSideGlassGeo, winM);
    sg.position.set(0, -1.11, 0);
    pivot.add(sg);
    body.add(pivot);
    addMesh(body, new THREE.BoxGeometry(0.014, 0.49, 0.018), chromeM, -0.26, 1.11, s * 0.606, -s * 0.16, 0, 0);
    addTube(body, [[-0.58, 0.855, s * 0.655], [1.14, 0.855, s * 0.65]], 0.01, rubberM, 8, 6);
    addTube(body, [[-0.35, 1.375, s * 0.565], [0.97, 1.375, s * 0.565]], 0.01, rubberM, 8, 6);
  }
  // Leicht nach vorn gewölbte Frontscheibe + gewölbte Heckscheibe!
  const wsGeo = makeSculptedShell(10, 18, (u, v) => {
    const s = 2 * v - 1;
    const y = 0.85 + u * 0.525;
    const hw = 0.635 - u * 0.085;
    const xBase = -0.585 + u * 0.24;
    const curveBow = -0.042 * (1 - s * s);
    return [xBase + curveBow, y, s * hw];
  }, { thickness: 0.01 });
  body.add(new THREE.Mesh(wsGeo, winM));
  const rwGeo = makeSculptedShell(10, 18, (u, v) => {
    const s = 2 * v - 1;
    const y = 0.85 + u * 0.525;
    const hw = 0.625 - u * 0.075;
    const xBase = 1.155 - u * 0.185;
    const curveBow = 0.032 * (1 - s * s);
    return [xBase + curveBow, y, s * hw];
  }, { thickness: 0.01, flipNormal: true });
  body.add(new THREE.Mesh(rwGeo, winM));
  // Scheibengummis vorn & hinten
  addTube(body, [[-0.585, 0.85, -0.63], [-0.625, 0.85, 0], [-0.585, 0.85, 0.63]], 0.012, rubberM, 14, 6);
  addTube(body, [[-0.345, 1.372, -0.55], [-0.385, 1.372, 0], [-0.345, 1.372, 0.55]], 0.012, rubberM, 14, 6);
  addTube(body, [[1.155, 0.85, -0.62], [1.185, 0.85, 0], [1.155, 0.85, 0.62]], 0.012, rubberM, 14, 6);
  addTube(body, [[0.97, 1.372, -0.55], [1.00, 1.372, 0], [0.97, 1.372, 0.55]], 0.012, rubberM, 14, 6);

  // Kissenförmiges Duroplast-Dach + umlaufende Chrom-Regenrinne
  const roofGeo = makeNormalShell([
    { x: -0.38, pts: [[1.390, 0], [1.384, 0.32], [1.372, 0.565]] },
    { x: -0.05, pts: [[1.450, 0], [1.440, 0.35], [1.392, 0.595]] },
    { x: 0.42, pts: [[1.454, 0], [1.444, 0.35], [1.394, 0.595]] },
    { x: 0.78, pts: [[1.442, 0], [1.432, 0.34], [1.390, 0.59]] },
    { x: 1.01, pts: [[1.390, 0], [1.384, 0.31], [1.372, 0.565]] }
  ], { longSteps: 22, thickness: 0.024 });
  body.add(new THREE.Mesh(roofGeo, roofM));
  addTube(body, [
    [-0.38, 1.378, -0.57], [-0.05, 1.394, -0.602], [0.42, 1.396, -0.602], [0.78, 1.392, -0.596], [1.015, 1.378, -0.57],
    [1.025, 1.378, 0], [1.015, 1.378, 0.57], [0.78, 1.392, 0.596], [0.42, 1.396, 0.602], [-0.05, 1.394, 0.602], [-0.38, 1.378, 0.57],
    [-0.395, 1.378, 0], [-0.38, 1.378, -0.57]
  ], 0.010, chromeM, 48, 8);

  // Scheibenwischer + linker Chromspiegel
  for (const wz of [-0.24, 0.24]) addMesh(body, new THREE.BoxGeometry(0.01, 0.26, 0.01), darkM, -0.58, 0.96, wz, 0, 0, -0.44);
  addTube(body, [[-0.45, 0.87, 0.66], [-0.47, 0.95, 0.78]], 0.006, chromeM);
  addMesh(body, new THREE.BoxGeometry(0.042, 0.078, 0.115), chromeM, -0.47, 0.96, 0.81);

  // --- Gewölbter Kofferraumdeckel, Heckblech, vertikale Flossen-Rückleuchten & Auspuff ---
  const trunkGeo = makeNormalShell([
    { x: 1.15, pts: [[0.855, 0], [0.85, 0.32], [0.842, 0.585]] },
    { x: 1.46, pts: [[0.842, 0], [0.836, 0.32], [0.828, 0.585]] },
    { x: 1.72, pts: [[0.765, 0], [0.76, 0.32], [0.752, 0.585]] },
    { x: 1.755, pts: [[0.67, 0], [0.668, 0.32], [0.665, 0.585]] }
  ], { longSteps: 18, thickness: 0.022 });
  body.add(new THREE.Mesh(trunkGeo, bodyM));
  addMesh(body, new THREE.BoxGeometry(0.06, 0.44, 1.20), bodyM, 1.725, 0.49, 0);
  addMesh(body, new THREE.BoxGeometry(0.025, 0.022, 0.09), chromeM, 1.762, 0.635, 0);
  addMesh(body, new THREE.PlaneGeometry(0.24, 0.045), scriptBadgeM, 1.76, 0.62, -0.34, 0, Math.PI / 2, 0);
  addMesh(body, new THREE.BoxGeometry(0.012, 0.108, 0.42), plateM, 1.762, 0.49, 0);
  addMesh(body, new THREE.BoxGeometry(0.036, 0.026, 0.16), chromeM, 1.768, 0.562, 0);
  addTube(body, [[1.35, 0.22, -0.44], [1.79, 0.21, -0.44]], 0.017, chromeM, 10, 10);

  const brake = new THREE.Group(); brake.name = 'light_brake';
  const tl = new THREE.Group(); tl.name = 'light_turn_l';
  const tr = new THREE.Group(); tr.name = 'light_turn_r';
  for (const [grp, s] of [[tl, 1], [tr, -1]]) {
    addMesh(body, new THREE.CylinderGeometry(0.026, 0.028, 0.025, 14).rotateZ(Math.PI / 2), chromeM, -1.745, 0.455, s * 0.56);
    addMesh(grp, new THREE.SphereGeometry(0.024, 12, 10), amberM, -1.758, 0.455, s * 0.56);
    addMesh(body, new THREE.BoxGeometry(0.042, 0.235, 0.068), chromeM, 1.755, 0.675, s * 0.648);
    addMesh(grp, new THREE.BoxGeometry(0.028, 0.072, 0.052), amberM, 1.772, 0.742, s * 0.648);
    addMesh(brake, new THREE.BoxGeometry(0.028, 0.132, 0.052), redLensM, 1.772, 0.632, s * 0.648);
  }
  const rev = new THREE.Group(); rev.name = 'light_reverse';
  addMesh(rev, new THREE.BoxGeometry(0.024, 0.046, 0.088), stdMat(0xf8fafc, 0.12, 0.1), 1.768, 0.425, 0.44);
  body.add(tl, tr);
  root.add(brake, rev);

  // Innenraum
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

  // Öffnungsfähige, nach vorn weich abfallende Motorhaube (bündig ohne Spalt!)
  const hood = new THREE.Group();
  hood.name = 'hood';
  hood.position.set(-0.70, 0.848, 0);
  const hoodShell = makeNormalShell([
    { x: -1.03, pts: [[-0.072, 0], [-0.076, 0.32], [-0.088, 0.592]] },
    { x: -0.70, pts: [[-0.014, 0], [-0.022, 0.33], [-0.042, 0.592]] },
    { x: -0.34, pts: [[0.012, 0], [0.004, 0.33], [-0.015, 0.592]] },
    { x: 0.01, pts: [[0.014, 0], [0.008, 0.33], [-0.005, 0.592]] }
  ], { longSteps: 20, thickness: 0.02 });
  hood.add(new THREE.Mesh(hoodShell, bodyM));
  addTube(hood, [[-1.01, -0.064, 0], [-0.68, -0.008, 0], [-0.32, 0.020, 0], [-0.02, 0.022, 0]], 0.008, chromeM, 14, 8);
  root.add(hood);

  // Trabant-Zweispeichenlenkrad (exakt auf steerAxis [0.92, 0.39, 0])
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
//    Hyperdetaillierte 20er-Bierkiste (16 Flaschen inkl. Bierfüllung, Bauch-/Halsetikett & Goldfolie),
//    40×40-Kartrahmen, Bremsleitung/Gaszug, 2T-Motor, mehrkonischer Reso & DUNLOP-Kartreifen!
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
    steerAxis: [0.333, 0.943, 0],
    steerRatio: 1.0,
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

  const crateM = paintMat(0x166534, 0.38, 0.04, 0.45, 0.28);
  const crateRibM = stdMat(0x134e2a, 0.48, 0.04);
  const frameM = stdMat(0x1d222b, 0.34, 0.80);
  crateM.userData.vehiclePaint = 'plastic';
  frameM.userData.vehiclePaint = 'work';
  const chromeM = stdMat(0xedf2f7, 0.07, 0.98);
  const aluM = stdMat(0xc2cad6, 0.26, 0.88);
  const goldM = stdMat(0xd4a017, 0.22, 0.9);
  const redAnodM = paintMat(0xdc2626, 0.18, 0.74, 0.85, 0.12);
  const carbonM = stdMat(0x181b20, 0.32, 0.48);
  const heatBlueM = stdMat(0x4f6d9a, 0.2, 0.94);
  const seatM = stdMat(0x171514, 0.70, 0.08);
  const rubberM = stdMat(0x121418, 0.9, 0.03);
  const bottleM = glassMat(0x4a2106, 0.86);
  const bottleLabelM = stdMat(0xfef9c3, 0.55, 0.05);
  const flutedGlassM = makeFlutedGlassMat();
  const speedoM = makeAnalogSpeedoMat(100);

  const labelM = makeGraphicsCanvasMat(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#fef9c3'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b45309'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#14532d'; ctx.fillRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = '#fde047'; ctx.font = 'bold 34px serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('SIMSON PILS', w / 2, 48);
    ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 18px sans-serif';
    ctx.fillText('20 × 0,5L • RACER', w / 2, 88);
  }, { roughness: 0.34, metalness: 0.1 });

  // 4 breite Kart-Regenreifen mit weißer „DUNLOP KART“-Flankenschrift auf goldenen Tiefbett-Kartfelgen
  root.add(makeCarWheel('wheel_fl', -0.53, 0.165, 0.42, 0.165, 0.145, { rimColor: 0xd4a017, hubcap: false, kartRim: true, sidewallText: 'DUNLOP KART' }));
  root.add(makeCarWheel('wheel_fr', -0.53, 0.165, -0.42, 0.165, 0.145, { rimColor: 0xd4a017, hubcap: false, kartRim: true, sidewallText: 'DUNLOP KART' }));
  root.add(makeCarWheel('wheel_rl', 0.53, 0.165, 0.385, 0.165, 0.17, { rimColor: 0xd4a017, hubcap: false, kartRim: true, sidewallText: 'DUNLOP KART' }));
  root.add(makeCarWheel('wheel_rr', 0.53, 0.165, -0.385, 0.165, 0.17, { rimColor: 0xd4a017, hubcap: false, kartRim: true, sidewallText: 'DUNLOP KART' }));

  const body = new THREE.Group();
  body.name = 'body';

  // --- 40×40-Kartrahmen + Chrom-Rammschutzbügel + Fußrasten + Alu-Pedale (sauber hinter dem Lenkeinschlag der Vorderräder!) ---
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(1.14, 0.036, 0.036), frameM, 0.0, 0.155, s * 0.255);
    addTube(body, [[-0.53, 0.155, s * 0.255], [-0.42, 0.20, s * 0.255], [0.42, 0.20, s * 0.255], [0.53, 0.155, s * 0.255]], 0.013, frameM);
    addMesh(body, new THREE.CylinderGeometry(0.014, 0.014, 0.11, 12).rotateX(Math.PI / 2), aluM, -0.22, 0.175, s * 0.31);
    addMesh(body, new THREE.BoxGeometry(0.016, 0.095, 0.042), redAnodM, -0.28, 0.225, s * 0.295, 0, 0, 0.24);
  }
  addMesh(body, new THREE.BoxGeometry(0.036, 0.036, 0.56), frameM, -0.53, 0.155, 0);
  addMesh(body, new THREE.BoxGeometry(0.036, 0.036, 0.56), frameM, 0.53, 0.155, 0);
  addMesh(body, new THREE.BoxGeometry(0.034, 0.034, 0.52), frameM, 0.0, 0.155, 0);
  addTube(body, [[-0.53, 0.16, -0.27], [-0.66, 0.18, -0.22], [-0.66, 0.18, 0.22], [-0.53, 0.16, 0.27]], 0.014, chromeM);
  addTube(body, [[0.53, 0.16, -0.27], [0.64, 0.19, -0.24], [0.64, 0.19, 0.24], [0.53, 0.16, 0.27]], 0.013, chromeM);

  // Achsschenkel-Lenkung mit Spurstangen + Stahlflex-Bremsleitung nach hinten!
  addMesh(body, new THREE.CylinderGeometry(0.016, 0.016, 0.58, 12).rotateX(Math.PI / 2), frameM, -0.53, 0.165, 0);
  addMesh(body, new THREE.CylinderGeometry(0.013, 0.013, 0.44, 12), frameM, -0.35, 0.40, 0, 0, 0, -0.34);
  addMesh(body, new THREE.BoxGeometry(0.085, 0.018, 0.03), chromeM, -0.42, 0.19, 0);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.CylinderGeometry(0.014, 0.014, 0.075, 10), chromeM, -0.53, 0.168, s * 0.275);
    addTube(body, [[-0.43, 0.185, s * 0.015], [-0.495, 0.175, s * 0.27]], 0.0065, chromeM);
  }
  addTube(body, [[-0.28, 0.21, 0.27], [0.0, 0.17, 0.24], [0.46, 0.22, 0.16]], 0.004, chromeM, 18, 6); // Stahlflex-Bremsleitung

  // Starre 25-mm-Hinterachse + gelochte Bremsscheibe + roter Sattel + goldenes Kettenrad & Kette
  addMesh(body, new THREE.CylinderGeometry(0.014, 0.014, 0.76, 16).rotateX(Math.PI / 2), chromeM, 0.53, 0.165, 0);
  for (const s of [-1, 1]) addMesh(body, new THREE.BoxGeometry(0.055, 0.055, 0.032), aluM, 0.53, 0.165, s * 0.255);
  addMesh(body, new THREE.CylinderGeometry(0.105, 0.105, 0.008, 28).rotateX(Math.PI / 2), chromeM, 0.53, 0.165, 0.16);
  addMesh(body, new THREE.BoxGeometry(0.072, 0.062, 0.044), redAnodM, 0.46, 0.22, 0.16);
  addMesh(body, new THREE.CylinderGeometry(0.115, 0.115, 0.01, 28).rotateX(Math.PI / 2), goldM, 0.53, 0.165, -0.155);
  addTube(body, [[0.29, 0.21, -0.155], [0.53, 0.275, -0.155]], 0.007, frameM);
  addTube(body, [[0.29, 0.155, -0.155], [0.53, 0.065, -0.155]], 0.007, frameM);

  // Sichtbarer 2T-Tuningmotor + Vergaser + roter K&N-Pilzfilter + Alu-Renntank + hochgezogener Chrom-Reso!
  addMesh(body, new THREE.BoxGeometry(0.19, 0.12, 0.17), aluM, 0.30, 0.22, -0.02);
  addMesh(body, new THREE.BoxGeometry(0.10, 0.12, 0.11), frameM, 0.39, 0.31, -0.02, 0, 0, -0.35);
  for (let fi = 0; fi < 6; fi++) {
    addMesh(body, new THREE.BoxGeometry(0.135, 0.007, 0.145), frameM, 0.375 + fi * 0.007, 0.275 + fi * 0.016, -0.02, 0, 0, -0.35);
  }
  addMesh(body, new THREE.BoxGeometry(0.135, 0.028, 0.145), aluM, 0.415, 0.37, -0.02, 0, 0, -0.35);
  addMesh(body, new THREE.CylinderGeometry(0.008, 0.008, 0.045, 8), redAnodM, 0.435, 0.40, -0.02, 0, 0, -0.35);
  addMesh(body, new THREE.CylinderGeometry(0.022, 0.022, 0.065, 12), aluM, 0.34, 0.33, 0.11);
  addMesh(body, new THREE.CylinderGeometry(0.036, 0.046, 0.075, 16).rotateZ(Math.PI / 2), redAnodM, 0.41, 0.34, 0.15);
  addMesh(body, new THREE.CylinderGeometry(0.052, 0.052, 0.30, 18).rotateX(Math.PI / 2), aluM, 0.50, 0.32, 0.04);
  addMesh(body, new THREE.CylinderGeometry(0.018, 0.018, 0.022, 12), redAnodM, 0.50, 0.375, 0.12);
  addTube(body, [[0.50, 0.27, 0.08], [0.40, 0.29, 0.11], [0.34, 0.31, 0.11]], 0.0035, glassMat(0xfef08a, 0.75), 10, 6); // Benzinschlauch
  // Mehrkonischer Chrom-Reso-Auspuff + blaue Schweißnähte + Carbon-ESD
  addTube(body, [[0.43, 0.31, -0.08], [0.45, 0.27, -0.24], [0.30, 0.29, -0.285], [0.16, 0.34, -0.285]], 0.016, chromeM, 24, 12);
  addMesh(body, new THREE.CylinderGeometry(0.044, 0.018, 0.22, 20).rotateZ(Math.PI / 2), chromeM, 0.28, 0.375, -0.285, 0, 0, 0.14);
  addMesh(body, new THREE.TorusGeometry(0.042, 0.005, 6, 18).rotateY(Math.PI / 2), heatBlueM, 0.38, 0.39, -0.285);
  addMesh(body, new THREE.CylinderGeometry(0.016, 0.044, 0.16, 20).rotateZ(Math.PI / 2), chromeM, 0.46, 0.402, -0.285, 0, 0, 0.14);
  addMesh(body, new THREE.CylinderGeometry(0.027, 0.027, 0.17, 16).rotateZ(Math.PI / 2), carbonM, 0.62, 0.418, -0.285, 0, 0, 0.10);
  addMesh(body, new THREE.CylinderGeometry(0.013, 0.013, 0.035, 10).rotateZ(Math.PI / 2), chromeM, 0.71, 0.426, -0.285);

  // --- Profilierte 20er-Bierkiste + glattes Logofeld + 16 Glasflaschen inkl. Etiketten & Goldfolie ---
  const cX0 = -0.34, cX1 = 0.32, cLen = cX1 - cX0, cMid = (cX0 + cX1) * 0.5;
  const cY0 = 0.195, cY1 = 0.545, cH = cY1 - cY0, cMidY = (cY0 + cY1) * 0.5;
  const cW = 0.46, cHW = cW * 0.5;
  addMesh(body, new THREE.BoxGeometry(cLen, 0.028, cW), crateM, cMid, cY0 + 0.014, 0);
  addMesh(body, new THREE.BoxGeometry(cLen + 0.016, 0.032, cW + 0.016), crateM, cMid, cY0 + 0.02, 0);
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(cLen, cH, 0.026), crateM, cMid, cMidY, s * (cHW - 0.013));
    addMesh(body, new THREE.BoxGeometry(cLen + 0.016, 0.032, 0.036), crateM, cMid, cY1 - 0.012, s * (cHW - 0.01));
    for (let ri = 0; ri < 7; ri++) {
      if (ri >= 2 && ri <= 4) continue;
      const rx = cX0 + 0.05 + (ri / 6) * (cLen - 0.10);
      addMesh(body, new THREE.BoxGeometry(0.018, cH - 0.03, 0.014), crateRibM, rx, cMidY, s * (cHW + 0.004));
    }
    addMesh(body, new THREE.PlaneGeometry(0.36, 0.19), labelM, cMid, cMidY - 0.01, s * (cHW + 0.006), 0, s > 0 ? 0 : Math.PI, 0);
  }
  for (const [wx, sx] of [[cX0 + 0.013, -1], [cX1 - 0.013, 1]]) {
    addMesh(body, new THREE.BoxGeometry(0.026, cH - 0.085, cW), crateM, wx, cY0 + (cH - 0.085) * 0.5, 0);
    addMesh(body, new THREE.BoxGeometry(0.034, 0.032, cW + 0.016), crateM, wx, cY1 - 0.014, 0);
    for (const s of [-1, 1]) addMesh(body, new THREE.BoxGeometry(0.028, 0.075, 0.13), crateM, wx, cY1 - 0.055, s * (cHW - 0.065));
    addMesh(body, new THREE.BoxGeometry(0.012, 0.048, 0.17), crateRibM, wx + sx * 0.008, cY1 - 0.062, 0);
    for (const s of [-1, 1]) addMesh(body, new THREE.BoxGeometry(0.046, cH + 0.006, 0.046), crateRibM, wx, cMidY, s * (cHW - 0.012));
  }
  // Flaschengitter innen + 16 Glasflaschen mit Etikett, Goldfolie & Kronkorken
  const bottleGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.001, 0), new THREE.Vector2(0.030, 0), new THREE.Vector2(0.030, 0.115),
    new THREE.Vector2(0.024, 0.145), new THREE.Vector2(0.012, 0.175), new THREE.Vector2(0.011, 0.225),
    new THREE.Vector2(0.0135, 0.232), new THREE.Vector2(0.001, 0.234)
  ], 14);
  for (let gx = 0; gx < 5; gx++) {
    for (let gz = 0; gz < 4; gz++) {
      if (gx >= 1 && gx <= 4 && gz >= 1 && gz <= 2) continue;
      const bx = cX0 + 0.085 + gx * 0.122;
      const bz = -0.155 + gz * 0.103;
      addMesh(body, bottleGeo, bottleM, bx, 0.39, bz);
      addMesh(body, new THREE.CylinderGeometry(0.0305, 0.0305, 0.048, 12, 1, true), bottleLabelM, bx, 0.45, bz);
      addMesh(body, new THREE.CylinderGeometry(0.0122, 0.0135, 0.034, 12), goldM, bx, 0.592, bz);
      addMesh(body, new THREE.CylinderGeometry(0.014, 0.014, 0.009, 12), goldM, bx, 0.625, bz);
    }
  }
  // Gestepptes Leder-Sitzkissen
  const padGeo = makeSymmetricLoft([
    { x: -0.22, profile: [[0.545, 0], [0.555, 0.118], [0.625, 0.122], [0.642, 0.085], [0.648, 0]] },
    { x: 0.02, profile: [[0.545, 0], [0.555, 0.128], [0.635, 0.132], [0.652, 0.092], [0.658, 0]] },
    { x: 0.24, profile: [[0.545, 0], [0.555, 0.120], [0.63, 0.124], [0.645, 0.088], [0.65, 0]] }
  ], { longSteps: 14 });
  body.add(new THREE.Mesh(padGeo, seatM));

  // Optischer Front-Chromscheinwerfer & LED-Rücklicht
  addMesh(body, new THREE.SphereGeometry(0.052, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62).rotateZ(-Math.PI / 2), chromeM, -0.455, 0.585, 0);
  const head = new THREE.Group(); head.name = 'light_head';
  const bkLamp = makeOpticalHeadlight(0.048, { bezelMat: chromeM, lensMat: flutedGlassM, depth: 0.035 });
  bkLamp.position.set(-0.482, 0.585, 0);
  head.add(bkLamp);
  root.add(head);
  const brake = new THREE.Group(); brake.name = 'light_brake';
  addMesh(brake, new THREE.BoxGeometry(0.022, 0.045, 0.17), paintMat(0xdc2626, 0.14, 0.1, 1, 0.08), 0.645, 0.20, 0);
  root.add(brake);
  root.add(body);

  // BMX-/Kart-Lenker mit Griffen, roten Bremshebeln & Mini-Tacho
  const steer = new THREE.Group();
  steer.name = 'steering_wheel';
  steer.position.set(-0.27, 0.62, 0);
  addTube(steer, [[0, 0.02, -0.32], [0.02, 0.12, -0.18], [0, 0.08, 0], [0.02, 0.12, 0.18], [0, 0.02, 0.32]], 0.011, chromeM, 20, 10);
  addTube(steer, [[0.015, 0.095, -0.17], [0.015, 0.095, 0.17]], 0.007, chromeM);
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
// 5. MONSTERTRUCK — 1979 Ford F-250 „BIGFOOT #1“ (4,82 m × 2,94 m × 2,88 m)
//    - Doppelt gekrümmte 1979er Ford „Dentside“-Seitenflanken (makeSculptedFenderWall mit konkaver
//      Seitenmulde, gerundeten Schultern, Chrom-Racetrack-Zierleisten & trapezförmigen Radlauf-Lippen!)
//    - Optische 3D-Rechteckscheinwerfer, tiefer Chrom-Split-Grill mit sichtbarem Kühler dahinter,
//      gewölbte Frontscheibe, 8-71 Blower, 5t-Planetenachsen, 4-Link, 8 Twin-Coilover & 66"-Trapezstollen-Reifen!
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
    exhaustTips: [[0.66, 2.74, -1.09], [0.66, 2.74, 1.09]],
    exhaustDirs: [[0, 1, 0], [0, 1, 0]],
    cameras: {
      cockpitEye: [-0.08, 2.34, 0.42],
      cockpitLook: [-12.0, 1.98, 0.38],
      hoodEye: [-0.86, 2.54, 0],
      hoodLook: [-12.9, 2.02, 0],
      chaseDist: 8.6,
      chaseHeight: 3.2
    },
    engineBay: { min: [-2.18, 1.38, -0.58], max: [-0.96, 1.98, 0.58] }
  };

  const paintM = paintMat(0x0c4aa6, 0.14, 0.42, 1.0, 0.04); // Tiefes Metallic-Ford-Royalblau
  paintM.userData.vehiclePaint = 'offroad';
  const chromeM = stdMat(0xedf2f7, 0.07, 0.98);
  const darkM = stdMat(0x15181f, 0.58, 0.45);
  const radM = stdMat(0x2d3440, 0.5, 0.7);
  const axleM = stdMat(0x232834, 0.46, 0.74);
  const coilBlueM = paintMat(0x38bdf8, 0.2, 0.48, 0.95, 0.1);
  const fuelRedM = paintMat(0xdc2626, 0.18, 0.35, 0.95, 0.08);
  const seatM = stdMat(0x991b1b, 0.66, 0.08);
  const amberM = paintMat(0xf59e0b, 0.12, 0.1, 1, 0.06);
  const redLensM = paintMat(0xdc2626, 0.12, 0.1, 1, 0.06);
  const winM = glassMat(0x121d2b, 0.46);
  const flutedGlassM = makeFlutedGlassMat();
  const plateM = makeTextCanvasMat('BIGFOOT 1', { bg: '#facc15', fg: '#111827', border: '#111827', w: 256, h: 64, font: 'bold 34px sans-serif' });

  const doorGraphicM = makeGraphicsCanvasMat(512, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 14, w, 12);
    ctx.fillStyle = '#38bdf8'; ctx.fillRect(0, 30, w, 8);
    ctx.fillStyle = '#f8fafc'; ctx.font = 'italic bold 58px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('BIGFOOT #1', w / 2, 96);
    ctx.fillStyle = '#fde047'; ctx.font = 'bold 20px sans-serif';
    ctx.fillText('ORIGINAL MONSTER 4×4', w / 2, 138);
  }, { transparent: true, roughness: 0.16, metalness: 0.28, clearcoat: 1.0 });

  const bedGraphicM = makeGraphicsCanvasMat(512, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 12, w, 11);
    ctx.fillStyle = '#38bdf8'; ctx.fillRect(0, 27, w, 7);
    ctx.fillStyle = '#f8fafc'; ctx.font = 'italic bold 44px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('TERRA FORCE', w / 2, 82);
  }, { transparent: true, roughness: 0.16, metalness: 0.28, clearcoat: 1.0 });

  // 4 kolossale 66"-Terra-Tires mit trapezförmigen Tractor-Stollen, weißer Flankenschrift & 20-Schrauben-Beadlocks
  root.add(makeCarWheel('wheel_fl', -1.50, 0.66, 1.26, 0.66, 0.76, { rimColor: 0xe2e8f0, hubcap: false, chevron: true, beadlock: true, lugs: 10, sidewallText: 'TERRA FORCE 66x43-25' }));
  root.add(makeCarWheel('wheel_fr', -1.50, 0.66, -1.26, 0.66, 0.76, { rimColor: 0xe2e8f0, hubcap: false, chevron: true, beadlock: true, lugs: 10, sidewallText: 'TERRA FORCE 66x43-25' }));
  root.add(makeCarWheel('wheel_rl', 1.50, 0.66, 1.26, 0.66, 0.76, { rimColor: 0xe2e8f0, hubcap: false, chevron: true, beadlock: true, lugs: 10, sidewallText: 'TERRA FORCE 66x43-25' }));
  root.add(makeCarWheel('wheel_rr', 1.50, 0.66, -1.26, 0.66, 0.76, { rimColor: 0xe2e8f0, hubcap: false, chevron: true, beadlock: true, lugs: 10, sidewallText: 'TERRA FORCE 66x43-25' }));

  const body = new THREE.Group();
  body.name = 'body';

  // --- Massives 3D-Gitterrohr-Chassis + 5-Tonnen-Planetenachsen + 4-Link + 8 Twin-Coilover mit Reservoirs! ---
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(4.45, 0.14, 0.10), darkM, 0.0, 1.24, s * 0.44);
    addTube(body, [[-1.50, 1.22, s * 0.44], [-0.45, 0.88, s * 0.40], [0.45, 0.88, s * 0.40], [1.50, 1.22, s * 0.44]], 0.036, darkM);
    addTube(body, [[-0.45, 0.88, s * 0.40], [-0.45, 1.22, s * 0.44]], 0.032, darkM);
    addTube(body, [[0.45, 0.88, s * 0.40], [0.45, 1.22, s * 0.44]], 0.032, darkM);
    // Diagonale X-Verstrebungen im Hilfsrahmen + Chrom-Einstiegsbügel
    addTube(body, [[-0.45, 0.88, s * 0.40], [0.45, 1.22, s * 0.44]], 0.022, darkM);
    addTube(body, [[0.45, 0.88, s * 0.40], [-0.45, 1.22, s * 0.44]], 0.022, darkM);
    addTube(body, [[-0.58, 1.22, s * 0.72], [-0.48, 0.96, s * 0.76], [0.36, 0.96, s * 0.76], [0.46, 1.22, s * 0.72]], 0.022, chromeM);
  }
  addMesh(body, new THREE.BoxGeometry(0.64, 0.36, 0.44), axleM, 0.0, 1.04, 0);
  addTube(body, [[-0.28, 1.02, 0], [-1.42, 0.68, 0]], 0.034, chromeM);
  addTube(body, [[0.28, 1.02, 0], [1.42, 0.68, 0]], 0.034, chromeM);

  for (const ax of [-1.50, 1.50]) {
    addMesh(body, new THREE.CylinderGeometry(0.092, 0.092, 2.16, 20).rotateX(Math.PI / 2), axleM, ax, 0.66, 0);
    addMesh(body, new THREE.SphereGeometry(0.23, 18, 14), axleM, ax, 0.66, 0);
    addMesh(body, new THREE.SphereGeometry(0.145, 14, 10), chromeM, ax + (ax < 0 ? -0.145 : 0.145), 0.66, 0);
    addMesh(body, new THREE.CylinderGeometry(0.034, 0.034, 0.98, 12).rotateX(Math.PI / 2), chromeM, ax + (ax < 0 ? -0.185 : 0.185), 0.68, 0);
    for (const s of [-1, 1]) {
      addTube(body, [[ax, 0.60, s * 0.44], [ax * 0.28, 0.88, s * 0.40]], 0.027, chromeM);
      addTube(body, [[ax, 0.74, s * 0.42], [ax * 0.28, 1.12, s * 0.40]], 0.023, chromeM);
      // 2 Twin-Nitrogen-Coilover + Piggyback-Ausgleichsbehälter pro Rad (= 8 Federbeine!)
      for (const ox of [-0.09, 0.09]) {
        addTube(body, [[ax + ox, 0.72, s * 0.46], [ax + ox * 0.75, 1.38, s * 0.44]], 0.022, chromeM);
        addSpring(body, [ax + ox, 0.80, s * 0.46], [ax + ox * 0.8, 1.30, s * 0.44], 0.056, 0.011, 8, coilBlueM);
      }
      addMesh(body, new THREE.CylinderGeometry(0.032, 0.032, 0.24, 12), chromeM, ax, 1.24, s * 0.48);
    }
  }

  // --- Doppelt gekrümmte 1979er Ford F-250 „Dentside“-Seitenflanken (makeSculptedFenderWall!) ---
  const yBotTruck = (x) => {
    let yb = x < -2.02 || x > 2.02 ? 1.35 : 1.32;
    for (const ax of [-1.50, 1.50]) {
      const dx = Math.abs(x - ax);
      if (dx < 0.54) {
        // Trapezförmig gerundeter 1979er F-250 Radlauf
        const t = dx < 0.34 ? 1.0 : Math.cos(((dx - 0.34) / 0.20) * (Math.PI / 2));
        yb = Math.max(yb, 1.32 + 0.46 * t);
      }
    }
    return yb;
  };
  const yTopTruck = (x) => (x < -2.28 ? 1.97 + ((x + 2.36) / 0.08) * 0.03 : 2.00);
  const zOutTruck = (x, y) => {
    const yn = Math.max(0, Math.min(1, (y - 1.32) / 0.68));
    const frontTaper = x < -2.05 ? 0.032 * Math.pow((-2.05 - x) / 0.32, 1.8) : 0;
    const rearTaper = x > 2.05 ? 0.025 * Math.pow((x - 2.05) / 0.32, 1.8) : 0;
    // Ikonische 1979er Ford „Dentside“-Hohlkehle bei y=1.82 + konvexer Bauch darunter + Schulterrundung oben!
    const dentside = -0.026 * Math.exp(-Math.pow((y - 1.82) / 0.042, 2));
    const belly = 0.028 * Math.sin(yn * Math.PI);
    const rockerTuck = -0.045 * Math.pow(Math.max(0, 1 - yn * 3.5), 1.8);
    const shoulderRoll = -0.048 * Math.pow(Math.max(0, (yn - 0.84) / 0.16), 1.8);
    // Ausgestellte Radlauf-Lippen um beide 66"-Radöffnungen
    let flare = 0;
    for (const ax of [-1.50, 1.50]) {
      const dx = Math.abs(x - ax);
      if (dx > 0.36 && dx < 0.58 && y < 1.84) flare = Math.max(flare, 0.024 * Math.sin(((dx - 0.36) / 0.22) * Math.PI));
    }
    return 0.965 + belly + dentside + rockerTuck + shoulderRoll + flare - frontTaper - rearTaper;
  };
  const zInTruck = (_x, _y, v) => (v > 0.85 ? 0.805 : 0.795);

  for (const s of [-1, 1]) {
    body.add(new THREE.Mesh(makeSculptedFenderWall({
      xMin: -2.36, xMax: 2.36, xSteps: 96, ySteps: 14, side: s,
      yBottomFn: yBotTruck, yTopFn: yTopTruck, zOuterFn: zOutTruck, zInnerFn: zInTruck
    }), paintM));
    // „Racetrack“-Chrom-Zierleisten in der Dentside-Mulde & am unteren Schweller
    addMesh(body, new THREE.BoxGeometry(4.60, 0.028, 0.018), chromeM, 0.0, 1.82, s * 0.962);
    addMesh(body, new THREE.BoxGeometry(1.90, 0.024, 0.016), chromeM, 0.0, 1.37, s * 0.955);
    addMesh(body, new THREE.PlaneGeometry(1.48, 0.44), doorGraphicM, -0.18, 1.59, s * 0.996, 0, s > 0 ? 0 : Math.PI, 0);
    body.add(new THREE.Mesh(makeCurvedDecal(0.94, 2.14, 1.84, 1.99, (x, y) => zOutTruck(x, y) + 0.004, s, 20, 8), bedGraphicM));
    addMesh(body, new THREE.BoxGeometry(0.14, 0.032, 0.028), chromeM, 0.34, 1.86, s * 0.988);
    addMesh(body, new THREE.BoxGeometry(0.016, 0.66, 0.014), darkM, 0.56, 1.66, s * 0.978);
    body.add(makeWheelWellArch(-1.50, 1.24, 0.54, 0.28, darkM, s * 0.82));
    body.add(makeWheelWellArch(1.50, 1.24, 0.54, 0.28, darkM, s * 0.82));
  }

  // Kabinenboden, Spritzwand & hohle Ladefläche mit roter Aluminium-Fuel-Cell
  addMesh(body, new THREE.BoxGeometry(1.50, 0.06, 1.72), darkM, -0.18, 1.34, 0);
  addMesh(body, new THREE.BoxGeometry(0.08, 0.66, 1.70), darkM, -0.88, 1.66, 0);
  addMesh(body, new THREE.BoxGeometry(1.76, 0.06, 1.64), darkM, 1.44, 1.46, 0);
  addMesh(body, new THREE.BoxGeometry(0.08, 0.52, 1.66), paintM, 0.58, 1.72, 0);
  addMesh(body, new THREE.BoxGeometry(0.56, 0.36, 0.72), fuelRedM, 1.22, 1.67, 0);
  addMesh(body, new THREE.CylinderGeometry(0.045, 0.045, 0.04, 14), chromeM, 1.22, 1.87, 0);
  for (const fz of [-0.22, 0.22]) addMesh(body, new THREE.BoxGeometry(0.58, 0.38, 0.035), chromeM, 1.22, 1.67, fz);

  // --- Gleaming 1979er Ford Chrom-Egg-Crate-Grill (hell glänzend!) + sichtbarer Kühler + V8-Fächerkrümmer + 3D-Scheinwerfer! ---
  const brightGrilleM = stdMat(0xf4f7fb, 0.14, 0.76);
  addMesh(body, new THREE.BoxGeometry(0.11, 0.58, 1.82), brightGrilleM, -2.35, 1.67, 0);
  addMesh(body, new THREE.BoxGeometry(0.04, 0.44, 1.08), radM, -2.35, 1.67, 0);
  addMesh(body, new THREE.BoxGeometry(0.04, 0.45, 1.08), darkM, -2.39, 1.67, 0);
  for (let i = 0; i < 6; i++) addMesh(body, new THREE.BoxGeometry(0.042, 0.026, 1.12), brightGrilleM, -2.416, 1.49 + i * 0.072, 0);
  for (let vi = -4; vi <= 4; vi++) addMesh(body, new THREE.BoxGeometry(0.032, 0.46, 0.018), brightGrilleM, -2.414, 1.67, vi * 0.125);
  addMesh(body, new THREE.BoxGeometry(0.048, 0.48, 0.058), brightGrilleM, -2.422, 1.67, 0);

  // Sichtbare verchromte V8-Fächerkrümmer & Sammlerrohre entlang des Rahmens hoch zu den außenliegenden Stacks!
  for (const s of [-1, 1]) {
    addTube(body, [[-1.55, 1.48, s * 0.48], [-1.35, 1.18, s * 0.54], [-0.40, 1.16, s * 0.56], [0.58, 1.22, s * 0.94], [0.66, 1.44, s * 1.065]], 0.044, brightGrilleM, 24, 10);
    for (const hx of [-1.72, -1.56, -1.40, -1.24]) {
      addTube(body, [[hx, 1.64, s * 0.42], [hx + 0.06, 1.42, s * 0.56], [-1.35, 1.18, s * 0.54]], 0.022, brightGrilleM, 10, 8);
    }
  }

  const head = new THREE.Group(); head.name = 'light_head';
  const tl = new THREE.Group(); tl.name = 'light_turn_l';
  const tr = new THREE.Group(); tr.name = 'light_turn_r';
  for (const [grp, s] of [[tl, 1], [tr, -1]]) {
    const rLamp = makeOpticalHeadlight(0.10, { shape: 'rect', width: 0.26, height: 0.19, depth: 0.055, bezelMat: brightGrilleM, lensMat: flutedGlassM });
    rLamp.position.set(-2.418, 1.73, s * 0.72);
    head.add(rLamp);
    addMesh(grp, new THREE.BoxGeometry(0.028, 0.074, 0.21), amberM, -2.424, 1.53, s * 0.72);
  }
  body.add(tl, tr);
  root.add(head);

  // Breite Chromstoßstangen mit leicht abgerundeten Enden & Abschlepp-Schäkeln
  addTube(body, [[-2.32, 1.37, -0.96], [-2.48, 1.37, -0.92], [-2.48, 1.37, 0.92], [-2.32, 1.37, 0.96]], 0.082, brightGrilleM, 20, 10);
  addTube(body, [[2.32, 1.38, -0.96], [2.46, 1.38, -0.92], [2.46, 1.38, 0.92], [2.32, 1.38, 0.96]], 0.082, brightGrilleM, 20, 10);
  for (const s of [-1, 1]) addMesh(body, new THREE.TorusGeometry(0.048, 0.014, 8, 14), chromeM, -2.56, 1.33, s * 0.46);
  addMesh(body, new THREE.BoxGeometry(0.016, 0.12, 0.42), plateM, -2.565, 1.37, 0);

  // --- Klassische Einzelkabine mit gewölbter Frontscheibe, Trapez-Seitenscheiben, Chrom-Regenrinne & West-Coast-Spiegeln ---
  const cabSideGlassGeo = makeExtrudedPanel((sh) => {
    sh.moveTo(-0.82, 2.00); sh.lineTo(-0.47, 2.605); sh.lineTo(0.41, 2.605); sh.lineTo(0.41, 2.00); sh.lineTo(-0.82, 2.00);
  }, 0.014, { bevelSize: 0, bevelThickness: 0 });
  for (const s of [-1, 1]) {
    addTube(body, [[-0.84, 1.99, s * 0.87], [-0.48, 2.62, s * 0.76]], 0.036, paintM, 8, 8);
    addMesh(body, new THREE.BoxGeometry(0.16, 0.65, 0.09), paintM, 0.44, 2.31, s * 0.82);
    const cPivot = new THREE.Group();
    cPivot.position.set(0, 2.30, s * 0.815);
    cPivot.rotation.x = -s * 0.15;
    const cg = new THREE.Mesh(cabSideGlassGeo, winM);
    cg.position.set(0, -2.30, 0);
    cPivot.add(cg);
    body.add(cPivot);
    addTube(body, [[-0.82, 2.00, s * 0.86], [-0.48, 2.61, s * 0.77], [0.42, 2.61, s * 0.78], [0.42, 2.00, s * 0.86]], 0.012, chromeM, 16, 6);
    addTube(body, [[-0.50, 2.02, s * 0.90], [-0.52, 2.06, s * 1.14], [-0.52, 2.46, s * 1.14], [-0.46, 2.52, s * 0.82]], 0.012, chromeM);
    addMesh(body, new THREE.BoxGeometry(0.045, 0.28, 0.14), chromeM, -0.52, 2.26, s * 1.14);
  }
  const cabWsGeo = makeSculptedShell(10, 18, (u, v) => {
    const s = 2 * v - 1;
    const y = 2.00 + u * 0.61;
    const hw = 0.86 - u * 0.10;
    const x = -0.84 + u * 0.36 - 0.045 * (1 - s * s);
    return [x, y, s * hw];
  }, { thickness: 0.014 });
  body.add(new THREE.Mesh(cabWsGeo, winM));
  addMesh(body, new THREE.BoxGeometry(0.018, 0.48, 1.48), winM, 0.50, 2.32, 0);
  const cabRoof = makeNormalShell([
    { x: -0.52, pts: [[2.625, 0], [2.62, 0.45], [2.60, 0.79]] },
    { x: 0.02, pts: [[2.685, 0], [2.675, 0.46], [2.625, 0.815]] },
    { x: 0.52, pts: [[2.648, 0], [2.640, 0.45], [2.61, 0.80]] }
  ], { longSteps: 16, thickness: 0.032 });
  body.add(new THREE.Mesh(cabRoof, paintM));
  for (let i = -2; i <= 2; i++) addMesh(body, new THREE.BoxGeometry(0.06, 0.035, 0.055), amberM, -0.44, 2.65, i * 0.24);

  // Innenraum: Überrollkäfig, roter Rennsitz & Armaturenbrett
  addMesh(body, new THREE.BoxGeometry(0.32, 0.22, 1.54), darkM, -0.60, 1.96, 0);
  addMesh(body, new THREE.BoxGeometry(0.46, 0.14, 0.50), seatM, 0.06, 1.58, 0.36);
  addMesh(body, new THREE.BoxGeometry(0.14, 0.64, 0.48), seatM, 0.26, 1.94, 0.36, 0, 0, -0.14);
  for (const s of [-1, 1]) addTube(body, [[-0.45, 2.54, s * 0.68], [0.36, 2.54, s * 0.68], [0.36, 1.40, s * 0.68]], 0.024, chromeM);

  // --- Verchromter 3-Rohr-Überrollbügel + 4 optische KC-Offroad-Scheinwerfer + vertikale Chrom-Stacks ---
  addTube(body, [[0.72, 1.46, -0.78], [0.72, 2.74, -0.72], [0.72, 2.86, -0.50], [0.72, 2.86, 0.50], [0.72, 2.74, 0.72], [0.72, 1.46, 0.78]], 0.044, chromeM, 28, 12);
  for (const s of [-1, 1]) {
    addTube(body, [[0.72, 2.72, s * 0.68], [1.56, 1.46, s * 0.76]], 0.040, chromeM);
    addMesh(body, new THREE.CylinderGeometry(0.064, 0.064, 1.24, 18), chromeM, 0.66, 2.04, s * 1.065);
    addMesh(body, new THREE.CylinderGeometry(0.068, 0.064, 0.18, 18), chromeM, 0.66, 2.68, s * 1.085, s * 0.22, 0, 0);
  }
  for (const lz of [-0.45, -0.15, 0.15, 0.45]) {
    addMesh(body, new THREE.CylinderGeometry(0.092, 0.075, 0.095, 18).rotateZ(Math.PI / 2), chromeM, 0.68, 2.97, lz);
    const kc = makeOpticalHeadlight(0.084, { bezelMat: chromeM, lensMat: flutedGlassM, depth: 0.045 });
    kc.position.set(0.632, 2.97, lz);
    body.add(kc);
  }

  // Heckklappe mit Chrom-Blende, vertikalen Rückleuchten & Rückfahrscheinwerfern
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
  root.add(brake, rev);
  root.add(body);

  // Öffnungsfähige Motorhaube + polierter Chrom-8-71-Blower mit 3 roten Drosselklappen
  const hood = new THREE.Group();
  hood.name = 'hood';
  hood.position.set(-0.86, 2.00, 0);
  const hoodShell = makeNormalShell([
    { x: -1.48, pts: [[-0.025, 0], [-0.018, 0.48], [-0.028, 0.84]] },
    { x: -0.74, pts: [[0.038, 0], [0.030, 0.50], [0.006, 0.84]] },
    { x: 0.02, pts: [[0.040, 0], [0.032, 0.50], [0.010, 0.84]] }
  ], { longSteps: 18, thickness: 0.028 });
  hood.add(new THREE.Mesh(hoodShell, paintM));
  addMesh(hood, new THREE.BoxGeometry(0.46, 0.22, 0.36), chromeM, -0.72, 0.13, 0);
  for (let ri = -2; ri <= 2; ri++) addMesh(hood, new THREE.BoxGeometry(0.47, 0.014, 0.385), darkM, -0.72, 0.13 + ri * 0.036, 0);
  addMesh(hood, new THREE.CylinderGeometry(0.075, 0.075, 0.08, 18).rotateZ(Math.PI / 2), chromeM, -1.00, 0.14, 0);
  addMesh(hood, new THREE.BoxGeometry(0.05, 0.18, 0.12), darkM, -1.00, 0.04, 0);
  addMesh(hood, new THREE.BoxGeometry(0.56, 0.16, 0.42), chromeM, -0.76, 0.30, 0);
  addMesh(hood, new THREE.BoxGeometry(0.03, 0.115, 0.37), darkM, -1.045, 0.30, 0);
  for (const bz of [-0.115, 0, 0.115]) addMesh(hood, new THREE.CylinderGeometry(0.048, 0.048, 0.012, 16).rotateZ(Math.PI / 2), fuelRedM, -1.055, 0.30, bz);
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
