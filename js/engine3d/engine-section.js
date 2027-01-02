import * as THREE from '../vendor/three/three.module.min.js';

// GLB vertices can be split at hard edges or normals. Join the projected
// triangle edges at a two-micrometre tolerance in model space.
function sectionContours(geometry, toModel, depth) {
  const { position } = geometry.attributes;
  const { index } = geometry;
  const vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const points = new Map();
  const adjacency = new Map();
  const count = index ? index.count : position.count;
  for (let i = 0; i < count; i += 3) {
    for (let j = 0; j < 3; j++) {
      vertices[j].fromBufferAttribute(position, index ? index.getX(i + j) : i + j).applyMatrix4(toModel);
    }
    const ends = [];
    for (let j = 0; j < 3; j++) {
      const a = vertices[j];
      const b = vertices[(j + 1) % 3];
      if ((a.z < depth) === (b.z < depth)) continue;
      const t = (depth - a.z) / (b.z - a.z);
      const point = new THREE.Vector2(THREE.MathUtils.lerp(a.x, b.x, t), THREE.MathUtils.lerp(a.y, b.y, t));
      const key = `${Math.round(point.x / 0.000002)},${Math.round(point.y / 0.000002)}`;
      if (!points.has(key)) points.set(key, point);
      ends.push(key);
    }
    if (ends.length !== 2 || ends[0] === ends[1]) continue;
    const [a, b] = ends;
    if (!adjacency.has(a)) adjacency.set(a, new Set());
    if (!adjacency.has(b)) adjacency.set(b, new Set());
    adjacency.get(a).add(b);
    adjacency.get(b).add(a);
  }

  const contours = [];
  const visited = new Set();
  // Follow open chains first so they cannot be mistaken for closed contours.
  const starts = [...adjacency.keys()].sort((a, b) => adjacency.get(a).size - adjacency.get(b).size);
  for (const start of starts) {
    if (visited.has(start)) continue;
    let node = start;
    let previous;
    let closedContour = true;
    const ring = [];
    while (node !== undefined && !visited.has(node)) {
      visited.add(node);
      ring.push(points.get(node));
      const neighbors = adjacency.get(node);
      if (neighbors.size !== 2) closedContour = false;
      const next = [...neighbors].find((key) => key !== previous);
      previous = node;
      node = next;
    }
    if (closedContour && node === start && ring.length >= 3 && Math.abs(THREE.ShapeUtils.area(ring)) > 1e-8) {
      contours.push(ring);
    }
  }
  return contours;
}

function contains(polygon, point) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < a.x + (b.x - a.x) * (point.y - a.y) / (b.y - a.y)) {
      inside = !inside;
    }
  }
  return inside;
}

export function sectionSurface(geometry, toModel, depth) {
  const rings = sectionContours(geometry, toModel, depth)
    .map((points) => ({ points, area: Math.abs(THREE.ShapeUtils.area(points)), parent: -1, level: 0 }))
    .sort((a, b) => b.area - a.area);
  rings.forEach((ring, i) => {
    for (let j = i - 1; j >= 0; j--) {
      if (!contains(rings[j].points, ring.points[0])) continue;
      ring.parent = j;
      ring.level = rings[j].level + 1;
      break;
    }
  });
  const positions = [];
  rings.forEach(({ points, level }, i) => {
    if (level % 2 !== 0) return;
    const holes = rings.filter((ring) => ring.parent === i).map((ring) => ring.points);
    const triangles = THREE.ShapeUtils.triangulateShape(points, holes);
    const vertices = points.concat(...holes);
    for (const triangle of triangles) {
      for (const j of triangle) {
        const { x, y } = vertices[j];
        positions.push(x, y, depth - 0.00007);
      }
    }
  });
  if (!positions.length) return null;
  const cap = new THREE.BufferGeometry();
  cap.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  cap.computeVertexNormals();
  return cap.applyMatrix4(toModel.clone().invert());
}

// The section meshes are owned by their source parts, so hiding, isolating,
// exploding, replacing or disposing a part also affects its cut face.
export function addEngineSection(model, profile) {
  const forward = new THREE.Vector3(0, 0, 1);
  const rotation = new THREE.Quaternion().setFromUnitVectors(forward, profile.normal || forward);
  const frame = new THREE.Matrix4().makeRotationFromQuaternion(rotation.invert());
  const faces = profile.parts.map(({ obj, source, color }) => {
    const material = new THREE.MeshStandardMaterial({ color, metalness: 0.28, roughness: 0.54, side: THREE.DoubleSide });
    const cap = new THREE.Mesh(new THREE.BufferGeometry(), material);
    cap.name = `${obj.name}_section`;
    cap.userData.sectionSurface = true;
    cap.visible = false;
    obj.add(cap);
    return { obj, source, cap, offset: null };
  });
  const section = { frame, faces };
  updateEngineSection(model, profile, section);
  return section;
}

export function updateEngineSection(model, profile, section) {
  model.updateWorldMatrix(true, true);
  const toFrame = section.frame.clone().multiply(model.matrixWorld.clone().invert());
  const partMatrix = new THREE.Matrix4();
  for (const face of section.faces) {
    partMatrix.multiplyMatrices(toFrame, face.obj.matrixWorld);
    // Explosion moves castings but does not rotate them. Only motion along
    // the section normal changes their contour in local coordinates.
    const offset = partMatrix.elements[14];
    if (face.offset !== null && Math.abs(offset - face.offset) < 0.000002) continue;
    face.offset = offset;
    const geometry = sectionSurface(face.source || face.obj.geometry, partMatrix, profile.depth);
    face.cap.geometry.dispose();
    face.cap.geometry = geometry || new THREE.BufferGeometry();
    face.cap.visible = Boolean(geometry);
  }
}
