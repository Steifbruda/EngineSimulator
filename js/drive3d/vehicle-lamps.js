import * as THREE from '../vendor/three/three.module.min.js';
import { rearLensRegion } from './vehicle-finish.js?v=20270102e';

const OPTICS = {
  led: { tint: 0x7d1928, light: 0xae0717, roughness: 0.13, ribs: 15 },
  filament: { tint: 0x9d2217, light: 0x9d1109, roughness: 0.23, ribs: 22 },
  utility: { tint: 0x8e2222, light: 0xab0a13, roughness: 0.24, ribs: 12 }
};

function lensNormal({ ribs }, style) {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const vertical = Math.sin((x + 0.5) * 2 * Math.PI * ribs / size);
      const horizontal = Math.sin((y + 0.5) * 2 * Math.PI * 8 / size);
      data.set([128 + vertical * 34, 128 + horizontal * (style === 'filament' ? 8 : 24), 248, 255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.name = 'Rückleuchte – Prismenstruktur';
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function opticalMaterials(style) {
  const optics = OPTICS[style];
  const texture = lensNormal(optics, style);
  return {
    glass: new THREE.MeshPhysicalMaterial({
      name: 'Rückleuchtenabdeckung', color: optics.tint, roughness: optics.roughness,
      clearcoat: 0.76, clearcoatRoughness: 0.14, transparent: true, opacity: style === 'led' ? 0.24 : 0.32,
      depthWrite: false, normalMap: texture, normalScale: new THREE.Vector2(0.55, 0.55)
    }),
    reflector: new THREE.MeshStandardMaterial({
      name: 'Rückleuchtenreflektor', color: style === 'filament' ? 0x714449 : 0x37282d, metalness: 0.62, roughness: 0.34
    }),
    diffuser: new THREE.MeshStandardMaterial({
      name: 'Rücklicht-Diffusor', color: 0x5c111b, roughness: optics.roughness + 0.16, metalness: 0.06,
      toneMapped: false, normalMap: texture, normalScale: new THREE.Vector2(0.28, 0.28)
    }),
    light: optics.light
  };
}

function lampFace(width, height, round) {
  if (round) return new THREE.CircleGeometry(0.5, 40).scale(width, height, 1);
  const x = width * 0.5;
  const y = height * 0.5;
  const bevel = Math.min(x, y) * 0.28;
  const shape = new THREE.Shape();
  shape.moveTo(-x + bevel, -y).lineTo(x - bevel, -y).quadraticCurveTo(x, -y, x, -y + bevel)
    .lineTo(x, y - bevel).quadraticCurveTo(x, y, x - bevel, y)
    .lineTo(-x + bevel, y).quadraticCurveTo(-x, y, -x, y - bevel)
    .lineTo(-x, -y + bevel).quadraticCurveTo(-x, -y, -x + bevel, -y);
  const geometry = new THREE.ShapeGeometry(shape, 4);
  const uv = geometry.attributes.uv;
  const position = geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + position.getX(i) / width, 0.5 + position.getY(i) / height);
  return geometry;
}

function makeChamber(owner, rect, modules, { round = false, surface = () => rect.x, depth } = {}) {
  const toLocal = owner.matrixWorld.clone().invert();
  const point = new THREE.Vector3();
  for (const [name, scale, lift, material, emits] of [
    ['reflektor', 1, 0, modules.reflector, false],
    ['diffusor', 0.83, depth * 0.42, modules.diffuser, true],
    ['glas', 0.97, depth, modules.glass, false]
  ]) {
    const geometry = lampFace(rect.width * scale, rect.height * scale, round);
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const y = rect.y + position.getY(i);
      const z = rect.z - position.getX(i);
      point.set(surface(y, z) + lift, y, z).applyMatrix4(toLocal);
      position.setXYZ(i, point.x, point.y, point.z);
    }
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `${owner.name}_${name}`;
    mesh.userData.lightEmitter = emits;
    if (emits) mesh.userData.lightColor = modules.light;
    owner.add(mesh);
  }
}

function configureOriginal(owner, modules, replaced) {
  owner.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const material = modules.diffuser.clone();
    // Verwende die Kontur und Maskierung der importierten eigentlichen Lichtquelle.
    material.map = mesh.material.map;
    material.emissiveMap = mesh.material.emissiveMap;
    if (!mesh.geometry.attributes.uv) material.normalMap = null;
    replaced.add(mesh.material);
    mesh.material = material;
    mesh.userData.lightEmitter = true;
    mesh.userData.lightColor = modules.light;
  });
}

export function refineRearLights(root, profile, replaced) {
  const materials = opticalMaterials(profile.optics);
  if (profile.lens) {
    const [meshName, ...region] = profile.lens;
    const mesh = root.getObjectByName(meshName);
    if (mesh?.isMesh) {
      const prevMat = mesh.material;
      if (rearLensRegion(mesh, materials.glass, ...region) && mesh.material !== prevMat) {
        replaced.add(prevMat);
      }
    }
  }

  for (const key of ['light_tail', 'light_brake']) {
    const original = root.getObjectByName(key);
    if (!original) continue;
    if (!profile.chamber) {
      configureOriginal(original, materials, replaced);
      continue;
    }
    // Bei den prozeduralen Modellen ersetzt eine flache Optik die sichtbare
    // Leuchtfläche. Der ursprüngliche Körper dient weiter als Gehäuse.
    const housings = original.children.filter((mesh) => mesh.isMesh);
    if (key === 'light_brake') original.userData.baseIntensity = 0.54;
    for (const housing of housings) {
      const box = new THREE.Box3().setFromObject(housing, true);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      replaced.add(housing.material);
      housing.material = materials.reflector;
      makeChamber(original, { x: box.max.x + 0.0007, y: center.y, z: center.z, width: size.z, height: size.y },
        materials, { round: profile.chamber === 'round', depth: Math.min(size.y, size.z) * 0.09 });
    }
  }

  if (profile.modules) {
    const { shapes, lens, depth } = profile.modules;
    const cover = root.getObjectByName(lens);
    const ray = new THREE.Raycaster();
    const front = new THREE.Vector3(-1, 0, 0);
    const origin = new THREE.Vector3();
    for (const [key, x, y, z, width, height] of shapes) {
      const id = `light_${key}`;
      let owner = root.getObjectByName(id);
      if (!owner) {
        owner = new THREE.Group();
        owner.name = id;
        root.add(owner);
        owner.updateWorldMatrix(true, false);
      }
      for (const side of [-1, 1]) {
        const surface = (py, pz) => {
          if (!cover) return x;
          ray.set(origin.set(x + 0.3, py, pz), front);
          const hit = ray.intersectObject(cover, false)[0];
          return (hit?.point.x ?? x) + 0.001;
        };
        makeChamber(owner, { x, y, z: side * z, width, height }, materials, { surface, depth });
      }
    }
  }

  // Ein Material kann von mehreren eingebauten Optiken geteilt werden.
  // Die einheitliche Fahrzeug-Bereinigung übernimmt die tatsächlich benutzten Texturen.
  for (const material of [materials.glass, materials.reflector, materials.diffuser]) replaced.add(material);
}

export function legacyRearOptics(parts, replaced) {
  const { glass, reflector, diffuser } = opticalMaterials('led');
  let flatDiffuser = null;
  for (const [id, mesh] of parts) {
    if (!/^(tail_light_|brake_light_)/.test(id)) continue;
    replaced.add(mesh.material);
    if (mesh.geometry.attributes.uv) {
      mesh.material = diffuser;
    } else {
      if (!flatDiffuser) {
        flatDiffuser = diffuser.clone();
        flatDiffuser.normalMap = null;
        replaced.add(flatDiffuser);
      }
      mesh.material = flatDiffuser;
    }
    const geometry = mesh.geometry.clone();
    const vertices = geometry.attributes.position;
    const box = new THREE.Box3().setFromObject(mesh, true);
    const size = box.getSize(new THREE.Vector3());
    const uv = new Float32Array(vertices.count * 2);
    const point = new THREE.Vector3();
    for (let i = 0; i < vertices.count; i++) {
      point.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld);
      uv[i * 2] = (point.z - box.min.z) / Math.max(0.001, size.z);
      uv[i * 2 + 1] = (point.y - box.min.y) / Math.max(0.001, size.y);
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const cover = new THREE.Mesh(geometry, glass);
    cover.name = `${id}_glas`;
    cover.position.copy(mesh.worldToLocal(mesh.getWorldPosition(point).add(new THREE.Vector3(0.0018, 0, 0))));
    mesh.add(cover);
  }
  // Das Original besitzt separate Leuchtkörper und bereits modellierte Einfassungen.
  reflector.dispose();
  replaced.add(diffuser);
}
