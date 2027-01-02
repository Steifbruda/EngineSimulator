import * as THREE from '../vendor/three/three.module.min.js';
import { refineSportwagen } from './sportwagen-refinement.js?v=20270102e';
import { splitFinish, vehiclePaint } from './vehicle-finish.js?v=20270102e';
import { fitRoadTire, roadTireMaterial } from './vehicle-tire.js?v=20270102e';
import { refineRearLights } from './vehicle-lamps.js?v=20270102e';

// Materialnummern und Lampenflächen stammen aus den jeweiligen GLB-Exporten.
const PROFILES = {
  supersportwagen: { paint: 'pearl', slots: ['000'], rubber: '033', tread: 'track', optics: 'led', lens: ['body_mesh_10', 1.68, 0.47, 0.75] },
  musclecar: { paint: 'lacquer', slots: ['000'], rubber: '031', tread: 'sport', optics: 'led', lens: ['body_mesh_5', 2.26, 0.22, 0.79, 1.1] },
  coupe: { paint: 'metallic', slots: ['000'], rubber: '031', tread: 'sport', optics: 'led', lens: ['body_mesh_12', 1.8] },
  kompaktwagen: { paint: 'lacquer', slots: ['000'], rubber: '029', tread: 'touring', optics: 'utility', lens: ['body_mesh_10', 1.42, 0.40, 0.65, 1.02] },
  limousine: { paint: 'pearl', slots: ['000'], rubber: '031', tread: 'touring', optics: 'led', lens: ['body_mesh_14', 2.10, 0.43, 0.70, 1.01] },
  klassiker: { paint: 'enamel', slots: ['000'], rubber: '029', tread: 'classic', optics: 'filament', lens: ['body_mesh_8', 2.2] },
  suv: { paint: 'metallic', slots: ['000'], rubber: '027', tread: 'touring', optics: 'led', lens: ['body_mesh_12', 2.05, 0.49, 1.06, 1.30] },
  pickup: {
    paint: 'work', slots: ['000'], masks: { '025': [0.34, 0.34, 0.34] }, rubber: '055', tread: 'utility', optics: 'utility',
    lens: ['body_mesh_33', 2.55],
    modules: { lens: 'body_mesh_33', depth: 0.003, shapes: [
      ['tail', 2.780, 1.072, 0.836, 0.109, 0.074], ['brake', 2.780, 0.910, 0.836, 0.109, 0.083]
    ] }
  },
  lkw: {
    paint: 'work', slots: [], masks: { '002': [0.35, 0.34, 0.34], '033': [0.35, 0.34, 0.34] },
    rubber: '059', tread: 'freight', optics: 'utility', lens: ['body_mesh_43', 4.0, 0.85],
    modules: { lens: 'body_mesh_43', depth: 0.004, shapes: [
      ['tail', 4.140, 0.887, 1.084, 0.084, 0.065], ['brake', 4.140, 0.887, 0.972, 0.096, 0.065]
    ] }
  },
  motorrad: { paint: 'pearl', slots: ['000'], rubber: '019', tread: 'bike', optics: 'led', lens: ['body_mesh_11', 0.60, 0, 0.885, 0.96] },
  'simson-s51': { tread: 'moped', optics: 'filament', chamber: 'round' },
  'simson-schwalbe': { tread: 'moped', optics: 'filament', chamber: 'round' },
  'trabant-601': { tread: 'classic', optics: 'filament', chamber: 'stack' },
  'bierkasten-moped': { tread: 'kart', optics: 'led', chamber: 'bar' },
  monstertruck: { tread: 'offroad', optics: 'utility', chamber: 'stack' }
};

function colorMask(geometry, target) {
  const colors = geometry.attributes.color;
  const matches = (i) => Math.abs(colors.getX(i) - target[0]) < 0.022 &&
    Math.abs(colors.getY(i) - target[1]) < 0.022 && Math.abs(colors.getZ(i) - target[2]) < 0.022;
  return (a, b, c) => matches(a) && matches(b) && matches(c);
}

function applyPaint(root, profile, replaced) {
  const paints = new Map();
  for (const panel of root.children.filter((node) => ['body', 'hood', 'steering_wheel', 'caliper_fl'].includes(node.name))) {
    panel.traverse((mesh) => {
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      const source = mesh.material;
      const slot = source.name.match(/_mat_(\d+)$/)?.[1];
      const mask = profile.masks?.[slot];
      const finish = source.userData.vehiclePaint ?? (profile.slots?.includes(slot) || mask ? profile.paint : null);
      if (!finish) return;
      if (!paints.has(source)) paints.set(source, vehiclePaint(source, finish, `Fahrzeuglack – ${finish}`));
      const paint = paints.get(source);
      if (mask && mesh.geometry.attributes.color) {
        if (splitFinish(mesh, paint, colorMask(mesh.geometry, mask)) && mesh.material !== source) {
          replaced.add(source);
        }
      } else {
        replaced.add(source);
        mesh.material = paint;
      }
    });
  }
  for (const material of paints.values()) replaced.add(material);
}

function applyTires(root, profile, replaced) {
  let rubber;
  const rebuild = profile.tread !== 'offroad';
  const oldGeometries = new Set();
  for (const wheel of root.children.filter((node) => /^wheel_[fr][lr]$/.test(node.name))) {
    if (!rebuild) {
      // Das Monstertruck-Rad bringt echte V-Stollen mit. Die Laufflächen
      // teilen sich im Export das Gummi der Karkasse.
      const original = wheel.children.find((mesh) => mesh.userData.tireSurface)?.material;
      if (!original) continue;
      rubber ??= roadTireMaterial('offroad');
      wheel.traverse((mesh) => {
        if (mesh.material === original) mesh.material = rubber;
      });
      replaced.add(original);
      continue;
    }
    const obsolete = [];
    wheel.traverse((mesh) => {
      if (!mesh.isMesh || Array.isArray(mesh.material) || !mesh.material) return;
      if (mesh.userData.tireGroove) obsolete.push(mesh);
      const slot = mesh.material.name.match(/_mat_(\d+)$/)?.[1];
      if (!mesh.userData.tireSurface && (!slot || slot !== profile.rubber)) return;
      rubber ??= roadTireMaterial(profile.tread);
      oldGeometries.add(mesh.geometry);
      replaced.add(mesh.material);
      mesh.geometry = fitRoadTire(mesh, wheel, profile.tread, { dual: profile.tread === 'freight' && wheel.name.startsWith('wheel_r') });
      mesh.material = rubber;
    });
    for (const groove of obsolete) {
      oldGeometries.add(groove.geometry);
      replaced.add(groove.material);
      groove.removeFromParent();
    }
  }
  root.traverse((mesh) => oldGeometries.delete(mesh.geometry));
  for (const geometry of oldGeometries) geometry.dispose();
}

export function refineVehicle(root, replaced) {
  if (root.userData.id === 'sportwagen') {
    refineSportwagen(root, replaced);
    return;
  }
  const profile = PROFILES[root.userData.id];
  if (!profile) return;
  applyPaint(root, profile, replaced);
  applyTires(root, profile, replaced);
  refineRearLights(root, profile, replaced);
}

export function refineLegacyTires(parts, replaced) {
  const rubber = roadTireMaterial('sport');
  const originalGeometries = new Set();
  for (const [id, tire] of parts) {
    if (!/^tire_[fr][lr]$/.test(id)) continue;
    originalGeometries.add(tire.geometry);
    replaced.add(tire.material);
    tire.geometry = fitRoadTire(tire, tire, 'sport', { rotation: new THREE.Quaternion() });
    tire.material = rubber;
  }
  for (const mesh of parts.values()) originalGeometries.delete(mesh.geometry);
  for (const geometry of originalGeometries) geometry.dispose();
}
