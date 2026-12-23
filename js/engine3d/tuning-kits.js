// Umbauteile für die 3D-Detailmodelle (Gerüst, Umsetzung folgt)
export const TUNING_KITS = {};
export const CARB_UNITS = {};
export const FILTER_UNITS = {};

export function planTuning() {
  return { kits: [], carb: null, filter: null, finish: null, missing: [] };
}

export async function loadTuning() {
  return null;
}

export function cameraFacing() {
  return null;
}
