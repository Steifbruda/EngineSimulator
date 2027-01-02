import * as THREE from '../vendor/three/three.module.min.js';

export function grainTexture() {
  const size = 128;
  const height = new Float32Array(size * size);
  let seed = 3921;
  for (let i = 0; i < height.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    height[i] = seed / 4294967296;
  }
  const sample = (x, y) => height[(y & (size - 1)) * size + (x & (size - 1))];
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      data[i] = 128 + (sample(x - 1, y) - sample(x + 1, y)) * 55;
      data[i + 1] = 128 + (sample(x, y - 1) - sample(x, y + 1)) * 55;
      data[i + 2] = 250;
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.name = '2JZ – Gussstruktur';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

// Pro Dreieck auf die am wenigsten verzerrte Ebene projizieren. Die Kachelung
// bleibt über unterschiedlich quantisierte GLB-Meshes hinweg in Metern gleich.
export function surfaceGeometry(source, toMeters, hot = false) {
  const position = source.attributes.position;
  const normal = source.attributes.normal;
  const index = source.index;
  const count = index ? index.count : position.count;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const colors = new Float32Array(count * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const face = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  for (let i = 0; i < count; i += 3) {
    a.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(toMeters);
    b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1).applyMatrix4(toMeters).sub(a);
    c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2).applyMatrix4(toMeters).sub(a);
    face.crossVectors(b, c);
    const x = Math.abs(face.x);
    const y = Math.abs(face.y);
    const z = Math.abs(face.z);
    for (let j = i; j < i + 3; j++) {
      const k = index ? index.getX(j) : j;
      vertex.fromBufferAttribute(normal, k).toArray(normals, j * 3);
      vertex.fromBufferAttribute(position, k).toArray(positions, j * 3);
      vertex.applyMatrix4(toMeters);
      const side = x >= y && x >= z;
      uv[j * 2] = (side ? vertex.z : vertex.x) / 0.058;
      uv[j * 2 + 1] = (!side && y >= z ? vertex.z : vertex.y) / 0.058;
      const mottling = 0.94 + 0.04 * Math.sin(vertex.x * 91 + vertex.y * 43) * Math.cos(vertex.z * 77 - vertex.y * 38);
      const oxide = typeof hot === 'function' ? hot(vertex)
        : hot ? THREE.MathUtils.smoothstep(-vertex.z, 0.09, 0.25) * (0.65 + 0.35 * Math.sin(vertex.x * 47)) : 0;
      colors[j * 3] = mottling;
      colors[j * 3 + 1] = mottling * (1 - 0.27 * oxide);
      colors[j * 3 + 2] = mottling * (1 - 0.53 * oxide);
    }
  }
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  result.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  result.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  result.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return result;
}
