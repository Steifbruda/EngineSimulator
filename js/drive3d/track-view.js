// Sichtbare Teststrecke zur Mittellinie aus track.js + nachgeladene 3D-Rennstrecken-Assets
import * as THREE from '../vendor/three/three.module.min.js';
import { loadGlb } from '../engine3d/engine-models.js?v=20261224ah';
import { disposeObjectTree } from '../engine3d/materials.js?v=20261224ac';
import { QUARTER_MILE_M } from './track.js?v=20261224ac';
import { TRACK_PROPS, buildInstancedPropGroup, buildTrackLayout } from './track-props.js?v=20261224ac';

function canvasTexture(width, height, draw) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  draw(c.getContext('2d'), width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

const speckle = (ctx, w, h, count, tone) => {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = tone();
    const s = 1 + Math.random() * 2;
    ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
};

const asphalt = () => canvasTexture(1024, 1024, (ctx, w, h) => {
  ctx.fillStyle = '#3a3d42';
  ctx.fillRect(0, 0, w, h);
  speckle(ctx, w, h, 26000, () => { const v = 44 + Math.random() * 40; return `rgb(${v},${v + 1},${v + 4})`; });
  // Dunklere Fahrspuren, Randlinien und Leitlinie
  ctx.fillStyle = 'rgba(15,16,18,0.20)';
  for (const x of [0.2, 0.31, 0.69, 0.8]) ctx.fillRect(w * x - 26, 0, 52, h);
  ctx.fillStyle = '#e7e9ea';
  ctx.fillRect(w * 0.02, 0, 12, h);
  ctx.fillRect(w * 0.98 - 12, 0, 12, h);
  ctx.fillRect(w * 0.5 - 6, 0, 12, h * 0.4);
});

const curb = () => canvasTexture(64, 128, (ctx) => {
  ctx.fillStyle = '#c3201c';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#eceff1';
  ctx.fillRect(0, 64, 64, 64);
});

const grass = () => canvasTexture(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#4d6b34';
  ctx.fillRect(0, 0, w, h);
  speckle(ctx, w, h, 16000, () => `rgb(${58 + Math.random() * 40},${88 + Math.random() * 44},${38 + Math.random() * 26})`);
});

const sign = (text, color) => canvasTexture(1024, 128, (ctx, w, h) => {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 88px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 6);
});

export class TrackView {
  constructor(track, { loadProps = true } = {}) {
    this.track = track;
    this.disposed = false;
    this.group = new THREE.Group();
    this.propsGroup = new THREE.Group();
    this.proceduralArches = new THREE.Group();
    this.proceduralCones = new THREE.Group();
    this.proceduralTrees = new THREE.Group();
    this._ground();
    this._road();
    this._barriers();
    this._markers();
    this._cones();
    this._trees();
    this._sky();
    this.group.add(this.proceduralArches, this.proceduralCones, this.proceduralTrees, this.propsGroup);
    if (loadProps) this._loadProps();
  }

  // Band entlang der Strecke zwischen zwei Querabständen
  _ribbon(offA, offB, yA, yB, repeat) {
    const { points, length } = this.track;
    const n = points.length;
    const pos = [];
    const uv = [];
    const index = [];
    for (let i = 0; i <= n; i++) {
      const p = points[i % n];
      const sin = Math.sin(p.heading);
      const cos = Math.cos(p.heading);
      const v = (i === n ? length : p.s) / repeat;
      pos.push(p.x + sin * offA, yA, p.z + cos * offA, p.x + sin * offB, yB, p.z + cos * offB);
      uv.push(0, v, 1, v);
      if (i < n) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
  }

  _add(geo, mat, shadow = true) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = shadow;
    this.group.add(mesh);
    return mesh;
  }

  _ground() {
    const map = grass();
    map.repeat.set(420, 420);
    const mesh = this._add(new THREE.PlaneGeometry(4200, 4200), new THREE.MeshStandardMaterial({ map, roughness: 1 }));
    mesh.rotation.x = -Math.PI / 2;
    const box = new THREE.Box3().setFromPoints(this.track.points.map((p) => new THREE.Vector3(p.x, 0, p.z)));
    box.getCenter(mesh.position);
    mesh.position.y = -0.06;
    this.bounds = box;
  }

  _road() {
    const w = this.track.halfWidth;
    const both = THREE.DoubleSide;
    this._add(this._ribbon(w, -w, 0, 0, 14), new THREE.MeshStandardMaterial({ map: asphalt(), roughness: 0.92, side: both }));
    const curbs = new THREE.MeshStandardMaterial({ map: curb(), roughness: 0.7, side: both });
    for (const side of [1, -1]) {
      this._add(this._ribbon(side * w, side * (w + this.track.curbWidth), 0.005, 0.05, 2.4), curbs);
      this._add(this._ribbon(side * (w + this.track.curbWidth), side * (w + this.track.curbWidth + 0.05), 0.05, -0.06, 2.4), curbs);
    }
  }

  _barriers() {
    const d = this.track.barrier + 1.1;
    const steel = new THREE.MeshStandardMaterial({ color: 0xaab2ba, metalness: 0.75, roughness: 0.42, side: THREE.DoubleSide });
    // W-Profil der Schutzplanke
    const profile = [[0, 0.44], [0.07, 0.5], [0.07, 0.56], [0, 0.61], [0.07, 0.66], [0.07, 0.72], [0, 0.78]];
    for (const side of [1, -1]) {
      for (let i = 0; i < profile.length - 1; i++) {
        const [a, ya] = profile[i];
        const [b, yb] = profile[i + 1];
        this._add(this._ribbon(side * (d - a), side * (d - b), ya, yb, 4), steel);
      }
    }
    const every = 4;
    const count = Math.floor(this.track.length / every);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.84, 0.08), steel, count * 2);
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const p = this.track.at(i * every);
      for (const side of [1, -1]) {
        m.makeRotationY(p.heading).setPosition(p.x + Math.sin(p.heading) * side * (d + 0.07), 0.36, p.z + Math.cos(p.heading) * side * (d + 0.07));
        posts.setMatrixAt(i * 2 + (side > 0 ? 0 : 1), m);
      }
    }
    this.group.add(posts);
  }

  // Start, Entfernungstafeln und Ziel der ¼-Meile
  _markers() {
    const post = new THREE.MeshStandardMaterial({ color: 0x3b4148, metalness: 0.6, roughness: 0.4 });
    const w = this.track.halfWidth + this.track.curbWidth + 0.8;
    const line = (s, width, color) => {
      const p = this.track.at(s);
      const mesh = this._add(new THREE.PlaneGeometry(width, this.track.halfWidth * 2), new THREE.MeshStandardMaterial({ color, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
      mesh.rotation.set(-Math.PI / 2, 0, p.heading);
      mesh.position.set(p.x, 0.012, p.z);
    };
    for (const [s, text, color, arch] of [
      [0, 'START', '#15803d', true],
      [100, '100 m', '#1d4ed8'],
      [200, '200 m', '#1d4ed8'],
      [300, '300 m', '#1d4ed8'],
      [QUARTER_MILE_M, '¼ MEILE · 402 m', '#b91c1c', true],
      [600, '600 m', '#1d4ed8'],
      [800, '800 m', '#1d4ed8'],
      [1000, '1000 m', '#b45309']
    ]) {
      const p = this.track.at(s);
      const g = new THREE.Group();
      const face = new THREE.MeshStandardMaterial({ map: sign(text, color), roughness: 0.6 });
      const banner = new THREE.Mesh(arch ? new THREE.BoxGeometry(0.3, 1.2, w * 2) : new THREE.BoxGeometry(0.08, 0.6, 3), [face, face, post, post, post, post]);
      banner.position.set(0, arch ? 5.4 : 1.7, arch ? 0 : -(w + 2.2));
      g.add(banner);
      for (const z of arch ? [-w, w] : [-(w + 1), -(w + 3.4)]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, arch ? 5 : 1.5, 12), post);
        leg.position.set(0, arch ? 2.5 : 0.7, z);
        g.add(leg);
      }
      g.traverse((o) => { o.castShadow = true; });
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.heading;
      (arch ? this.proceduralArches : this.group).add(g);
      line(s, arch ? 0.5 : 0.18, 0xf1f5f9);
    }
  }

  // Pylonen markieren die Innenseite der Handling-Kurven
  _cones() {
    const spots = [];
    for (let s = 1300; s < this.track.length; s += 9) {
      const p = this.track.at(s);
      if (Math.abs(p.curvature) < 0.008) continue;
      const off = Math.sign(p.curvature) * (this.track.halfWidth + this.track.curbWidth + 0.5);
      spots.push([p.x + Math.sin(p.heading) * off, p.z + Math.cos(p.heading) * off]);
    }
    const m = new THREE.Matrix4();
    for (const [geo, color, y] of [
      [new THREE.CylinderGeometry(0.03, 0.17, 0.62, 16), 0xf26a1b, 0.34],
      [new THREE.CylinderGeometry(0.085, 0.13, 0.14, 16), 0xf8fafc, 0.36],
      [new THREE.BoxGeometry(0.42, 0.04, 0.42), 0x1f2328, 0.02]
    ]) {
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.6 }), spots.length);
      spots.forEach(([x, z], i) => mesh.setMatrixAt(i, m.makeTranslation(x, y, z)));
      this.proceduralCones.add(mesh);
    }
  }

  _trees() {
    const spots = [];
    const { min, max } = this.bounds;
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 2600 && spots.length < 620; i++) {
      const x = min.x - 160 + random() * (max.x - min.x + 320);
      const z = min.z - 160 + random() * (max.z - min.z + 320);
      let near = Infinity;
      for (let k = 0; k < this.track.points.length; k += 6) near = Math.min(near, Math.hypot(this.track.points[k].x - x, this.track.points[k].z - z));
      if (near > this.track.barrier + 12) spots.push([x, z, 0.7 + random() * 0.8]);
    }
    const m = new THREE.Matrix4();
    const add = (geo, color, y) => {
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true }), spots.length);
      spots.forEach(([x, z, s], i) => mesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(x, y * s, z)));
      this.proceduralTrees.add(mesh);
    };
    add(new THREE.CylinderGeometry(0.16, 0.26, 2.4, 6), 0x4b3a2a, 1.2);
    add(new THREE.ConeGeometry(2.1, 4.6, 8), 0x2f5130, 4.1);
    add(new THREE.ConeGeometry(1.5, 3.6, 8), 0x376038, 6.2);
  }

  _sky() {
    const map = canvasTexture(1024, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#2c69b3');
      g.addColorStop(0.36, '#7fb2df');
      g.addColorStop(0.5, '#dcebf5');
      g.addColorStop(0.52, '#8c9a86');
      g.addColorStop(1, '#4d5b43');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) {
        const x = Math.random() * w;
        const y = h * (0.16 + Math.random() * 0.24);
        for (let k = 0; k < 14; k++) {
          const r = 8 + Math.random() * 24;
          const cx = x + (Math.random() - 0.5) * 120;
          const cy = y + (Math.random() - 0.5) * 14;
          // am Bildrand auf der Gegenseite fortsetzen, sonst entsteht eine Naht am Himmel
          for (const x0 of [cx - w, cx, cx + w]) {
            const cloud = ctx.createRadialGradient(x0, cy, 0, x0, cy, r);
            cloud.addColorStop(0, 'rgba(255,255,255,0.35)');
            cloud.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = cloud;
            ctx.fillRect(x0 - r, cy - r, r * 2, r * 2);
          }
        }
      }
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 24), new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false, depthWrite: false }));
    this.group.add(this.sky);
  }

  _loadProps() {
    const layout = buildTrackLayout(this.track, this.bounds);
    const foliage = new Set(['baum_01', 'baum_02', 'busch_01']);
    const castShadows = new Set(['startbruecke', 'startampel', 'boxengarage', 'kontrollturm', 'tribuene', 'flutlicht']);
    for (const prop of TRACK_PROPS) {
      const matrices = layout[prop.id];
      if (!matrices || matrices.length === 0) continue;
      loadGlb(prop.file).then((gltf) => {
        if (this.disposed) {
          disposeObjectTree(gltf.scene);
          return;
        }
        const instGroup = buildInstancedPropGroup(gltf.scene, matrices, {
          castShadow: castShadows.has(prop.id),
          receiveShadow: true,
          alphaTest: foliage.has(prop.id) ? 0.45 : 0
        });
        this.propsGroup.add(instGroup);
        if (prop.id === 'startbruecke') this.proceduralArches.visible = false;
        if (prop.id === 'leitkegel') this.proceduralCones.visible = false;
        if (prop.id === 'baum_01' || prop.id === 'baum_02') this.proceduralTrees.visible = false;
      }).catch((err) => {
        console.warn(`[Teststrecke] Prop ${prop.id} nicht ladbar:`, err);
      });
    }
  }

  dispose() {
    this.disposed = true;
    disposeObjectTree(this.group);
  }
}
