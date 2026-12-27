// Katalog und Platzierungslogik für die 3D-Rennstrecken-Assets (InstancedMesh & Einzelbauwerke).
import * as THREE from '../vendor/three/three.module.min.js';
import { QUARTER_MILE_M } from './track.js?v=20261227k';

export const TRACK_PROPS = [
  { id: 'startbruecke', file: './assets/models/track/startbruecke.glb' },
  { id: 'startampel', file: './assets/models/track/startampel.glb' },
  { id: 'boxengarage', file: './assets/models/track/boxengarage.glb' },
  { id: 'kontrollturm', file: './assets/models/track/kontrollturm.glb' },
  { id: 'tribuene', file: './assets/models/track/tribuene.glb' },
  { id: 'reifenstapel', file: './assets/models/track/reifenstapel.glb' },
  { id: 'leitkegel', file: './assets/models/track/leitkegel.glb' },
  { id: 'betonbarriere', file: './assets/models/track/betonbarriere.glb' },
  { id: 'kunststoffbarriere', file: './assets/models/track/kunststoffbarriere.glb' },
  { id: 'werbebanner', file: './assets/models/track/werbebanner.glb' },
  { id: 'fahne', file: './assets/models/track/fahne.glb' },
  { id: 'streckenposten', file: './assets/models/track/streckenposten.glb' },
  { id: 'flutlicht', file: './assets/models/track/flutlicht.glb' },
  { id: 'baum_01', file: './assets/models/track/baum_01.glb' },
  { id: 'baum_02', file: './assets/models/track/baum_02.glb' },
  { id: 'busch_01', file: './assets/models/track/busch_01.glb' }
];

const PROP_MAP = new Map(TRACK_PROPS.map((p) => [p.id, p]));
export const getTrackProp = (id) => PROP_MAP.get(id);

function trackMatrix(p, offset, yawDelta, scale = 1, y = 0) {
  const x = p.x + Math.sin(p.heading) * offset;
  const z = p.z + Math.cos(p.heading) * offset;
  const m = new THREE.Matrix4().makeRotationY(p.heading + yawDelta);
  if (scale !== 1) m.scale(new THREE.Vector3(scale, scale, scale));
  m.setPosition(x, y, z);
  return m;
}

// Erzeugt für jeden Mesh-Knoten einer Prop-Szene ein InstancedMesh für beliebig viele Instanzen
export function buildInstancedPropGroup(scene, matrices, { castShadow = false, receiveShadow = true, alphaTest = 0 } = {}) {
  const group = new THREE.Group();
  if (!matrices || matrices.length === 0) return group;

  scene.updateMatrixWorld(true);
  const local = new THREE.Matrix4();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (alphaTest > 0 && (m.alphaTest > 0 || m.transparent)) {
        m.alphaTest = Math.max(m.alphaTest || 0, alphaTest);
        m.transparent = false;
        m.depthWrite = true;
      }
    }
    const inst = new THREE.InstancedMesh(o.geometry, o.material, matrices.length);
    inst.castShadow = castShadow;
    inst.receiveShadow = receiveShadow;
    inst.frustumCulled = false;
    for (let i = 0; i < matrices.length; i++) {
      local.multiplyMatrices(matrices[i], o.matrixWorld);
      inst.setMatrixAt(i, local);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (typeof inst.computeBoundingSphere === 'function') inst.computeBoundingSphere();
    group.add(inst);
  });
  return group;
}

// Berechnet die Platzierungs-Matrizen aller Rennstrecken-Props anhand der Mittellinie
export function buildTrackLayout(track, bounds) {
  const at = (s) => track.at(s);

  const placements = {
    startbruecke: [
      trackMatrix(at(0), 0, Math.PI / 2, 1.16, 0),
      trackMatrix(at(QUARTER_MILE_M), 0, Math.PI / 2, 1.16, 0)
    ],
    startampel: [
      trackMatrix(at(4), -5.0, Math.PI / 2, 1.15, 0)
    ],
    kontrollturm: [
      trackMatrix(at(-26), -25.5, 0, 1.0, 0)
    ],
    boxengarage: [
      trackMatrix(at(48), -36.0, -Math.PI / 2, 1.0, -0.06),
      trackMatrix(at(108), -36.0, -Math.PI / 2, 1.0, -0.06)
    ],
    tribuene: [
      trackMatrix(at(48), 32.5, -Math.PI / 2, 1.0, -0.56),
      trackMatrix(at(135), 32.5, -Math.PI / 2, 1.0, -0.56),
      trackMatrix(at(340), 32.5, -Math.PI / 2, 1.0, -0.56)
    ],
    betonbarriere: [],
    kunststoffbarriere: [],
    reifenstapel: [],
    leitkegel: [],
    flutlicht: [],
    werbebanner: [],
    fahne: [],
    streckenposten: [],
    baum_01: [],
    baum_02: [],
    busch_01: []
  };

  // Boxengassen-Betonmauer & Werbebanner entlang Startgerade / Viertelmeile
  for (let s = -20; s <= 430; s += 4.2) {
    placements.betonbarriere.push(trackMatrix(at(s), -15.4, 0, 1.0, -0.06));
  }
  for (const s of [30, 100, 210, 290, 380, 520, 720, 960]) {
    placements.werbebanner.push(trackMatrix(at(s), 18.2, Math.PI / 2, 0.95, -0.06));
  }

  // Flutlichtmasten & Fahnen im Start/Ziel- und Tribünenbereich
  for (let s = 16; s <= 436; s += 60) {
    placements.flutlicht.push(trackMatrix(at(s), -19.5, -Math.PI / 2, 1.0, -0.06));
    placements.flutlicht.push(trackMatrix(at(s + 30), 21.0, Math.PI / 2, 1.0, -0.06));
    placements.fahne.push(trackMatrix(at(s + 10), 17.5, Math.PI / 2, 1.6, -0.06));
  }

  // Handling-Kurven: Leitkegel innen, Reifenstapel außen, Streckenposten & Kunststoffbarrieren
  for (let s = 1280; s < track.length; s += 9) {
    const p = at(s);
    if (Math.abs(p.curvature) < 0.008) continue;
    const inside = Math.sign(p.curvature) * (track.halfWidth + track.curbWidth + 0.5);
    placements.leitkegel.push(trackMatrix(p, inside, 0, 0.72, 0));
    if (Math.abs(p.curvature) > 0.014 && Math.floor(s) % 2 === 0) {
      const outside = -Math.sign(p.curvature) * (track.barrier - 0.9);
      placements.reifenstapel.push(trackMatrix(p, outside, 0, 1.05, -0.06));
    }
  }

  for (let s = 1220; s < track.length - 80; s += 260) {
    const p = at(s);
    const side = Math.abs(p.curvature) > 0.005 ? -Math.sign(p.curvature) : 1;
    placements.streckenposten.push(trackMatrix(p, side * (track.barrier + 4.8), side > 0 ? Math.PI / 2 : -Math.PI / 2, 1.0, -0.06));
    placements.kunststoffbarriere.push(trackMatrix(p, side * (track.barrier + 2.1), 0, 1.0, -0.06));
    placements.kunststoffbarriere.push(trackMatrix(at(s + 2.2), side * (track.barrier + 2.1), 0, 1.0, -0.06));
  }

  // Bäume & Büsche rund um die gesamte Anlage (deterministisch verteilt, außerhalb aller Gebäude/Fahrbahn)
  let seed = 13;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const { min, max } = bounds;
  const m = new THREE.Matrix4();
  let treeCount = 0;
  let bushCount = 0;
  for (let i = 0; i < 2400 && (treeCount < 190 || bushCount < 95); i++) {
    const x = min.x - 150 + random() * (max.x - min.x + 300);
    const z = min.z - 150 + random() * (max.z - min.z + 300);
    // Start-/Boxenbereich freihalten
    if (x > -460 && x < 70 && Math.abs(z) < 55) continue;
    let near = Infinity;
    for (let k = 0; k < track.points.length; k += 6) {
      near = Math.min(near, Math.hypot(track.points[k].x - x, track.points[k].z - z));
    }
    if (near < track.barrier + 16) continue;
    const yaw = random() * Math.PI * 2;
    if (treeCount < 190) {
      const sc = 0.65 + random() * 0.55;
      m.makeRotationY(yaw).scale(new THREE.Vector3(sc, sc, sc)).setPosition(x, -0.06, z);
      placements[treeCount % 2 === 0 ? 'baum_01' : 'baum_02'].push(m.clone());
      treeCount++;
    } else if (bushCount < 95) {
      const sc = 0.8 + random() * 0.7;
      m.makeRotationY(yaw).scale(new THREE.Vector3(sc, sc, sc)).setPosition(x, -0.06, z);
      placements.busch_01.push(m.clone());
      bushCount++;
    }
  }

  return placements;
}
