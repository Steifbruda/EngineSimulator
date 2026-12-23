import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { GLTFLoader } from '../js/vendor/three/GLTFLoader.js';
import { MeshoptDecoder } from '../js/vendor/three/meshopt_decoder.module.js';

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
