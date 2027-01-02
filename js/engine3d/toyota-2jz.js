import * as THREE from '../vendor/three/three.module.min.js';
import { mergeGeometries } from '../vendor/three/BufferGeometryUtils.js';
import { grainTexture, surfaceGeometry } from './engine-surfaces.js?v=20270102e';

const ID = 'toyota-2jz-gte';
const CAST = { color: 0x52514e, metalness: 0.28, roughness: 0.86, grain: 0.8 };
const ALUMINUM = { color: 0xa2a19a, metalness: 0.58, roughness: 0.69, grain: 0.48 };
const STEEL = { color: 0xc3c6c7, metalness: 0.82, roughness: 0.36, grain: 0.14 };
const EXHAUST = { color: 0x60564e, metalness: 0.46, roughness: 0.82, grain: 0.65, hot: true };
const FINISHES = [
  [/^engine_block$/, CAST],
  [/^oil_pan$/, { color: 0x363a3c, metalness: 0.3, roughness: 0.57, grain: 0.18 }],
  [/^valve_cover$/, { color: 0x803633, metalness: 0.16, roughness: 0.58, grain: 0.32 }],
  [/^(cylinder_head|timing_cover|intake_manifold|compressor_housing_\d+|water_pump_housing)$/, ALUMINUM],
  [/^(crankshaft|throttle_body|fuel_rail|charge_pipe_cold)$/, STEEL],
  [/^piston_\d+$/, { color: 0xb5b5ad, metalness: 0.62, roughness: 0.48, grain: 0.12 }],
  [/^(exhaust_manifold|turbine_housing|turbo_center_housing)_\d+$/, EXHAUST]
];

const SECTION_TINTS = {
  engine_block: 0x9e9a91,
  cylinder_head: 0xc7c8c0,
  valve_cover: 0xb9b5b0,
  oil_pan: 0x888c8b,
  timing_cover: 0xb8bab4,
  valve_cover_gasket: 0x434346
};

// Verstärkungen folgen dem Übergang zwischen Zylinderwand und Kurbelgehäuse.
// Alle Maße beziehen sich auf die unveränderten GLB-Bohrungsmitten und Flansche.
function castingDetails(block) {
  const pieces = [];
  for (const side of [-1, 1]) {
    const rib = new THREE.Shape();
    for (const [i, [y, z]] of [
      [-0.051, 0.094], [-0.05, 0.104], [-0.017, 0.111], [0.028, 0.105],
      [0.09, 0.081], [0.163, 0.070], [0.172, 0.064], [0.081, 0.061], [0.008, 0.092]
    ].entries()) {
      if (i === 0) rib.moveTo(y, z * side);
      else rib.lineTo(y, z * side);
    }
    rib.closePath();
    const web = new THREE.ExtrudeGeometry(rib, {
      depth: 0.008, bevelEnabled: true, bevelSize: 0.0016, bevelThickness: 0.0016, bevelSegments: 2, steps: 1
    });
    // ExtrudeGeometry liegt zunächst in XY. Die Verstärkung läuft quer zu X.
    web.rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
    for (const x of [-0.235, -0.141, -0.047, 0.047, 0.141, 0.235]) {
      pieces.push(web.clone().translate(x - 0.004, 0, 0));
    }
    web.dispose();

    for (const [y, z, width] of [[-0.052, 0.096, 0.016], [0.204, 0.064, 0.014]]) {
      const rail = new THREE.Shape();
      rail.moveTo(-0.287, y - 0.004);
      rail.lineTo(0.287, y - 0.004);
      rail.lineTo(0.291, y);
      rail.lineTo(0.287, y + 0.004);
      rail.lineTo(-0.287, y + 0.004);
      rail.closePath();
      pieces.push(new THREE.ExtrudeGeometry(rail, {
        depth: width, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 2
      }).translate(0, 0, side > 0 ? z - width / 2 : -z - width / 2));
    }

    for (const x of [-0.193, 0.192]) {
      const profile = [
        [0.018, 0], [0.019, 0.004], [0.017, 0.010], [0.014, 0.012],
        [0.008, 0.012], [0.0065, 0.010], [0.0065, 0.004], [0, 0.004]
      ].map(([r, h]) => new THREE.Vector2(r, h));
      pieces.push(new THREE.LatheGeometry(profile, 24)
        .rotateX(side * Math.PI / 2).translate(x, -0.009, side * 0.096));
    }
  }
  const inverse = block.matrixWorld.clone().invert();
  return pieces.map((piece) => {
    const detail = surfaceGeometry(piece.applyMatrix4(inverse), block.matrixWorld);
    piece.dispose();
    return detail;
  });
}

export function refineToyota2Jz(scene) {
  const root = scene.getObjectByName(ID);
  const block = root?.getObjectByName('engine_block');
  if (!root?.userData.parts || !block?.isMesh) return null;

  scene.updateMatrixWorld(true);
  const grain = grainTexture();
  const originalGeometries = new Set();
  const originalMaterials = new Set();
  const sectionParts = [];
  const intactParts = [];
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const id = obj.userData.partId;
    if (Object.hasOwn(SECTION_TINTS, id)) sectionParts.push({ obj, color: SECTION_TINTS[id] });
    if (obj.userData.group === 'Kurbeltrieb') intactParts.push(obj);
    const finish = FINISHES.find(([match]) => match.test(id))?.[1];
    if (!finish) return;
    originalGeometries.add(obj.geometry);
    originalMaterials.add(obj.material);
    const surface = surfaceGeometry(obj.geometry, obj.matrixWorld, finish.hot);
    if (obj === block) {
      const pieces = [surface, ...castingDetails(block)];
      obj.geometry = mergeGeometries(pieces);
      for (const piece of pieces) piece.dispose();
    } else {
      obj.geometry = surface;
    }
    obj.material = obj.material.clone();
    obj.material.color.setHex(finish.color);
    obj.material.metalness = finish.metalness;
    obj.material.roughness = finish.roughness;
    obj.material.normalMap = grain;
    obj.material.normalScale.setScalar(finish.grain);
    obj.material.vertexColors = true;
  });
  scene.traverse((obj) => {
    originalGeometries.delete(obj.geometry);
    originalMaterials.delete(obj.material);
  });
  for (const geometry of originalGeometries) geometry.dispose();
  for (const material of originalMaterials) material.dispose();
  return { kind: 'inline', normal: new THREE.Vector3(0, 0, 1), depth: 0.014, parts: sectionParts, intactParts };
}
