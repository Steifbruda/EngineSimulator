import * as THREE from '../vendor/three/three.module.min.js';
import { loadEngineModel, EngineModel } from './engine-models.js?v=20261224r';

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

/**
 * Computes exact unscaled local Box3 directly from each part's geometry + local transform.
 * Immune to model.object.scale or camera/world matrix timing!
 */
function getLocalBox(model, regex) {
  const box = new THREE.Box3();
  let found = false;
  const mat = new THREE.Matrix4();
  const tmp = new THREE.Box3();
  for (const p of model.parts) {
    const id = String(p.obj.userData.partId || p.obj.name || '');
    if (!regex.test(id) || !p.obj.geometry) continue;
    if (!p.obj.geometry.boundingBox) p.obj.geometry.computeBoundingBox();
    tmp.copy(p.obj.geometry.boundingBox);
    mat.compose(p.pos, p.quat, p.scale);
    tmp.applyMatrix4(mat);
    box.union(tmp);
    found = true;
  }
  return found ? box : null;
}

function setPartsVisible(model, regex, visible) {
  if (!model || !model.parts) return;
  for (const p of model.parts) {
    const id = String(p.obj.userData.partId || p.obj.name || '');
    if (regex.test(id)) p.obj.visible = visible;
  }
}

function tintModelParts(model, regex, hexColor, metalness, roughness) {
  if (!model || !model.parts) return;
  for (const p of model.parts) {
    const id = String(p.obj.userData.partId || p.obj.name || '');
    if (!regex.test(id) || !p.obj.material) continue;
    if (!p.obj.userData._origMatSaved) {
      p.obj.userData._origMatSaved = p.obj.material.clone();
    }
    p.obj.material = p.obj.material.clone();
    p.obj.material.color.setHex(hexColor);
    if (metalness !== undefined) p.obj.material.metalness = metalness;
    if (roughness !== undefined) p.obj.material.roughness = roughness;
    p.obj.material.needsUpdate = true;
  }
}

function restoreModelParts(model, regex) {
  if (!model || !model.parts) return;
  for (const p of model.parts) {
    const id = String(p.obj.userData.partId || p.obj.name || '');
    if (!regex.test(id)) continue;
    p.obj.visible = true;
    if (p.obj.userData._origMatSaved) {
      p.obj.material = p.obj.userData._origMatSaved.clone();
      p.obj.material.needsUpdate = true;
    }
  }
}

function cloneDonorParts(donor, regex, workshopGroup, labelOverride) {
  const group = new THREE.Group();
  const spinners = [];
  const hotMats = [];
  for (const p of donor.parts) {
    const pid = String(p.obj.userData.partId || p.obj.name || '');
    if (!regex.test(pid)) continue;
    const cloned = p.obj.clone(true);
    cloned.position.copy(p.pos);
    cloned.quaternion.copy(p.quat);
    cloned.scale.copy(p.scale);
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
      spinners.push({ obj: cloned, baseQuat: p.quat.clone(), dir: /rotor_2/.test(pid) ? -1 : 1 });
    }
    group.add(cloned);
  }
  return { group, spinners, hotMats };
}

function makePipe(points, radius, mat) {
  const curve = new THREE.CatmullRomCurve3(points.map((v) => (v instanceof THREE.Vector3 ? v : new THREE.Vector3(v[0], v[1], v[2]))));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 18, radius, 12, false), mat);
}

/**
 * Fits real Blender donor 3D tuning parts onto ANY of the 63 GLB detail engines.
 * Respects part interactions (e.g. catless hides catalyst, no-IC skips IC pipes,
 * V/Boxer gets mirrored Twin-Turbo, stock fuel rail/coils/valve cover upgraded in place).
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

  // 1. Restore all stock meshes first so switching parts back to Serie always works cleanly!
  restoreModelParts(model, /^(fuel_rail|ignition_coil_|valve_cover|catalyst|air_filter|intercooler_)/);

  // 2. Real in-place hardware & visual upgrades (zero floating duplicates!)
  const injOpt = find('injectors', parts.injectors);
  if (!hw.isCarbureted && injOpt && injOpt.tier !== 'stock') {
    tintModelParts(model, /^fuel_rail/, 0xdc2626, 0.88, 0.20);
  }
  const ignOpt = find('ignitionSystem', parts.ignitionSystem);
  if (p.fuelType !== 'diesel' && ignOpt && ignOpt.tier !== 'stock') {
    tintModelParts(model, /^ignition_coil_/, 0xef4444, 0.65, 0.26);
  }
  const camOpt = find('camshaft', parts.camshaft);
  if (camOpt && (camOpt.tier === 'race' || camOpt.tier === 'pro')) {
    tintModelParts(model, /^valve_cover/, 0xb91c1c, 0.62, 0.28);
  }
  const airOpt = find('airFilter', parts.airFilter);
  if (airOpt && (airOpt.tier === 'race' || airOpt.tier === 'pro')) {
    tintModelParts(model, /^air_filter$/, 0xdc2626, 0.25, 0.78);
  }
  // Catless / straight-pipe literally removes the catalyst mesh!
  if (parts.downpipe === 'dp_catless') {
    setPartsVisible(model, /^catalyst/, false);
  }
  // No intercooler selected hides stock intercooler meshes
  const icOpt = find('intercooler', parts.intercooler);
  if (icOpt && icOpt.id === 'none') {
    setPartsVisible(model, /^intercooler_/, false);
  }

  // Exact unscaled local anchors
  const boxExhAll = getLocalBox(model, /^exhaust_manifold/);
  const boxExh1 = getLocalBox(model, /^exhaust_manifold_1$/);
  const boxExh2 = getLocalBox(model, /^exhaust_manifold_2$/);
  const boxPulley = getLocalBox(model, /^crank_pulley$/);
  const boxCover = getLocalBox(model, /^valve_cover/);
  const boxThrottle = getLocalBox(model, /^throttle_body/);
  const boxAll = getLocalBox(model, /.*/) || new THREE.Box3(new THREE.Vector3(-0.2, -0.1, -0.15), new THREE.Vector3(0.2, 0.4, 0.15));

  const pipeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.18 });
  const couplerMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.08, roughness: 0.48 });

  // 3. REAL Blender Turbocharger(s) + Intercooler + Charge Pipes (from i4-20-wrc.glb)
  const tcOpt = find('turboCharger', parts.turboCharger);
  const needsTurbo = hw.hasTurbo && !modelHasTurbo;
  if (needsTurbo) {
    const donor = await getDonorModel('i4-20-wrc');
    if (donor) {
      const donorExh = getLocalBox(donor, /^exhaust_manifold/);
      const donorTurb = getLocalBox(donor, /^turbine_housing$/);
      const donorPulley = getLocalBox(donor, /^crank_pulley$/);
      const donorIC = getLocalBox(donor, /^intercooler_/);
      const turboRe = /^(turbine_housing|turbine_wheel|turbo_shaft|turbo_center_housing|compressor_wheel|compressor_housing|turbine_outlet_pipe)$/;

      const mountTurboOnBank = (bankBox, mirrorZ, label) => {
        const t = cloneDonorParts(donor, turboRe, 'turbo', label);
        const dc = donorExh.getCenter(new THREE.Vector3());
        const tc = bankBox.getCenter(new THREE.Vector3());
        const dTurbC = donorTurb.getCenter(new THREE.Vector3());
        const dTurbHalfZ = donorTurb.getSize(new THREE.Vector3()).z * 0.5;
        // Place turbine cleanly right at the outer face of the exhaust manifold at mid-upper height
        const targetY = Math.max(tc.y, bankBox.max.y - 0.04);
        if (mirrorZ) {
          t.group.scale.z = -1;
          t.group.position.set(tc.x - dc.x, targetY - dTurbC.y, bankBox.max.z + 0.02 + dTurbHalfZ + dTurbC.z);
        } else {
          t.group.scale.z = 1;
          t.group.position.set(tc.x - dc.x, targetY - dTurbC.y, bankBox.min.z - 0.02 - dTurbHalfZ - dTurbC.z);
        }
        group.add(t.group);
        spinners.push(...t.spinners);
        hotMats.push(...t.hotMats);
        explodeItems.push({ obj: t.group, base: t.group.position.clone(), delta: new THREE.Vector3(0, 0.04, mirrorZ ? 0.14 : -0.14) });
      };

      const isDualBank = Boolean(boxExh1 && boxExh2);
      const turboLabel = tcOpt ? tcOpt.name : 'Turbolader';
      if (isDualBank) {
        // Real Twin-Turbo on V/Boxer engines: one on each bank!
        mountTurboOnBank(boxExh1, boxExh1.getCenter(new THREE.Vector3()).z > 0, turboLabel);
        mountTurboOnBank(boxExh2, boxExh2.getCenter(new THREE.Vector3()).z > 0, turboLabel);
      } else if (boxExhAll) {
        const exhZ = boxExhAll.getCenter(new THREE.Vector3()).z;
        mountTurboOnBank(boxExhAll, exhZ > 0, turboLabel);
      }

      // Real Blender Intercooler (ONLY when intercooler !== 'none')
      if (icOpt && icOpt.id !== 'none') {
        const icRe = /^(intercooler_tubes|intercooler_fins|intercooler_tank_left|intercooler_tank_right)$/;
        const ic = cloneDonorParts(donor, icRe, 'intercooling', icOpt.name);
        const dp = donorPulley ? donorPulley.getCenter(new THREE.Vector3()) : new THREE.Vector3(-0.251, 0, 0);
        const tp = boxPulley ? boxPulley.getCenter(new THREE.Vector3()) : new THREE.Vector3(boxAll.min.x, 0, 0);
        const dICc = donorIC ? donorIC.getCenter(new THREE.Vector3()) : new THREE.Vector3(-0.389, -0.01, 0);
        const icPos = new THREE.Vector3(tp.x - dp.x, tp.y - dp.y, 0);
        ic.group.position.copy(icPos);
        group.add(ic.group);
        explodeItems.push({ obj: ic.group, base: icPos.clone(), delta: new THREE.Vector3(-0.16, 0, 0) });

        // Clean routed cold pipe from intercooler tank -> real throttle_body (no floating coupler!)
        if (boxThrottle) {
          const thrC = boxThrottle.getCenter(new THREE.Vector3());
          const icX = icPos.x + dICc.x;
          const icTopY = icPos.y + (donorIC ? donorIC.max.y : 0.069) - 0.01;
          const icOutZ = thrC.z >= 0 ? 0.238 : -0.238;
          const icOut = new THREE.Vector3(icX, icTopY, icOutZ);
          const mid1 = new THREE.Vector3(icX + 0.03, Math.max(icTopY + 0.12, thrC.y - 0.12), icOutZ);
          const mid2 = new THREE.Vector3(thrC.x - 0.04, thrC.y - 0.01, thrC.z);
          const coldPipe = makePipe([icOut, mid1, mid2, thrC], 0.022, pipeMat);
          coldPipe.userData = { partId: 'charge_pipe_cold', label: 'Ladeluft-Kaltseite (LLK → Drosselklappe)', workshopGroup: 'intercooling' };
          group.add(coldPipe);
        }

        // Clean routed hot pipe from turbo bank -> intercooler right tank
        if (boxExhAll) {
          const exhZ = boxExhAll.getCenter(new THREE.Vector3()).z;
          const icX = icPos.x + dICc.x;
          const icInZ = exhZ >= 0 ? 0.238 : -0.238;
          const icIn = new THREE.Vector3(icX, icPos.y - 0.02, icInZ);
          const hotStart = new THREE.Vector3(
            boxExhAll.getCenter(new THREE.Vector3()).x - 0.04,
            Math.max(boxExhAll.getCenter(new THREE.Vector3()).y, boxExhAll.max.y - 0.05),
            exhZ >= 0 ? boxExhAll.max.z + 0.12 : boxExhAll.min.z - 0.12
          );
          const hotMid = new THREE.Vector3(icX + 0.05, icPos.y + 0.06, icInZ);
          const hotPipe = makePipe([hotStart, hotMid, icIn], 0.022, pipeMat);
          hotPipe.userData = { partId: 'charge_pipe_hot', label: 'Ladeluft-Heißseite (Turbo → LLK)', workshopGroup: 'turbo' };
          group.add(hotPipe);
        }
      }
    }
  }

  // 4. REAL Blender Supercharger + Twin Helical Rotors + Shaft + Pulley + Belt (from v8-62-supercharged.glb)
  const scOpt = find('superCharger', parts.superCharger);
  const needsSuper = hw.hasSuper && !modelHasSuper;
  if (needsSuper) {
    const donor = await getDonorModel('v8-62-supercharged');
    if (donor) {
      const scRe = /^(supercharger_housing|supercharger_rotor_1|supercharger_rotor_2|supercharger_shaft|supercharger_pulley|crank_pulley_supercharger|supercharger_belt)$/;
      const sc = cloneDonorParts(donor, scRe, 'supercharger', scOpt ? scOpt.name : 'Kompressor');

      const donorCover = getLocalBox(donor, /^valve_cover/);
      const donorPulley = getLocalBox(donor, /^crank_pulley$/);
      const donorHousing = getLocalBox(donor, /^supercharger_housing$/);
      const donorSize = donorCover ? donorCover.getSize(new THREE.Vector3()) : new THREE.Vector3(0.53, 0.2, 0.6);

      const targetCover = boxCover || boxAll;
      const targetSize = targetCover.getSize(new THREE.Vector3());
      const sx = Math.max(0.58, Math.min(1.12, targetSize.x / Math.max(0.1, donorSize.x)));
      const sy = sx;
      const sz = Math.max(0.55, Math.min(1.12, (targetSize.z * 0.92) / 0.287));
      sc.group.scale.set(sx, sy, sz);

      const tp = boxPulley ? boxPulley.getCenter(new THREE.Vector3()) : new THREE.Vector3(boxAll.min.x, 0, 0);
      const dp = donorPulley ? donorPulley.getCenter(new THREE.Vector3()) : new THREE.Vector3(-0.357, 0, 0);
      const tc = targetCover.getCenter(new THREE.Vector3());
      const scMinY = donorHousing ? donorHousing.min.y : 0.255;

      sc.group.position.set(
        tp.x - dp.x * sx,
        targetCover.max.y - scMinY * sy - 0.012,
        tc.z
      );

      group.add(sc.group);
      spinners.push(...sc.spinners);
      explodeItems.push({ obj: sc.group, base: sc.group.position.clone(), delta: new THREE.Vector3(0, 0.16, 0) });
    }
  }

  return { group, spinners, hotMats, explodeItems };
}
