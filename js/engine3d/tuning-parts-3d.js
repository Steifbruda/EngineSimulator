import * as THREE from '../vendor/three/three.module.min.js';
import { loadEngineModel, EngineModel } from './engine-models.js?v=20261224q';

const _donorCache = new Map();

async function getDonorModel(id) {
  if (_donorCache.has(id)) return _donorCache.get(id);
  const promise = loadEngineModel(id)
    .then((gltf) => new EngineModel(gltf))
    .catch((err) => {
      console.warn(`[3D Tuning] Donor ${id} failed:`, err);
      _donorCache.delete(id);
      return null;
    });
  _donorCache.set(id, promise);
  return promise;
}

function getLocalBox(model, regex) {
  const box = new THREE.Box3();
  let found = false;
  if (model.object) model.object.updateMatrixWorld(true);
  const invScale = model.object && model.object.scale.x ? 1 / model.object.scale.x : 1;
  for (const p of model.parts) {
    const id = String(p.obj.userData.partId || p.obj.name || '');
    if (regex.test(id)) {
      const b = new THREE.Box3().setFromObject(p.obj);
      if (!b.isEmpty()) {
        box.union(b);
        found = true;
      }
    }
  }
  if (!found) return null;
  if (Math.abs(invScale - 1) > 0.001) {
    box.min.multiplyScalar(invScale);
    box.max.multiplyScalar(invScale);
  }
  return box;
}

function cloneDonorParts(donor, regex, workshopGroup, labelOverride) {
  const group = new THREE.Group();
  const spinners = [];
  const hotMats = [];
  const donorParts = [];
  for (const p of donor.parts) {
    const pid = String(p.obj.userData.partId || p.obj.name || '');
    if (!regex.test(pid)) continue;
    const cloned = p.obj.clone(true);
    cloned.visible = true;
    cloned.userData = {
      ...p.obj.userData,
      workshopGroup: workshopGroup || p.obj.userData.workshopGroup,
      label: labelOverride || p.obj.userData.label
    };
    if (cloned.material) {
      cloned.material = cloned.material.clone();
      if (/turbine_housing|turbine_outlet_pipe/i.test(pid)) {
        hotMats.push(cloned.material);
      }
    }
    if (/wheel|turbo_shaft|supercharger_rotor|supercharger_pulley|supercharger_shaft/i.test(pid)) {
      spinners.push({ obj: cloned, baseQuat: cloned.quaternion.clone(), dir: /rotor_2/.test(pid) ? -1 : 1 });
    }
    group.add(cloned);
    donorParts.push({ pid, obj: cloned });
  }
  return { group, spinners, hotMats, donorParts };
}

function tintModelParts(model, regex, hexColor, metalness, roughness) {
  if (!model || !model.parts) return;
  for (const p of model.parts) {
    const pid = String(p.obj.userData.partId || p.obj.name || '');
    if (!regex.test(pid)) continue;
    if (p.obj.material && !p.obj.userData._origMatSaved) {
      p.obj.userData._origMatSaved = p.obj.material.clone();
    }
    if (p.obj.material) {
      p.obj.material = p.obj.material.clone();
      p.obj.material.color.setHex(hexColor);
      if (metalness !== undefined) p.obj.material.metalness = metalness;
      if (roughness !== undefined) p.obj.material.roughness = roughness;
      p.obj.material.needsUpdate = true;
    }
  }
}

function restoreModelParts(model, regex) {
  if (!model || !model.parts) return;
  for (const p of model.parts) {
    const pid = String(p.obj.userData.partId || p.obj.name || '');
    if (regex.test(pid) && p.obj.userData._origMatSaved) {
      p.obj.material = p.obj.userData._origMatSaved.clone();
      p.obj.material.needsUpdate = true;
    }
  }
}

/**
 * Attaches REAL Blender-modeled donor meshes (from i4-20-wrc.glb & v8-62-supercharged.glb)
 * directly inside the target engine's unscaled local coordinate space so they share exact
 * PBR reflections, studio lighting, real spiral volutes, real helical rotors, and real piping!
 */
export async function buildTuningPartsOverlay(physics, model, modelHasTurbo, modelHasSuper) {
  const group = new THREE.Group();
  group.name = 'tuningPartsOverlay';
  const spinners = [];
  const hotMats = [];
  const explodeItems = [];

  const p = physics.preset;
  const hw = physics.hw || {};
  const parts = physics.parts || {};
  const find = (slot, id) => (window.EngineSim && window.EngineSim.findPartOption ? window.EngineSim.findPartOption(slot, id) : null);

  // Restore any previously tinted stock meshes first
  restoreModelParts(model, /^(fuel_rail|ignition_coil_|valve_cover$|intercooler_)/);

  // Exact material upgrades on REAL existing Blender meshes (zero floating geometry!)
  const injOpt = find('injectors', parts.injectors);
  if (!hw.isCarbureted && injOpt && injOpt.tier !== 'stock') {
    tintModelParts(model, /^fuel_rail/, 0xdc2626, 0.85, 0.22);
  }
  const ignOpt = find('ignitionSystem', parts.ignitionSystem);
  if (p.fuelType !== 'diesel' && ignOpt && ignOpt.tier !== 'stock') {
    tintModelParts(model, /^ignition_coil_/, 0xef4444, 0.65, 0.28);
  }
  const vcOpt = find('camshaft', parts.camshaft);
  if (vcOpt && (vcOpt.tier === 'race' || vcOpt.tier === 'pro')) {
    tintModelParts(model, /^valve_cover$/, 0xb91c1c, 0.62, 0.30);
  }

  // Real engine anchors in UN-scaled GLB space
  const boxExh = getLocalBox(model, /^exhaust_manifold/);
  const boxPulley = getLocalBox(model, /^crank_pulley$/);
  const boxCover = getLocalBox(model, /^valve_cover/);
  const boxAll = new THREE.Box3().setFromObject(model.object);
  const invS = model.object && model.object.scale.x ? 1 / model.object.scale.x : 1;
  if (Math.abs(invS - 1) > 0.001) {
    boxAll.min.multiplyScalar(invS);
    boxAll.max.multiplyScalar(invS);
  }
  const exhSide = boxExh ? (boxExh.getCenter(new THREE.Vector3()).z >= 0 ? 1 : -1) : -1;

  // 1. REAL Blender Turbocharger + Intercooler + Hot/Cold Charge Pipes (from i4-20-wrc.glb)
  const tcOpt = find('turboCharger', parts.turboCharger);
  const needsTurbo = hw.hasTurbo && !modelHasTurbo;
  if (needsTurbo) {
    const donor = await getDonorModel('i4-20-wrc');
    if (donor) {
      const donorExh = getLocalBox(donor, /^exhaust_manifold/);
      const donorPulley = getLocalBox(donor, /^crank_pulley$/);

      // Turbocharger assembly (turbine housing, wheel, shaft, CHRA, compressor wheel, compressor housing, outlet pipe)
      const turboRe = /^(turbine_housing|turbine_wheel|turbo_shaft|turbo_center_housing|compressor_wheel|compressor_housing|turbine_outlet_pipe)$/;
      const turbo = cloneDonorParts(donor, turboRe, 'turbo', tcOpt ? tcOpt.name : 'Turbolader');
      if (donorExh && boxExh) {
        const dc = donorExh.getCenter(new THREE.Vector3());
        const tc = boxExh.getCenter(new THREE.Vector3());
        // Direct donor offset onto the target exhaust manifold center (always stays on the exhaust side!)
        if (tc.z > 0) {
          turbo.group.scale.z = -1;
          turbo.group.position.set(tc.x - dc.x, Math.max(tc.y, boxExh.max.y - 0.05) - dc.y, tc.z + dc.z);
        } else {
          turbo.group.scale.z = 1;
          turbo.group.position.set(tc.x - dc.x, Math.max(tc.y, boxExh.max.y - 0.05) - dc.y, tc.z - dc.z);
        }
      }
      group.add(turbo.group);
      spinners.push(...turbo.spinners);
      hotMats.push(...turbo.hotMats);
      explodeItems.push({ obj: turbo.group, base: turbo.group.position.clone(), delta: new THREE.Vector3(0, 0.04, exhSide * 0.16) });

      // Intercooler + Hot/Cold Charge Pipes (from same donor, aligned cleanly to front crank pulley!)
      const icOpt = find('intercooler', parts.intercooler);
      if (icOpt && icOpt.id !== 'none') {
        const icRe = /^(intercooler_tubes|intercooler_fins|intercooler_tank_left|intercooler_tank_right|charge_pipe_hot|charge_pipe_cold)$/;
        const ic = cloneDonorParts(donor, icRe, 'intercooling', icOpt.name);
        if (donorPulley && boxPulley) {
          const dp = donorPulley.getCenter(new THREE.Vector3());
          const tp = boxPulley.getCenter(new THREE.Vector3());
          ic.group.position.set(tp.x - dp.x, tp.y - dp.y, tp.z - dp.z);
        }
        group.add(ic.group);
        explodeItems.push({ obj: ic.group, base: ic.group.position.clone(), delta: new THREE.Vector3(-0.18, 0, 0) });
      }
    }
  }

  // 2. REAL Blender Supercharger + Twin Helical Rotors + Shaft + Pulley + Belt (from v8-62-supercharged.glb)
  const scOpt = find('superCharger', parts.superCharger);
  const needsSuper = hw.hasSuper && !modelHasSuper;
  if (needsSuper) {
    const donor = await getDonorModel('v8-62-supercharged');
    if (donor) {
      const scRe = /^(supercharger_housing|supercharger_rotor_1|supercharger_rotor_2|supercharger_shaft|supercharger_pulley|crank_pulley_supercharger|supercharger_belt)$/;
      const sc = cloneDonorParts(donor, scRe, 'supercharger', scOpt ? scOpt.name : 'Kompressor');

      const donorCover = getLocalBox(donor, /^valve_cover/);
      const donorPulley = getLocalBox(donor, /^crank_pulley$/);
      const donorSize = donorCover ? donorCover.getSize(new THREE.Vector3()) : new THREE.Vector3(0.53, 0.2, 0.6);

      const targetCover = boxCover || boxAll;
      const targetSize = targetCover.getSize(new THREE.Vector3());
      const sx = Math.max(0.55, Math.min(1.15, targetSize.x / Math.max(0.1, donorSize.x)));
      const sy = sx;
      const sz = Math.max(0.55, Math.min(1.15, (targetSize.z * 0.95) / Math.max(0.1, 0.287)));

      sc.group.scale.set(sx, sy, sz);

      // Align front pulley X with real crank_pulley and rest housing flush on top of valve cover
      const tp = boxPulley ? boxPulley.getCenter(new THREE.Vector3()) : new THREE.Vector3(boxAll.min.x, 0, 0);
      const dp = donorPulley ? donorPulley.getCenter(new THREE.Vector3()) : new THREE.Vector3(-0.357, 0, 0);
      const tc = targetCover.getCenter(new THREE.Vector3());
      const scBox = getLocalBox(donor, /^supercharger_housing$/);
      const scMinY = scBox ? scBox.min.y : 0.255;

      sc.group.position.set(
        tp.x - dp.x * sx,
        targetCover.max.y - scMinY * sy - 0.01,
        tc.z
      );

      group.add(sc.group);
      spinners.push(...sc.spinners);
      explodeItems.push({ obj: sc.group, base: sc.group.position.clone(), delta: new THREE.Vector3(0, 0.18, 0) });
    }
  }

  return { group, spinners, hotMats, explodeItems };
}
