import * as THREE from '../vendor/three/three.module.min.js';
const TEX_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap'];

export function disposeObjectTree(root) {
  const seenGeo = new Set();
  const seenMat = new Set();
  const seenTex = new Set();
  root.traverse((obj) => {
    if (obj.isInstancedMesh && typeof obj.dispose === 'function') {
      obj.dispose();
    }
    if (obj.geometry && !seenGeo.has(obj.geometry)) {
      seenGeo.add(obj.geometry);
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!seenMat.has(m)) {
          seenMat.add(m);
          for (const slot of TEX_SLOTS) {
            if (m[slot] && !seenTex.has(m[slot])) {
              seenTex.add(m[slot]);
              m[slot].dispose();
            }
          }
          m.dispose();
        }
      }
    }
  });
}
