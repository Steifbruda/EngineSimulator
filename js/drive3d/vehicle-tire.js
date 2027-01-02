import * as THREE from '../vendor/three/three.module.min.js';
import { mergeGeometries } from '../vendor/three/BufferGeometryUtils.js';

const TREAD = {
  sport: { channels: [-0.56, -0.19, 0.19, 0.56], rows: 48, crown: 0.012, cut: 0.006, roughness: 0.92, shoulder: 0.095, slant: 1.7 },
  track: { channels: [-0.38, 0, 0.38], rows: 40, crown: 0.009, cut: 0.0045, roughness: 0.86, shoulder: 0.065, slant: 2.6 },
  touring: { channels: [-0.55, -0.17, 0.17, 0.55], rows: 56, crown: 0.015, cut: 0.0065, roughness: 0.93, shoulder: 0.10, slant: 1.0 },
  classic: { channels: [-0.54, 0, 0.54], rows: 52, crown: 0.021, cut: 0.0055, roughness: 0.94, shoulder: 0.12, slant: 0.65 },
  utility: { channels: [-0.32, 0.32], rows: 30, crown: 0.016, cut: 0.010, roughness: 0.95, shoulder: 0.22, slant: 1.2, zigzag: 0.65 },
  freight: { channels: [-0.61, -0.29, 0, 0.29, 0.61], rows: 48, crown: 0.008, cut: 0.009, roughness: 0.95, shoulder: 0.15, slant: 0.38, zigzag: 0.42 },
  bike: { channels: [], rows: 28, crown: 0.047, cut: 0, roughness: 0.91, shoulder: 0.21, slant: 2.2, zigzag: 0.42 },
  moped: { channels: [0], rows: 38, crown: 0.018, cut: 0.003, roughness: 0.95, shoulder: 0.17, slant: 1.5, zigzag: 0.54 },
  kart: { channels: [-0.43, 0, 0.43], rows: 42, crown: 0.005, cut: 0.0035, roughness: 0.88, shoulder: 0.15, slant: 1.55 },
  offroad: { channels: [], rows: 18, crown: 0.016, cut: 0, roughness: 0.97, shoulder: 0.23, slant: 1.15, zigzag: 0.8 }
};

export function roadTireMaterial(type = 'sport') {
  const { rows, roughness: surfaceRoughness, shoulder: widthAtEdge, slant, zigzag = 0 } = TREAD[type];
  const width = 512;
  const height = 128;
  const normal = new Uint8Array(width * height * 4);
  const roughness = new Uint8Array(normal.length);

  const relief = (u, v) => {
    const across = (v - 0.5) * 2;
    const shoulder = Math.abs(across);
    if (v < 0.17 || v > 0.83) {
      // Umlaufende feine Formrippen auf der Flanke.
      return 0.10 * Math.cos(v * Math.PI * 94);
    }
    const phase = u * rows + across * (slant + shoulder * 2.4) + (across > 0 ? 0.33 : 0)
      + zigzag * Math.sin(across * Math.PI * 3);
    const distance = Math.abs(phase - Math.round(phase));
    const opening = shoulder > 0.51 ? widthAtEdge : widthAtEdge * 0.52;
    // Beim Offroad-Rad stammen die Profilblöcke aus der Geometrie.
    const centerBlank = type === 'offroad' ? 0
      : type === 'bike' ? THREE.MathUtils.smoothstep(shoulder, 0.06, 0.30) : 1;
    return -0.95 * centerBlank * (1 - THREE.MathUtils.smoothstep(distance, opening * 0.27, opening + 0.09));
  };
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const i = (y * width + x) * 4;
      const grain = (((Math.imul(x + 13, 73856093) ^ Math.imul(y + 17, 19349663)) >>> 5) & 31) / 31;
      const du = (relief(u - 1 / width, v) - relief(u + 1 / width, v)) * 65;
      const dv = (relief(u, v - 1 / height) - relief(u, v + 1 / height)) * 49;
      normal.set([128 + du + (grain - 0.5) * 9, 128 + dv, 242, 255], i);
      const value = 232 + grain * 16 + Math.min(7, -relief(u, v) * 9);
      roughness.set([255, value, 255, 255], i);
    }
  }
  const map = (data, name) => {
    const texture = new THREE.DataTexture(data, width, height);
    texture.name = name;
    texture.wrapS = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  };

  return new THREE.MeshStandardMaterial({
    name: 'Straßenreifen – Gummimischung',
    color: 0x26292b,
    roughness: surfaceRoughness,
    metalness: 0,
    vertexColors: type !== 'offroad',
    normalMap: map(normal, 'Reifen – Querrillen und Formrippen'),
    normalScale: new THREE.Vector2(0.78, 0.78),
    roughnessMap: map(roughness, 'Reifen – Gummi und Profilgrund')
  });
}

// Profilgeometrie in der Radebene XY. Die vier Hauptrillen sind vertieft,
// die feinen Querrillen laufen als Textur mit der Lauffläche um das Rad.
export function roadTireGeometry(radius, bead, halfWidth, offset, type = 'sport') {
  const { channels, crown: curvature, cut, zigzag = 0 } = TREAD[type];
  const sidewallHeight = radius - bead;
  const crownDrop = Math.min(curvature, 0.52 * sidewallHeight);
  const profile = [
    [-0.86, bead, 0.78], [-0.90, bead + sidewallHeight * 0.10, 0.87],
    [-0.96, bead + sidewallHeight * 0.26, 0.92], [-1, bead + sidewallHeight * 0.44, 1],
    [-0.96, radius - Math.max(crownDrop * 0.81, sidewallHeight * 0.20), 1],
    [-0.86, radius - Math.max(crownDrop * 0.71, sidewallHeight * 0.10), 1]
  ];
  const crown = (z) => radius - z ** 2 * crownDrop;
  const tread = [[-0.78, crown(-0.78), 1], [0.78, crown(0.78), 1]];
  if (!channels.includes(0)) tread.push([0, radius, 1]);
  if (type === 'bike') {
    for (const z of [-0.58, -0.36, -0.18, 0.18, 0.36, 0.58]) tread.push([z, crown(z), 1]);
  }
  for (const z of channels) {
    const groove = type === 'utility' ? 0.059 : (Math.abs(z) > 0.3 ? 0.030 : 0.037);
    tread.push([z - groove, crown(z - groove), 1], [z - groove * 0.62, crown(z) - cut, 0.53],
      [z + groove * 0.62, crown(z) - cut, 0.53], [z + groove, crown(z + groove), 1]);
  }
  profile.push(...tread.sort((a, b) => a[0] - b[0]), ...profile.slice(0, 6).reverse().map(([z, r, shade]) => [-z, r, shade]));
  const geometry = new THREE.LatheGeometry(profile.map(([z, r]) => new THREE.Vector2(r, z * halfWidth + offset)), 80)
    .rotateX(Math.PI / 2);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  const uv = geometry.attributes.uv;
  const positions = geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const j = i % profile.length;
    const [z, , shade] = profile[j];
    // UVs progress along the profile, including both vertical sidewalls.
    const v = j < 6 ? j * 0.038 : j >= profile.length - 6 ? 1 - (profile.length - 1 - j) * 0.038 : 0.5 + z * 0.36;
    uv.setY(i, v);
    colors.fill(shade, i * 3, i * 3 + 3);
    if (zigzag && j >= 6 && j < profile.length - 6 && shade < 1) {
      const step = uv.getX(i) * 20;
      const wave = 1 - 4 * Math.abs(step - Math.floor(step) - 0.5);
      positions.setZ(i, positions.getZ(i) + halfWidth * 0.037 * zigzag * wave);
    }
  }
  if (zigzag) geometry.computeVertexNormals();
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

// Vermisst das vorhandene Rad in Metern und bringt das Profil in dessen
// Mesh-Koordinaten zurück. Damit bleiben auch quantisierte GLBs maßhaltig.
export function fitRoadTire(mesh, wheel, type, { radius, dual = false, rotation = wheel.getWorldQuaternion(new THREE.Quaternion()) } = {}) {
  const wheelFrame = new THREE.Matrix4().compose(
    wheel.getWorldPosition(new THREE.Vector3()), rotation, new THREE.Vector3(1, 1, 1)
  );
  const toWheel = wheelFrame.invert().multiply(mesh.matrixWorld);
  const vertices = mesh.geometry.attributes.position;
  const point = new THREE.Vector3();
  const bounds = new THREE.Box3();
  let bead = Infinity;
  for (let i = 0; i < vertices.count; i++) {
    point.fromBufferAttribute(vertices, i).applyMatrix4(toWheel);
    bounds.expandByPoint(point);
    bead = Math.min(bead, Math.hypot(point.x, point.y));
  }
  const rollingRadius = radius ?? -bounds.min.y;
  const width = bounds.max.z - bounds.min.z;
  const offset = (bounds.max.z + bounds.min.z) * 0.5;
  const fit = (halfWidth, z) => roadTireGeometry(rollingRadius, bead - 0.001, halfWidth, z, type);
  if (!dual) return fit(width * 0.5, offset).applyMatrix4(toWheel.invert());

  const gap = Math.min(0.021, width * 0.05);
  const widthEach = (width - gap) * 0.5;
  const spacing = (widthEach + gap) * 0.5;
  const tires = [fit(widthEach * 0.5, offset - spacing), fit(widthEach * 0.5, offset + spacing)];
  const geometry = mergeGeometries(tires).applyMatrix4(toWheel.invert());
  for (const tire of tires) tire.dispose();
  return geometry;
}
