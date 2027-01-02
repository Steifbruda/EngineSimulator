import * as THREE from '../vendor/three/three.module.min.js';
import { fitRoadTire, roadTireMaterial } from './vehicle-tire.js?v=20270102e';
import { rearLensRegion, vehiclePaint } from './vehicle-finish.js?v=20270102e';

const PAINT = 'sportwagen_02_mat_000';
const RUBBER = 'sportwagen_02_mat_030';
const WHEEL = /^wheel_[fr][lr]$/;
const REAR_LENS = 'body_mesh_10';

function rearOptics(root, replacedMaterials) {
  const lens = root.getObjectByName(REAR_LENS);
  const tail = root.getObjectByName('light_tail');
  const brake = root.getObjectByName('light_brake');
  if (!lens?.geometry?.index || !tail?.isMesh || !brake?.isMesh) return;

  const glass = new THREE.MeshPhysicalMaterial({
    name: 'Sportwagen – getöntes Rückleuchtenglas',
    color: 0x8c2930, metalness: 0, roughness: 0.14,
    transparent: true, opacity: 0.25, depthWrite: false,
    clearcoat: 0.9, clearcoatRoughness: 0.10
  });
  const prevLensMat = lens.material;
  if (!rearLensRegion(lens, glass, 2.15, 0.53)) {
    glass.dispose();
    return;
  }
  if (lens.material !== prevLensMat) replacedMaterials.add(prevLensMat);

  const housing = new THREE.MeshStandardMaterial({
    name: 'Sportwagen – Leuchtenkammer', color: 0x1b1518, roughness: 0.63, metalness: 0.13
  });
  const reflector = new THREE.MeshStandardMaterial({
    name: 'Sportwagen – Reflektorring', color: 0x795458, roughness: 0.26, metalness: 0.83
  });
  const diffuser = new THREE.MeshStandardMaterial({
    name: 'Sportwagen – Rücklicht-Diffusor', color: 0x651013, roughness: 0.32, metalness: 0.08,
    toneMapped: false
  });
  const ray = new THREE.Raycaster();
  const towardFront = new THREE.Vector3(-1, 0, 0);
  const origin = new THREE.Vector3();
  const point = new THREE.Vector3();
  const glassDepth = (y, z) => {
    ray.set(origin.set(3, y, z), towardFront);
    return ray.intersectObject(lens, false)[0]?.point.x;
  };

  for (const [owner, centerZ, radius, type] of [[tail, 0.756, 0.037, 'tail'], [brake, 0.649, 0.039, 'brake']]) {
    replacedMaterials.add(owner.material);
    owner.material = housing;
    const toLocal = owner.matrixWorld.clone().invert();
    for (const side of [-1, 1]) {
      const z = centerZ * side;
      const y = 0.845;
      const chamberX = glassDepth(y, z) ?? (type === 'tail' ? 2.324 : 2.36);
      const addRing = (name, inner, outer, inset, material, emitter = false) => {
        const geometry = new THREE.RingGeometry(radius * inner, radius * outer, 48, 1);
        const pos = geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const py = y + pos.getY(i);
          const pz = z - pos.getX(i);
          point.set((glassDepth(py, pz) ?? chamberX) - inset, py, pz).applyMatrix4(toLocal);
          pos.setXYZ(i, point.x, point.y, point.z);
        }
        geometry.computeVertexNormals();
        const optic = new THREE.Mesh(geometry, material);
        optic.name = `${type}_${name}_${side > 0 ? 'l' : 'r'}`;
        optic.userData.lightEmitter = emitter;
        if (emitter) optic.userData.lightColor = 0xa80715;
        owner.add(optic);
      };
      addRing('bezel', 0.70, 1.16, 0.011, reflector);
      addRing('diffuser', type === 'tail' ? 0.68 : 0.30, 0.94, 0.007, diffuser, true);
      addRing('center', 0.01, type === 'tail' ? 0.63 : 0.24, 0.018, housing);
    }
  }
}

// Profil für die exportierten Material-Slots und Lichtpositionen dieses GLB.
// Lackaufbau, Optik und Reifenprofil können weitere Fahrzeugprofile übernehmen.
export function refineSportwagen(root, replacedMaterials) {
  if (root.userData.id !== 'sportwagen') return;
  const obsoleteGeometries = new Set();
  let paint;
  let rubber;
  for (const node of root.children) {
    if (node.name === 'body' || node.name === 'hood') {
      node.traverse((mesh) => {
        if (!mesh.isMesh || Array.isArray(mesh.material) || !mesh.material || mesh.material.name !== PAINT) return;
        paint ??= vehiclePaint(mesh.material, 'graphite', 'Sportwagen – Graphit-Metallic');
        replacedMaterials.add(mesh.material);
        mesh.material = paint;
      });
    } else if (WHEEL.test(node.name)) {
      node.traverse((mesh) => {
        if (!mesh.isMesh || Array.isArray(mesh.material) || !mesh.material || mesh.material.name !== RUBBER) return;
        rubber ??= roadTireMaterial();
        obsoleteGeometries.add(mesh.geometry);
        replacedMaterials.add(mesh.material);
        mesh.geometry = fitRoadTire(mesh, node, 'sport', { radius: root.userData.wheelRadius });
        mesh.material = rubber;
      });
    }
  }
  rearOptics(root, replacedMaterials);
  root.traverse((mesh) => obsoleteGeometries.delete(mesh.geometry));
  for (const geometry of obsoleteGeometries) geometry.dispose();
}
