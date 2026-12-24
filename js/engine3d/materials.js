import * as THREE from '../vendor/three/three.module.min.js';

export function createMaterials() {
  return {
    block: new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.72,
      roughness: 0.42,
      transparent: true,
      opacity: 0.34,
      depthWrite: false
    }),
    blockSolid: new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.74,
      roughness: 0.38
    }),
    liner: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.85,
      roughness: 0.25,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false
    }),
    head: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.78,
      roughness: 0.32,
      transparent: true,
      opacity: 0.38,
      depthWrite: false
    }),
    valveCover: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.55,
      roughness: 0.35
    }),
    gasket: new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.85,
      roughness: 0.28
    }),
    crank: new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.88,
      roughness: 0.28
    }),
    journal: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.96,
      roughness: 0.14
    }),
    conrod: new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.86,
      roughness: 0.26
    }),
    piston: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.9,
      roughness: 0.22
    }),
    ring: new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      metalness: 0.98,
      roughness: 0.1
    }),
    ringOil: new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.7,
      roughness: 0.4
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.9,
      roughness: 0.22
    }),
    intake: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.62,
      roughness: 0.32
    }),
    intakeMetal: new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      metalness: 0.75,
      roughness: 0.28
    }),
    exhaust: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.82,
      roughness: 0.32,
      emissive: 0x000000,
      emissiveIntensity: 0
    }),
    turboCold: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.92,
      roughness: 0.18
    }),
    turboHot: new THREE.MeshStandardMaterial({
      color: 0x57534e,
      metalness: 0.76,
      roughness: 0.55,
      emissive: 0x000000,
      emissiveIntensity: 0
    }),
    flywheel: new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.85,
      roughness: 0.34
    }),
    oilPan: new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.68,
      roughness: 0.45
    }),
    valveIn: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.86,
      roughness: 0.22
    }),
    valveEx: new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      metalness: 0.86,
      roughness: 0.22
    }),
    spark: new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      metalness: 0.1,
      roughness: 0.45
    }),
    fuelRail: new THREE.MeshStandardMaterial({
      color: 0xef4444,
      metalness: 0.82,
      roughness: 0.24
    }),
    flame: new THREE.MeshBasicMaterial({
      color: 0xffaa22,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    propeller: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.45,
      roughness: 0.45
    })
  };
}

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
