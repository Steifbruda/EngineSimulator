import * as THREE from '../vendor/three/three.module.min.js';
import { mergeGeometries } from '../vendor/three/BufferGeometryUtils.js';
import { grainTexture, surfaceGeometry } from './engine-surfaces.js?v=20270102e';
import { refineToyota2Jz } from './toyota-2jz.js?v=20270102e';

const CASE = /^(engine_block|crankcase(?:_(?:left|right))?|rotor_housing(?:_\d+)?|side_housing_\w+)$/;
const SECTION_HOUSING = /^(engine_block|crankcase(?:_(?:left|right))?|rotor_housing(?:_\d+)?|side_housing_\w+|(?:cylinder|cylinder_head|valve_cover|intake_rocker_box|exhaust_rocker_box)(?:_\d+)?|oil_pan|timing_cover|front_cover|nose_case|blower_case)$/;
const STEEL = { color: 0xb6babd, metalness: 0.76, roughness: 0.41, grain: 0.13 };
const ALUMINUM = { color: 0x9a9a91, metalness: 0.56, roughness: 0.72, grain: 0.53 };
const IRON = { color: 0x5e5a56, metalness: 0.33, roughness: 0.85, grain: 0.77 };
const EXHAUST = { color: 0x696059, metalness: 0.48, roughness: 0.79, grain: 0.55, hot: true };
const PISTON = { color: 0xbcbab1, metalness: 0.56, roughness: 0.48, grain: 0.12 };
const SUMP = { color: 0x43484b, metalness: 0.35, roughness: 0.67, grain: 0.24 };
const COVER = { metalness: 0.20, roughness: 0.53, grain: 0.24 };

function architecture(root, parts) {
  const { cycle, cyl = [] } = root.userData.meta;
  const angles = cyl.map((c) => Math.abs(c.b || 0));
  if (parts.some((obj) => obj.userData.k?.t === 'orb')) return 'rotary';
  if (angles.some((angle) => angle > Math.PI / 2 + 0.05)) return 'radial';
  if (angles.length && angles.every((angle) => Math.abs(angle - Math.PI / 2) < 0.055)) return 'boxer';
  if (/^w(?:12|16)-/.test(root.name) || (angles.some((angle) => angle > 0.3) && cyl.some((c) => c.y0))) return 'w';
  if (angles.some((angle) => angle > 0.05)) return cycle === 360 ? 'v-two-stroke' : 'v';
  if (cyl.some((c) => c.y0)) return 'vr';
  return cycle === 360 ? 'two-stroke' : 'inline';
}

function finishFor(obj, kind) {
  const id = obj.userData.partId;
  const material = obj.material.name;
  if (CASE.test(id)) {
    if (/^side_housing_/.test(id) || /^grauguss$/.test(material)) return IRON;
    return ALUMINUM;
  }
  if (/^cylinder_\d+$/.test(id)) return kind === 'radial' || material === 'stahl_dunkel' ? IRON : ALUMINUM;
  if (/^(cylinder_head|intake_rocker_box|exhaust_rocker_box|intake_manifold|compressor_housing)(?:_\d+)?$/.test(id)) {
    return /kunststoff|carbon/.test(material) ? COVER : ALUMINUM;
  }
  if (/^(timing_cover|front_cover|nose_case|blower_case)$/.test(id)) return ALUMINUM;
  if (/^valve_cover(?:_\d+)?$/.test(id)) return COVER;
  if (id === 'oil_pan') return SUMP;
  if (/^(exhaust_manifold|turbine_housing|expansion_chamber|exhaust_header)(?:_\d+)?$/.test(id)) return EXHAUST;
  if (/^(crankshaft(?:_\d+)?|eccentric_shaft|fuel_rail|throttle_body)$/.test(id)) return STEEL;
  if (/^piston_\d+$/.test(id)) return PISTON;
  if (/^rotor_\d+$/.test(id)) return IRON;
  return null;
}

// Each rib is projected onto its own casting, so it follows the wall rather
// than bridging cooling fins, separate cylinder banks, or rotor housings.
function ribsOnCasting(obj, box, kind, pistonCenters) {
  const id = obj.userData.partId;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = THREE.MathUtils.clamp(Math.min(size.x, size.y, size.z) * 0.028, 0.0015, 0.005);
  const ray = new THREE.Raycaster();
  const inverse = obj.matrixWorld.clone().invert();
  const pieces = [];
  const project = (axis, side, point) => {
    const inward = new THREE.Vector3().setComponent(axis, -side);
    ray.set(point.clone().setComponent(axis, center.getComponent(axis) + side * size.getComponent(axis)), inward);
    const hit = ray.intersectObject(obj, false)[0];
    if (!hit || (hit.point.getComponent(axis) - center.getComponent(axis)) * side < 0) return null;
    return hit.point.addScaledVector(inward, radius * 0.34);
  };
  const add = (geometry) => {
    pieces.push(surfaceGeometry(geometry.applyMatrix4(inverse), obj.matrixWorld));
    geometry.dispose();
  };
  const addRib = (axis, side, from, to) => {
    let longest = [];
    let run = [];
    for (let i = 0; i <= 9; i++) {
      const point = project(axis, side, from.clone().lerp(to, i / 9));
      const previous = run.at(-1);
      if (!point || (previous && Math.abs(point.getComponent(axis) - previous.getComponent(axis)) > radius * 4)) run = [];
      if (point) run.push(point);
      if (run.length > longest.length) longest = run;
    }
    if (longest.length >= 4) {
      const bury = new THREE.Vector3().setComponent(axis, -side * radius);
      longest[0].add(bury);
      longest.at(-1).add(bury);
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(longest), 10, radius, 8, false));
    }
  };

  if (kind === 'radial' && id === 'crankcase') {
    // Radial webs sit between the cylinder roots on the crankcase face.
    for (let i = 0; i < pistonCenters.length; i++) {
      const angle = (i + 0.5) * 2 * Math.PI / pistonCenters.length;
      const dy = Math.cos(angle) * size.y;
      const dz = Math.sin(angle) * size.z;
      addRib(0, -1,
        new THREE.Vector3(0, center.y + dy * 0.21, center.z + dz * 0.21),
        new THREE.Vector3(0, center.y + dy * 0.42, center.z + dz * 0.42));
    }
  } else if (kind === 'rotary' && /^rotor_housing(?:_\d+)?$/.test(id)) {
    // Short, separate reinforcements leave the iron side plates readable.
    for (const side of [-1, 1]) {
      for (const offset of [-0.20, 0.18]) {
        const y = center.y + size.y * offset;
        addRib(2, side, new THREE.Vector3(center.x - size.x * 0.30, y, 0), new THREE.Vector3(center.x + size.x * 0.30, y, 0));
      }
    }
  } else if (kind === 'boxer' && id === 'engine_block') {
    // Low ribs across the top of the split crankcase, between the banks.
    for (const offset of [-0.28, 0.12, 0.31]) {
      const x = center.x + size.x * offset;
      addRib(1, 1, new THREE.Vector3(x, 0, center.z - size.z * 0.17), new THREE.Vector3(x, 0, center.z + size.z * 0.17));
    }
  } else if (/^crankcase_(left|right)$/.test(id)) {
    const side = id.endsWith('left') ? -1 : 1;
    // Short reinforcing webs on each half of a split two-stroke crankcase.
    for (const z of [-0.22, 0.18]) {
      addRib(0, side,
        new THREE.Vector3(0, center.y - 0.27 * size.y, center.z + z * size.z),
        new THREE.Vector3(0, center.y + 0.24 * size.y, center.z + (z + 0.08) * size.z));
    }
  } else if (id === 'engine_block') {
    const stations = [...new Set(pistonCenters.map((p) => Math.round(p.x * 500) / 500))].sort((a, b) => a - b);
    const ribs = stations.length > 1
      ? stations.slice(1).map((x, i) => (x + stations[i]) / 2).filter((x, i, all) => i === 0 || x - all[i - 1] > radius * 3)
      : [-0.22, 0.22].map((x) => center.x + x * size.x);
    for (const side of [-1, 1]) {
      for (const x of ribs) {
        addRib(2, side,
          new THREE.Vector3(x, box.min.y + 0.14 * size.y, 0),
          new THREE.Vector3(x + size.x * 0.025, box.min.y + 0.56 * size.y, 0));
      }
    }
  }
  if (!pieces.length && /^(engine_block|crankcase_(left|right))$/.test(id)) {
    const axis = id === 'engine_block' ? 2 : 0;
    const side = id.endsWith('left') ? -1 : 1;
    const direction = new THREE.Vector3().setComponent(axis, side);
    const orientation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    for (const offset of [-0.22, 0.22]) {
      const along = axis === 2 ? 0 : 2;
      const target = center.clone().setComponent(along, center.getComponent(along) + offset * size.getComponent(along));
      const seat = project(axis, side, target);
      if (!seat) continue;
      const collar = [[2.3, -1.0], [2.4, 0.0], [2.0, 0.85], [1.15, 0.85], [0.85, 0.35], [0, 0.35]];
      const geometry = new THREE.LatheGeometry(collar.map(([r, h]) => new THREE.Vector2(r * radius, h * radius)), 18);
      add(geometry.applyQuaternion(orientation).translate(seat.x, seat.y, seat.z));
    }
  }
  return pieces;
}

function sectionProfile(kind, parts, bounds, pistons) {
  const normal = new THREE.Vector3(0, 0, 1);
  const cylinder = bounds.get(pistons[0]);
  const rotor = parts.find((obj) => /^rotor_housing(?:_1)?$/.test(obj.userData.partId));
  let depth = cylinder ? cylinder.getCenter(new THREE.Vector3()).z + 0.11 * cylinder.getSize(new THREE.Vector3()).z : 0.009;
  if (kind === 'boxer') {
    normal.set(0, 1, 0);
    depth = cylinder ? cylinder.getCenter(new THREE.Vector3()).y + 0.14 * cylinder.getSize(new THREE.Vector3()).y : 0.012;
  } else if (['v', 'v-two-stroke', 'w', 'rotary', 'radial'].includes(kind)) {
    normal.set(-1, 0, 0);
    const rotorBox = bounds.get(rotor);
    if (rotorBox) {
      depth = -THREE.MathUtils.lerp(rotorBox.min.x, rotorBox.max.x, 0.26);
    } else if (cylinder) {
      const near = Math.min(...pistons.map((obj) => bounds.get(obj).getCenter(new THREE.Vector3()).x));
      depth = -(near + cylinder.getSize(new THREE.Vector3()).x * 0.12);
    } else {
      depth = 0.01;
    }
  } else if (kind === 'vr') {
    depth = 0.008;
  }
  const housing = parts.filter((obj) => obj.userData.housing && SECTION_HOUSING.test(obj.userData.partId));
  const whole = parts.filter((obj) => {
    const { partId, group, k } = obj.userData;
    if (kind === 'rotary') return k?.t === 'orb';
    if (group !== 'Kurbeltrieb') return false;
    if (normal.x !== 0) {
      if (/^(crankshaft|crank_assembly)/.test(partId) && kind !== 'radial') return false;
      const box = bounds.get(obj);
      return -box.max.x <= depth;
    }
    return true;
  });
  return {
    kind, normal, depth, intactParts: whole,
    parts: housing.map((obj) => ({
      obj, source: obj.geometry,
      color: finishFor(obj, kind) === IRON ? 0x99958d : /^oil_pan|^valve_cover/.test(obj.userData.partId) ? 0x9b9e9a : 0xb4b5ad
    }))
  };
}

export function refineEngine(scene) {
  const toyota = refineToyota2Jz(scene);
  if (toyota) return toyota;
  let root = null;
  const parts = [];
  scene.traverse((obj) => {
    if (obj.userData.meta?.cyl) root = obj;
    if (obj.isMesh && obj.userData.partId && obj.material?.isMeshStandardMaterial) parts.push(obj);
  });
  if (!root || !parts.length) return null;
  scene.updateMatrixWorld(true);
  const kind = architecture(root, parts);
  const pistons = parts.filter((obj) => /^piston_\d+$/.test(obj.userData.partId));
  const bounds = new Map(parts.map((obj) => {
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
    return [obj, obj.geometry.boundingBox.clone().applyMatrix4(obj.matrixWorld)];
  }));
  const centers = pistons.map((obj) => bounds.get(obj).getCenter(new THREE.Vector3()));
  const profile = sectionProfile(kind, parts, bounds, pistons);
  const grain = grainTexture();
  const originals = new Set();
  const geometries = new Set();
  const replacements = new Map();
  for (const obj of parts) {
    const finish = finishFor(obj, kind);
    const original = obj.material;
    const source = obj.geometry;
    if (!finish || original.map || original.normalMap || original.vertexColors || !source.attributes.normal) continue;

    const detail = CASE.test(obj.userData.partId) ? ribsOnCasting(obj, bounds.get(obj), kind, centers) : [];
    const heat = finish.hot ? (point) => 0.38 + 0.40 * Math.sin(point.x * 34 + point.y * 19) ** 2 : false;
    const surface = surfaceGeometry(source, obj.matrixWorld, heat);
    if (detail.length) {
      obj.geometry = mergeGeometries([surface, ...detail]);
      surface.dispose();
      for (const rib of detail) rib.dispose();
    } else {
      obj.geometry = surface;
    }
    geometries.add(source);

    if (!replacements.has(original)) replacements.set(original, new Map());
    const byFinish = replacements.get(original);
    if (!byFinish.has(finish)) {
      const material = original.clone();
      if (finish.color !== undefined) material.color.setHex(finish.color);
      material.metalness = finish.metalness;
      material.roughness = finish.roughness;
      material.normalMap = grain;
      material.normalScale.setScalar(finish.grain);
      material.vertexColors = true;
      byFinish.set(finish, material);
    }
    obj.material = byFinish.get(finish);
    originals.add(original);
  }
  scene.traverse((obj) => {
    originals.delete(obj.material);
    geometries.delete(obj.geometry);
  });
  for (const material of originals) material.dispose();
  profile.ownedSources = [];
  for (const { source } of profile.parts) {
    if (geometries.delete(source)) profile.ownedSources.push(source);
  }
  for (const geometry of geometries) geometry.dispose();
  if (!replacements.size) grain.dispose();
  return profile;
}
