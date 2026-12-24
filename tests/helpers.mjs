import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ImageBitmapLoader, Texture } from '../js/vendor/three/three.module.min.js';
import { GLTFLoader } from '../js/vendor/three/GLTFLoader.js';
import { MeshoptDecoder } from '../js/vendor/three/meshopt_decoder.module.js';

// Node-Stubs für Textur-Erkennung (EXT_texture_webp / Blob-Texturen) im headless Unit-Test
if (typeof globalThis.self === 'undefined') globalThis.self = globalThis;
if (typeof globalThis.Image === 'undefined') {
  globalThis.Image = class {
    set src(_) {
      this.width = 1;
      this.height = 1;
      queueMicrotask(() => this.onload && this.onload());
    }
  };
}
if (typeof globalThis.createImageBitmap === 'undefined') {
  globalThis.createImageBitmap = async () => ({ width: 2, height: 2, close() {} });
}
if (typeof globalThis.document === 'undefined') {
  const noop = () => {};
  const ctx2d = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    fillText: noop,
    strokeText: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    stroke: noop,
    fill: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    setLineDash: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    measureText: (t) => ({ width: String(t || '').length * 12 })
  });
  globalThis.document = {
    createElement(tag) {
      if (tag === 'canvas') {
        return { width: 1, height: 1, getContext: (type) => (type === '2d' ? ctx2d() : null) };
      }
      return {};
    }
  };
}
if (!ImageBitmapLoader.prototype._nodePatched) {
  ImageBitmapLoader.prototype._nodePatched = true;
  ImageBitmapLoader.prototype.load = function load(url, onLoad) {
    const tex = new Texture({ width: 2, height: 2 });
    if (onLoad) queueMicrotask(() => onLoad(tex));
    return tex;
  };
}

export const ROOT = new URL('../', import.meta.url);

// Klassische Skripte der Simulation ohne Browser laden
function loadSimulation() {
  const win = { console, Math, performance, document: { getElementById: () => null } };
  win.window = win;
  const context = vm.createContext(win);
  for (const name of ['presets', 'engine-calc', 'parts', 'obd2', 'physics']) {
    vm.runInContext(readFileSync(new URL(`js/${name}.js`, ROOT), 'utf8'), context, { filename: `${name}.js` });
  }
  return win.EngineSim;
}

export const EngineSim = loadSimulation();
export const preset = (id) => EngineSim.PRESETS.find((p) => p.id === id);
export const stockParts = (id) => EngineSim.getDefaultPartsForPreset(preset(id));

// Teile, die die Werkstatt für diesen Motor anbietet
export function offered(id, slotId) {
  const p = preset(id);
  const parts = stockParts(id);
  if (!EngineSim.isSlotCompatible(slotId, p, parts)) return [];
  const slot = EngineSim.PART_CATEGORIES.flatMap((c) => c.slots).find((s) => s.slotId === slotId);
  return slot.options.filter((o) => EngineSim.isOptionCompatible(slotId, o, p, parts)).map((o) => o.id);
}

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

export const fileExists = (path) => existsSync(new URL(path, ROOT));

export async function loadGlb(path) {
  const buf = readFileSync(new URL(path, ROOT));
  return loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '');
}
