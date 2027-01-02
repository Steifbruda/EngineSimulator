import * as THREE from '../vendor/three/three.module.min.js';

const PAINT = {
  graphite: [0.63, 0.31, 0.95, 0.105, 1.15],
  pearl: [0.41, 0.24, 1.0, 0.075, 1.07],
  metallic: [0.55, 0.31, 0.92, 0.105, 1.05],
  enamel: [0.05, 0.39, 0.62, 0.20, 1],
  lacquer: [0.13, 0.32, 0.79, 0.15, 1],
  work: [0.08, 0.46, 0.55, 0.24, 1],
  plastic: [0, 0.59, 0.16, 0.35, 1],
  offroad: [0.24, 0.38, 0.77, 0.17, 1]
};

export function vehiclePaint(source, finish, name = source.name) {
  const [metalness, roughness, clearcoat, clearcoatRoughness, envMapIntensity] = PAINT[finish];
  return new THREE.MeshPhysicalMaterial({
    name, color: source.color, vertexColors: source.vertexColors, side: source.side,
    map: source.map, normalMap: source.normalMap, roughnessMap: source.roughnessMap, aoMap: source.aoMap,
    metalness, roughness, clearcoat, clearcoatRoughness, envMapIntensity
  });
}

// Geteilte GLB-Material-Slots lassen sich nach Position oder Farbmaske
// auftrennen. UVs, Vertexfarben und die bestehenden Dreiecke bleiben erhalten.
export function splitFinish(mesh, material, selectTriangle) {
  const { index } = mesh.geometry;
  if (!index || Array.isArray(mesh.material)) return false;
  const rest = [];
  const selected = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    const b = index.getX(i + 1);
    const c = index.getX(i + 2);
    (selectTriangle(a, b, c) ? selected : rest).push(a, b, c);
  }
  if (!selected.length) return false;
  if (!rest.length) {
    mesh.geometry.clearGroups();
    mesh.material = material;
    return true;
  }
  mesh.geometry.setIndex(rest.concat(selected));
  mesh.geometry.clearGroups();
  mesh.geometry.addGroup(0, rest.length, 0);
  mesh.geometry.addGroup(rest.length, selected.length, 1);
  mesh.material = [mesh.material, material];
  return true;
}

export function rearLensRegion(mesh, material, minX, minZ = 0, minY = 0, maxY = Infinity) {
  const position = mesh.geometry.attributes.position;
  const vertex = new THREE.Vector3();
  const center = new THREE.Vector3();
  return splitFinish(mesh, material, (a, b, c) => {
    center.fromBufferAttribute(position, a).add(vertex.fromBufferAttribute(position, b))
      .add(vertex.fromBufferAttribute(position, c)).divideScalar(3).applyMatrix4(mesh.matrixWorld);
    return center.x > minX && Math.abs(center.z) >= minZ && center.y >= minY && center.y <= maxY;
  });
}
