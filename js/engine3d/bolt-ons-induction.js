// Ansaugung: Turbolader-Nachrüstung für Motoren ohne Umbausatz (mit den echten Lader-Einheiten),
// Ladeluftkühler (Front, Wasser/Luft, WMI, Entfall), Vergaser als Blow-Through-Anlage oder ohne Umbausatz,
// Einspritzung statt Vergaser, ITB-Druckplenum, Zweitakt-Vergasergrößen und Drehschieber-Einlass.
import {
  THREE, UP, X, boxOf, centerOf, sizeOf, halfAlong, axisOf, bySuffix, find, has, engineFrame, frame, basis,
  lathe, cyl, hex, torus, box, roundBox, sphere, Assembly, animatedPart, addTag, optName, optData, placeUnit, unitBox, nearestOn,
  intakeTarget, obstacles, overlapVolume, scaledClones, refinish, cloneParts, pipeEnd, radiatorCore, clamp
} from './bolt-on-core.js?v=20270102e';
import { disposeObjectTree } from './materials.js?v=20261227p';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Q_FROM_Z = (dir) => new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir.clone().normalize());

// ---------- Anschlusspunkte der Ladeluftstrecke ----------

// Alle Verdichteraustritte priorisiert (compressor_housing > supercharger_housing > blower_case),
// jeweils am eigenen heißen Ladeluftrohr oder an der Gehäuseoberseite
export function compressorOutlets(model) {
  const hotAll = find(model, /^charge_pipe_hot(_\d+)?(_[a-z_]+)?$/);
  const scPipes = find(model, /^charge_pipe_supercharger(_\d+)?(_[a-z_]+)?$/);
  const compGroups = bySuffix(model.parts, 'compressor_housing');
  const scGroups = bySuffix(model.parts, 'supercharger_housing');
  const blowerGroups = bySuffix(model.parts, 'blower_case');

  const selected = [];
  if (compGroups.length || scGroups.length) {
    selected.push(...compGroups.map(([sf, p]) => ['compressor_housing', sf, p]));
    selected.push(...scGroups.map(([sf, p]) => ['supercharger_housing', sf, p]));
  } else if (blowerGroups.length) {
    selected.push(...blowerGroups.map(([sf, p]) => ['blower_case', sf, p]));
  }

  const out = [];
  for (const [kind, suffix, parts] of selected) {
    const b = boxOf(parts);
    const c = centerOf(b);
    const ownPipes =
      kind === 'supercharger_housing'
        ? (scPipes.length ? scPipes : hotAll)
        : (suffix ? find(model, new RegExp(`^charge_pipe_hot${suffix}(_[a-z_]+)?$`)) : hotAll);
    const pipes = ownPipes.length ? ownPipes : hotAll;
    if (pipes.length) {
      const e = nearestOn(pipes, c);
      if (e && e.p.distanceTo(c) < Math.max(sizeOf(b).length() * 1.2, 0.25)) {
        out.push({ p: e.p, from: 'pipe', kind, suffix, c });
        continue;
      }
    }
    out.push({ p: V(c.x, c.y, b.max.z), from: 'housing', kind, suffix, c });
  }
  return out;
}

// Primärer Verdichteraustritt (priorisiert)
export function compressorOutlet(model) {
  return compressorOutlets(model)[0] || null;
}

// Eintritt in die Drosselklappe: Ende des kalten Ladeluftrohrs bzw. Stirnseite der Drosselklappe
export function throttleInlet(model) {
  const tb = find(model, /^throttle_body(_\d+)?$/);
  const cold = find(model, /^(charge_pipe_cold|charge_pipe_supercharger)(_\d+)?(_[a-z_]+)?$/);
  if (tb.length) {
    const b = boxOf(tb.slice(0, 1));
    const c = centerOf(b);
    const manifold = find(model, /^(intake_manifold|intake_runner)(_\d+)?$/);
    let a = axisOf(b, true);
    const to = (manifold.length ? centerOf(boxOf(manifold)) : engineFrame(model).center).sub(c);
    if (a.dot(to) < 0) a.negate();
    const p = c.clone().addScaledVector(a, -halfAlong(b, a));
    if (cold.length) {
      const e = nearestOn(cold, p);
      if (e && e.p.distanceTo(p) < 0.12) return { p: e.p, a, tb: b };
    }
    return { p, a, tb: b };
  }
  const t = intakeTarget(model);
  if (!t) return null;
  return { p: t.c.clone().addScaledVector(t.away, halfAlong(t.box, t.away)), a: t.away.clone().negate(), tb: t.box };
}

// Ladeluftrohr mit Silikonverbindern an beiden Enden
function chargePipe(asm, pts, r, mat = 'alu', hose = 'silikon_blau') {
  asm.tube(pts, r, mat, 14);
  const a = pts[0];
  const b = pts[pts.length - 1];
  const da = pts[1].clone().sub(a).normalize();
  const db = b.clone().sub(pts[pts.length - 2]).normalize();
  asm.add(cyl(r * 1.12, r * 1.12, 0.03, 20), hose, frame(a, da));
  asm.add(cyl(r * 1.12, r * 1.12, 0.03, 20), hose, frame(b.clone().addScaledVector(db, -0.03), db));
  clamp(asm, a.clone().addScaledVector(da, 0.006), da, r * 1.12);
  clamp(asm, b.clone().addScaledVector(db, -0.006), db, r * 1.12);
}

// Weg zwischen zwei Punkten, der über die Teile dazwischen hinwegführt
function arch(a, b, lift) {
  const top = Math.max(a.z, b.z) + lift;
  const m1 = a.clone().lerp(b, 0.25);
  const m2 = a.clone().lerp(b, 0.75);
  m1.z = Math.max(m1.z, top * 0.7 + a.z * 0.3);
  m2.z = Math.max(m2.z, top * 0.7 + b.z * 0.3);
  return [a, a.clone().add(V(0, 0, lift * 0.4)), m1, m2, b.clone().add(V(0, 0, lift * 0.3)), b];
}

// ---------- Turbolader-Nachrüstung (ohne Umbausatz) ----------

const TURBO_SIZE = {
  turbo_gt15: 0.55, single_k04: 0.75, vtg_turbo: 0.85, gtb1756vk_tdi: 0.85, e_turbo: 0.85, single_gt30: 0.9,
  ge_turbosuper: 1.3, gtb2260vk_tdi: 0.95, single_gtx35: 1.05, big_turbo: 1.2, twin_turbo: 0.85, seq_twin: 0.85,
  compound_diesel: 1.0, triple_diesel_pro: 1.0, quad_turbo: 0.8
};

// Abgriff für den Turbinenzulauf: Ende der Birne (Zweitakt), Sammelring (Stern), Krümmerende, Downpipe
function exhaustTap(model) {
  const fr = engineFrame(model);
  const coreC = centerOf(fr.core);
  const chamber = bySuffix(model.parts, 'expansion_chamber');
  if (chamber.length) {
    const sil = find(model, /^silencer(_\d+)?$/);
    const parts = chamber[0][1];
    const to = sil.length ? centerOf(boxOf(sil)) : centerOf(boxOf(parts)).add(V(0, -0.2, 0));
    const e = nearestOn(parts, to, 0.012);
    if (e) return { p: e.p, r: 0.014 * fr.k, out: e.n.clone() };
  }
  const ring = find(model, /^exhaust_collector_ring$/);
  if (ring.length) {
    const b = boxOf(ring);
    return { p: V(b.max.x - 0.02, centerOf(b).y, b.min.z + 0.03), r: 0.03 * fr.k, out: V(0.3, 0, -1).normalize() };
  }
  const dps = bySuffix(model.parts, 'downpipe');
  if (dps.length) {
    const b = boxOf(dps[0][1]);
    return { p: V(centerOf(b).x, centerOf(b).y, b.max.z), r: 0.025 * fr.k, out: horizontalOut(centerOf(b), fr) };
  }
  const mani = bySuffix(model.parts, 'exhaust_manifold');
  if (mani.length) {
    const e = pipeEnd(mani[0][1], coreC);
    if (e) return { p: e.p, r: Math.max(0.014, Math.min(0.03, e.r)), out: e.dir };
  }
  return { p: V(fr.core.max.x, fr.core.max.y, fr.crankZ), r: 0.02, out: V(0, 1, 0) };
}

function horizontalOut(c, fr) {
  const d = V(0, c.y - fr.crankY, 0);
  return d.lengthSq() < 1e-6 ? V(0, 1, 0) : d.normalize();
}

function retroTurbo(model, option, ctx) {
  const unit = ctx.units && ctx.units[ctx.turboUnit || 'turbo'];
  if (!unit) return null;
  const fr = engineFrame(model);
  const s = THREE.MathUtils.clamp((TURBO_SIZE[option] || 0.9) * Math.min(1.2, Math.max(0.5, fr.k)), 0.4, 1.4);
  const ub = unitBox(unit);
  const tb = unitBox(unit, /^turbine_housing$/);
  const cb = unitBox(unit, /^compressor_housing$/);
  const size = sizeOf(ub).multiplyScalar(s);
  const tap = exhaustTap(model);
  const obs = obstacles(model, /^(expansion_chamber|silencer|exhaust_collector_ring|exhaust_manifold|downpipe|catalyst)(_\d+)?$/);
  const out = tap.out.clone();
  out.x *= 0.3;
  if (out.lengthSq() < 1e-4) out.set(0, 1, 0);
  out.normalize();
  const side = new THREE.Vector3().crossVectors(UP, out).normalize();
  // Ursprung der Einheit = Wellenmitte; Turbinengehäuse sitzt bei +X
  const turbineOffset = V((tb.min.x + tb.max.x) / 2, (tb.min.y + tb.max.y) / 2, tb.min.z).multiplyScalar(s);
  const cands = [];
  for (const up of [0.06, 0.1, 0.16]) for (const o of [0, 0.06, 0.12]) for (const sd of [0, -0.08, 0.08]) {
    cands.push(tap.p.clone().addScaledVector(UP, up * s + size.z * 0.5).addScaledVector(out, o * s).addScaledVector(side, sd * s).sub(V(turbineOffset.x, turbineOffset.y, 0)));
  }
  let best = null;
  for (const c of cands) {
    const b = ub.clone();
    b.min.multiplyScalar(s).add(c);
    b.max.multiplyScalar(s).add(c);
    const score = overlapVolume(b, obs) + c.distanceTo(tap.p) * 1e-4;
    if (!best || score < best.score) best = { score, c };
  }
  const origin = best.c;
  const at = { position: origin, quaternion: new THREE.Quaternion(), scale: s };
  const name = optName('turboCharger', option, 'Turbolader');
  const meshes = placeUnit(unit, at, { label: ` (${name})`, explode: [0, 0, 0.12] });

  const hot = new Assembly(model, 'turbo_feed', name, 'turbo', 'Abgas', V(0, 0, 0.1), true);
  const pIn = origin.clone().add(turbineOffset);
  const rT = Math.max(0.012, Math.min(tap.r, 0.022 * s));
  hot.tube([tap.p, tap.p.clone().addScaledVector(tap.out, 0.03), pIn.clone().add(V(0, 0, -0.04 * s)), pIn], rT, 'abgas');
  hot.add(cyl(rT * 1.6, rT * 1.6, 0.006, 20), 'abgas', frame(pIn.clone().add(V(0, 0, -0.006)), UP));
  // Turbinenauslass nach hinten unten
  const pOut = origin.clone().add(V(tb.max.x, (tb.min.y + tb.max.y) / 2, (tb.min.z + tb.max.z) / 2).multiplyScalar(s));
  const rO = Math.max(0.014, 0.024 * s);
  hot.tube([pOut, pOut.clone().add(V(0.04 * s, 0, 0)), pOut.clone().add(V(0.07 * s, 0, -0.05 * s)), pOut.clone().add(V(0.08 * s, 0, -0.14 * s))], rO, 'abgas');
  hot.add(lathe([[rO, 0], [rO * 1.12, 0.02]], 20), 'abgas', frame(pOut.clone().add(V(0.08 * s, 0, -0.14 * s)), V(0.1, 0, -1).normalize()));

  // Ölzulauf vom Block zum Lagergehäuse
  const oil = new Assembly(model, 'turbo_oil_line', name, 'turbo', 'Schmierung', V(0, 0, 0.08));
  const bearing = origin.clone().add(V(0, 0, 0.035 * s));
  const blockPt = centerOf(fr.core).clone().lerp(bearing, 0.35);
  oil.tube([bearing, bearing.clone().add(V(0, 0, 0.03)), blockPt.clone().add(V(0, 0, 0.04)), blockPt], 0.0035, 'geflecht');

  // Verdichtereintritt mit Filter
  const pCi = origin.clone().add(V(cb.min.x, (cb.min.y + cb.max.y) / 2, (cb.min.z + cb.max.z) / 2).multiplyScalar(s));
  const rCi = Math.max(0.012, (cb.max.y - cb.min.y) * 0.24 * s);
  // Kollisionsfreie Filterrichtung wählen (verhindert Clipping z. B. in radial-9 cylinder_head_2)
  const filterObs = obstacles(model);
  const fDirs = [V(-1, 0, 0), V(1, 0, 0), V(0, Math.sign(origin.y) || 1, 0), V(0, 0, -1)];
  let fDir = fDirs[0];
  let bestFOv = Infinity;
  for (const d of fDirs) {
    const fc = pCi.clone().addScaledVector(d, 0.012 + rCi * 1.15);
    const fb = new THREE.Box3().setFromCenterAndSize(fc, V(rCi * 2.4, rCi * 2.4, rCi * 2.4));
    const ov = overlapVolume(fb, filterObs);
    if (ov < bestFOv) {
      bestFOv = ov;
      fDir = d;
    }
    if (ov < 1e-7) break;
  }
  const filterUnit = ctx.units && ctx.filterUnit && ctx.units[ctx.filterUnit];
  if (filterUnit) {
    const fMeshes = placeUnit(filterUnit, { position: pCi.clone().addScaledVector(fDir, 0.012), quaternion: Q_FROM_Z(fDir), scale: (rCi * 1.15) / 0.062 }, { label: '', explode: fDir.clone().multiplyScalar(0.1).toArray() });
    for (const o of fMeshes) {
      o.userData.isTurboFilter = true;
      if (/^filter_/.test(o.userData.partId)) {
        o.userData.partId = `turbo_${o.userData.partId}`;
        o.name = o.userData.partId;
      }
    }
    meshes.push(...fMeshes);
  } else {
    const f = new Assembly(model, 'turbo_filter', 'Offener Pilzfilter am Verdichter', 'intake', 'Ansaugung', fDir.clone().multiplyScalar(0.1));
    f.add(cyl(rCi * 1.1, rCi * 1.1, 0.012, 24), 'alu', frame(pCi, fDir));
    f.add(lathe([[rCi * 1.35, 0], [rCi * 1.6, rCi * 0.6], [rCi * 1.3, rCi * 2.2], [0, rCi * 2.3]], 28), 'filter_rot', frame(pCi.clone().addScaledVector(fDir, 0.012), fDir));
    const fMeshes = f.meshes();
    for (const o of fMeshes) o.userData.isTurboFilter = true;
    meshes.push(...fMeshes);
  }

  // Ladeluftrohr vom Verdichter zur Ansaugung (Name wie bei den Umbausätzen, damit Schubumluft/LLK es finden)
  const hide = [];
  const exch = find(model, /^expansion_chamber(_\d+)?$/);
  if (exch.length && find(model, /^silencer(_\d+)?$/).length) {
    hide.push(/^silencer(_\d+)?$/);
  }
  const target = intakeTarget(model);
  const pCo = origin.clone().add(V((cb.min.x + cb.max.x) / 2, (cb.min.y + cb.max.y) / 2, cb.max.z).multiplyScalar(s));
  if (target) {
    let end;
    if (target.kind === 'throttle') {
      const ti = throttleInlet(model);
      end = ti ? ti.p : target.c;
    } else if (target.kind === 'scoop') {
      end = V(target.c.x, target.c.y, target.box.min.z);
    } else if (target.kind === 'filter') {
      // Lader saugt selbst an: Luftfilter am Vergaser entfällt, Rohr endet am Vergasermund
      const base = find(model, /^air_filter_base(_\d+)?$/);
      end = base.length ? centerOf(boxOf(base)) : target.c;
      hide.push(/^(air_filter|air_filter_cap|air_filter_base|air_filter_clamp)(_\d+)?$/);
    } else end = target.c.clone().addScaledVector(target.away, halfAlong(target.box, target.away));
    const pipe = new Assembly(model, 'charge_pipe_cold', `Ladeluftrohr (${name})`, 'intercooling', 'Ladeluft', V(0, 0, 0.15), false, { exactId: true });
    const rp = Math.max(0.011, 0.02 * s);
    const bases = target.kind === 'filter' ? find(model, /^air_filter_base(_\d+)?$/) : [];
    if (bases.length > 1) {
      const mid = centerOf(boxOf(bases));
      pipe.tube(arch(pCo, mid, 0.05 * s + 0.02), rp, 'alu', 14);
      for (const bPart of bases) {
        pipe.tube([mid, centerOf(boxOf([bPart]))], rp * 0.78, 'alu', 10);
      }
    } else {
      pipe.tube(arch(pCo, end, 0.05 * s + 0.02), rp, 'alu', 14);
    }
    meshes.push(...pipe.meshes());
  }
  const hotMeshes = hot.meshes();
  if (hotMeshes.length) {
    const outDir = V(0.1, 0, -1).normalize();
    const outTip = pOut.clone().add(V(0.08 * s, 0, -0.14 * s)).addScaledVector(outDir, 0.02);
    hotMeshes[0].userData.exhaustOutlets = [{ p: outTip.toArray(), dir: outDir.toArray(), r: rO, priority: 2 }];
  }
  meshes.push(...hotMeshes, ...oil.meshes());
  return { meshes, hide: hide.length ? (id) => hide.some((re) => re.test(id)) : null };
}

// ---------- Ladeluftkühlung ----------

const IC_SIZE = { fmic_oem: [0.85, 1.0, 0.9], fmic_street: [1, 1, 1], fmic_race: [1.35, 1.0, 1.18] };

// Vorderkante des eigentlichen Motorrumpfs ohne Ladeluftkühler und Ladeluftrohre
function bodyFrontX(model, fr) {
  const parts = model.parts.filter((p) => !/^(intercooler_|charge_pipe_)/.test(p.obj.userData.partId || ''));
  return parts.length ? boxOf(parts).min.x : fr.front;
}

function frontCooler(model, option, asm, hotP, coldP) {
  const fr = engineFrame(model);
  const k = fr.k;
  const frontX = bodyFrontX(model, fr);
  const t = (option === 'fmic_race' ? 0.075 : option === 'fmic_oem' ? 0.05 : 0.06) * Math.min(1.2, k);
  const w = THREE.MathUtils.clamp(sizeOf(fr.all).y * 0.85, 0.3, 0.72);
  const h = (option === 'fmic_race' ? 0.22 : 0.17) * Math.min(1.2, k);
  const c = V(frontX - 0.07 - t / 2, fr.crankY, fr.bottom + h / 2 + 0.02);
  radiatorCore(asm, c, X.clone().negate(), V(0, 1, 0), w, h, t);
  const tanks = [];
  for (const s of [-1, 1]) {
    const tc = c.clone().add(V(0, s * (w / 2 + 0.02), 0));
    asm.add(roundBox(t * 1.1, h * 1.08, 0.04, 0.01), 'aluguss', basis(tc, X, UP));
    const port = tc.clone().add(V(t * 0.5, s * 0.01, h * 0.25));
    asm.add(cyl(0.026 * k, 0.026 * k, 0.04, 20), 'aluguss', frame(port, V(1, 0, 0)));
    tanks.push(port.clone().add(V(0.04, 0, 0)));
  }
  const hotSide = hotP && hotP.y > c.y ? 1 : 0;
  return { hotPort: tanks[hotSide], coldPort: tanks[1 - hotSide], c, w, h, t };
}

// Kompakter Wärmetauscher dicht vor dem Motorblock mit Pumpe und außen geführten Schläuchen (niemals durch den Riementrieb!)
function heatExchanger(model, asm, from) {
  const fr = engineFrame(model);
  const k = Math.min(1.2, fr.k);
  const frontX = bodyFrontX(model, fr);
  const coreY = sizeOf(fr.core).y;
  const w = THREE.MathUtils.clamp(coreY * 1.15, 0.22, 0.42);
  const h = 0.115 * k;
  const c = V(frontX - 0.055 * k, fr.crankY, Math.max(fr.bottom + h * 0.52, fr.crankZ - 0.055 * k));
  radiatorCore(asm, c, X.clone().negate(), V(0, 1, 0), w, h, 0.032);
  // Seitliche Aluguss-Endkästen & Haltebügel zum Motorblock (kein schwebender Kühler!)
  for (const s of [-1, 1]) {
    asm.add(roundBox(0.036, 0.024, h * 1.02, 0.005), 'aluguss', basis(c.clone().add(V(0, s * (w / 2 + 0.012), 0)), X, V(0, 1, 0)));
    const brLen = Math.max(0.04, frontX + 0.015 - c.x);
    asm.add(box(brLen, 0.014, 0.012), 'alu', frame(c.clone().add(V(brLen * 0.5, s * (w * 0.42), h * 0.46)), X));
  }
  const sideSign = Math.abs(from.y - fr.crankY) > 0.02 ? Math.sign(from.y - fr.crankY) : -1;
  const pump = c.clone().add(V(0.045 * k, sideSign * (w / 2 + 0.028 * k), 0));
  asm.add(cyl(0.020 * k, 0.020 * k, 0.055 * k, 20), 'dunkel', frame(pump.clone().add(V(-0.028 * k, 0, 0)), X));
  asm.add(cyl(0.024 * k, 0.024 * k, 0.018 * k, 20), 'aluguss', frame(pump.clone().add(V(0.028 * k, 0, 0)), X));

  // Schläuche seitlich AM Riementrieb und der Lichtmaschine vorbei verlegen
  const beltParts = find(model, /(pulley|accessory_belt|supercharger_belt|alternator_housing)/);
  const beltBox = beltParts.length ? boxOf(beltParts) : fr.core;
  const outerClearY = sideSign < 0
    ? Math.min(beltBox.min.y, fr.core.min.y, from.y) - 0.035 * k
    : Math.max(beltBox.max.y, fr.core.max.y, from.y) + 0.035 * k;
  const routeY = sideSign < 0 ? Math.min(outerClearY, pump.y) : Math.max(outerClearY, pump.y);
  const routeX = Math.min(from.x, frontX - 0.015 * k);
  for (const dz of [-0.012, 0.012]) {
    asm.tube([
      from.clone().add(V(0, 0, dz)),
      V(routeX, routeY, from.z + dz),
      V(pump.x + 0.045 * k, routeY, pump.z + dz + 0.02),
      pump.clone().add(V(0.045 * k, 0, dz))
    ], 0.007, 'silikon_blau');
  }
  asm.tube([pump.clone().add(V(-0.028 * k, 0, 0)), c.clone().add(V(0.018, sideSign * (w / 2), 0))], 0.007, 'silikon_blau');
}

function intercooler(model, option, ctx) {
  const fr = engineFrame(model);
  const k = fr.k;
  const coolers = find(model, /^intercooler_[a-z_]+(_\d+)?$/);
  const hotPipes = find(model, /^charge_pipe_hot(_\d+)?(_[a-z0-9_]+)?$/);
  const coldPipes = find(model, /^(charge_pipe_cold|charge_pipe_supercharger)(_\d+)?(_[a-z0-9_]+)?$/);
  const comps = compressorOutlets(model);
  const ti = throttleInlet(model);
  const label = optName('intercooler', option, 'Ladeluftkühlung');
  const hide = [];
  const meshes = [];
  const hidePipes = () => hide.push(/^(charge_pipe_hot|charge_pipe_cold|charge_pipe_supercharger)(_\d+)?(_[a-z0-9_]+)?$/);
  const hotPs = comps.map((c) => c.p);
  const hotP = hotPs[0] || (ti ? ti.p.clone().addScaledVector(ti.a, -0.2) : null);
  const hotCentroid = hotPs.length
    ? hotPs.reduce((acc, p) => acc.add(p), V(0, 0, 0)).multiplyScalar(1 / hotPs.length)
    : hotP;
  const coldP = ti ? ti.p : null;

  if (option === 'none') {
    if (!coolers.length) return { meshes: [], hide: null };
    hide.push(/^intercooler_[a-z_]+(_\d+)?$/);
    if (hotP && coldP) {
      hidePipes();
      const pipe = new Assembly(model, 'charge_pipe_cold', 'Direktes Ladeluftrohr (ohne Ladeluftkühler)', 'intercooling', 'Ladeluft', V(0, 0, 0.15), false, { exactId: true });
      const r = 0.024 * Math.min(1.2, k);
      if (hotPs.length > 1) {
        const col = coldP.clone().lerp(hotCentroid, 0.35);
        col.z = Math.max(col.z, coldP.z + 0.04);
        const rBranch = r * 0.78;
        for (const p of hotPs) chargePipe(pipe, arch(p, col, 0.05), rBranch);
        pipe.add(sphere(r * 1.18, 16), 'alu', new THREE.Matrix4().makeTranslation(col.x, col.y, col.z));
        chargePipe(pipe, [col, col.clone().lerp(coldP, 0.5).add(V(0, 0, 0.02)), coldP], r);
      } else {
        chargePipe(pipe, arch(hotP, coldP, 0.06), r);
      }
      meshes.push(...pipe.meshes());
    }
    return { meshes, hide: (id) => hide.some((re) => re.test(id)) };
  }

  if (option === 'water_air' || option === 'wmi_meth') {
    if (coolers.length) hide.push(/^intercooler_[a-z_]+(_\d+)?$/);
    const ks = Math.min(1.2, k);
    const asm = new Assembly(model, 'intercooler_w2a', label, 'intercooling', 'Ladeluft', V(0, 0, 0.16), false, { housing: true });
    const start = hotCentroid || (coldP ? coldP.clone().addScaledVector(ti.a, -0.25) : fr.center.clone().add(V(-0.2, 0, 0.1)));
    const end = coldP || fr.center;
    const flow = ti ? ti.a.clone().normalize() : end.clone().sub(start).normalize();
    if (flow.lengthSq() < 1e-6) flow.set(1, 0, 0);
    const intakeSideY = Math.abs(end.y - fr.crankY) > 0.02 ? Math.sign(end.y - fr.crankY) : -1;
    const cw = 0.145 * ks;
    const ch = 0.082 * ks;
    const cd = 0.072 * ks;
    const obs = obstacles(model, /^(intercooler_|charge_pipe_)/);

    // Koaxialen Kandidaten bevorzugen, dann kompakte Ausweichpositionen gegen obs testen
    const candidates = [
      end.clone().addScaledVector(flow, -0.175 * ks),
      end.clone().addScaledVector(flow, -0.175 * ks).add(V(0, intakeSideY * 0.055 * ks, 0.0)),
      end.clone().addScaledVector(flow, -0.165 * ks).add(V(0, 0, 0.055 * ks)),
      end.clone().addScaledVector(flow, -0.175 * ks).add(V(0, -intakeSideY * 0.055 * ks, 0.0))
    ];
    let core = candidates[0];
    let bestScore = Infinity;
    const testBox = new THREE.Box3();
    for (let ci = 0; ci < candidates.length; ci++) {
      const cand = candidates[ci];
      testBox.setFromCenterAndSize(cand, V(cw + 0.02, ch + 0.02, cd + 0.02));
      const score = overlapVolume(testBox, obs) + ci * 1e-5;
      if (score < bestScore) {
        bestScore = score;
        core = cand;
      }
    }

    const refAxis = Math.abs(flow.dot(UP)) > 0.95 ? X : UP;
    const side = new THREE.Vector3().crossVectors(refAxis, flow).normalize();
    const outSide = side.dot(V(0, intakeSideY, 0)) >= 0 ? side.clone() : side.clone().negate();
    const m = basis(core, flow, outSide);

    // Skulptierter Wasser/Luft-Chargecooler mit gerundetem Gussgehäuse, Kühlrippen & konischen Stutzen
    asm.add(roundBox(cw, ch, cd, 0.012), 'aluguss', m);
    for (let i = 0; i < 6; i++) {
      const off = -ch * 0.36 + (i * ch * 0.72) / 5;
      asm.add(box(cw * 0.80, 0.0022, cd * 1.04), 'kern', basis(core.clone().addScaledVector(outSide, off), flow, outSide));
    }
    const r = 0.021 * ks;
    const inConeP = core.clone().addScaledVector(flow, -cw / 2);
    const outConeP = core.clone().addScaledVector(flow, cw / 2);
    asm.add(lathe([[r * 1.45, 0], [r * 1.05, 0.026 * ks]], 20), 'alu', frame(inConeP, flow.clone().negate()));
    asm.add(lathe([[r * 1.45, 0], [r * 1.05, 0.026 * ks]], 20), 'alu', frame(outConeP, flow));
    const inP = inConeP.clone().addScaledVector(flow, -0.026 * ks);
    const outP = outConeP.clone().addScaledVector(flow, 0.026 * ks);

    // Messing-/Blau-AN-Wasseranschlüsse auf der Außenseite des Chargecoolers
    const waterA = core.clone().addScaledVector(outSide, ch / 2).addScaledVector(flow, -cw * 0.22);
    const waterB = core.clone().addScaledVector(outSide, ch / 2).addScaledVector(flow, cw * 0.22);
    asm.add(hex(0.009 * ks, 0.014 * ks), 'blau', frame(waterA, outSide));
    asm.add(hex(0.009 * ks, 0.014 * ks), 'messing', frame(waterB, outSide));

    if (coolers.length || hotPipes.length || coldPipes.length) hidePipes();
    const hotPipe = new Assembly(model, 'charge_pipe_hot', `Ladeluftrohr heiß (${label})`, 'intercooling', 'Ladeluft', V(0, 0, 0.14), false, { exactId: true });
    const coldPipe = new Assembly(model, 'charge_pipe_cold', `Ladeluftrohr kalt (${label})`, 'intercooling', 'Ladeluft', V(0, 0, 0.14), false, { exactId: true });
    const inLead = inP.clone().addScaledVector(flow, -0.048 * ks);
    const routeHotToW2A = (pStart, pEnd, pEndLead) => {
      const outY = Math.abs(pStart.y - fr.crankY) > 0.02 ? Math.sign(pStart.y - fr.crankY) : 1;
      const p1 = pStart.clone().add(V(-0.025 * ks, outY * 0.065 * ks, 0.025 * ks));
      const topZ = Math.max(fr.top + 0.05 * ks, pStart.z + 0.06 * ks, pEnd.z + 0.045 * ks);
      const p2 = V(Math.min(pStart.x, fr.front + 0.04 * ks), p1.y * 0.85, topZ);
      const p3 = V((p2.x + pEndLead.x) * 0.5, (p2.y + pEndLead.y) * 0.5, topZ);
      return [pStart, p1, p2, p3, pEndLead, pEnd];
    };
    if (hotPs.length > 1) {
      const col = inLead.clone().addScaledVector(flow, -0.045 * ks);
      const rBranch = r * 0.78;
      for (const p of hotPs) chargePipe(hotPipe, routeHotToW2A(p, col, col.clone().add(V(-0.025 * ks, 0, 0.02 * ks))), rBranch, 'alu', 'gummi');
      hotPipe.add(sphere(r * 1.16, 16), 'alu', new THREE.Matrix4().makeTranslation(col.x, col.y, col.z));
      chargePipe(hotPipe, [col, inLead, inP], r, 'alu', 'gummi');
    } else {
      chargePipe(hotPipe, routeHotToW2A(start, inP, inLead), r, 'alu', 'gummi');
    }
    const dCold = outP.distanceTo(end);
    const coldLead = Math.min(0.024, dCold * 0.28);
    chargePipe(coldPipe, [outP, outP.clone().addScaledVector(flow, coldLead), end.clone().addScaledVector(flow, -coldLead), end], r, 'alu', 'gummi');

    // Kühlwasser außen um den Block/Riementrieb zum kompakten Front-Wärmetauscher
    heatExchanger(model, asm, waterA.clone().lerp(waterB, 0.5));
    if (option === 'wmi_meth') {
      const nozzle = end.clone().addScaledVector(flow, -0.05).add(V(0, 0, 0.022));
      asm.add(cyl(0.004, 0.004, 0.018), 'messing', frame(nozzle, UP));
      asm.add(hex(0.006, 0.006), 'messing', frame(nozzle.clone().add(V(0, 0, 0.018)), UP));
      const fX = bodyFrontX(model, fr);
      const tankObs = obstacles(model, /^(intercooler_|charge_pipe_)/);
      const tankCands = [
        V(fX - 0.02, fr.core.min.y - 0.145 * ks, fr.crankZ + 0.075 * ks),
        V(fX + 0.04, fr.core.min.y - 0.155 * ks, fr.crankZ + 0.06 * ks),
        V(fX - 0.02, fr.core.max.y + 0.145 * ks, fr.crankZ + 0.075 * ks),
        V(fX - 0.08, fr.core.min.y - 0.125 * ks, fr.crankZ + 0.095 * ks)
      ];
      let tank = tankCands[0];
      let bestTankScore = Infinity;
      const tBox = new THREE.Box3();
      for (let ti2 = 0; ti2 < tankCands.length; ti2++) {
        const cand = tankCands[ti2];
        tBox.setFromCenterAndSize(cand, V(0.14, 0.10, 0.18));
        const sc = overlapVolume(tBox, tankObs) + ti2 * 1e-5;
        if (sc < bestTankScore) {
          bestTankScore = sc;
          tank = cand;
        }
      }
      asm.add(roundBox(0.12, 0.08, 0.16, 0.012), 'milchig', basis(tank, X, V(0, 1, 0)));
      asm.add(cyl(0.016, 0.016, 0.012), 'blau', frame(tank.clone().add(V(0, 0, 0.08)), UP));
      const pumpPos = tank.clone().add(V(0.06, 0, -0.06));
      asm.add(cyl(0.014, 0.014, 0.05), 'dunkel', frame(pumpPos, X));
      const brY = tank.y < fr.crankY ? fr.core.min.y : fr.core.max.y;
      const brLen = Math.max(0.02, Math.abs(tank.y - brY));
      asm.add(box(0.02, brLen, 0.008), 'alu', frame(V(tank.x + 0.03, (tank.y + brY) * 0.5, tank.z), X));
      asm.tube([pumpPos.clone().add(V(0.05, 0, 0)), tank.clone().lerp(nozzle, 0.5).add(V(0, 0, 0.1)), nozzle.clone().add(V(0, 0, 0.03))], 0.003, 'geflecht');
      addTag(asm, 'WMI', tank.clone().add(V(-0.0601, 0, 0)), X.clone().negate(), UP, 0.05, { bg: '#1d4ed8', fg: '#ffffff' });
    }
    meshes.push(...asm.meshes(), ...hotPipe.meshes(), ...coldPipe.meshes());
    return { meshes, hide: hide.length ? (id) => hide.some((re) => re.test(id)) : null };
  }

  // Frontkühler: vorhandenen Kühler vergrößern/verkleinern oder neu bauen
  if (coolers.length) {
    const f = IC_SIZE[option] || IC_SIZE.fmic_street;
    const c = centerOf(boxOf(coolers));
    const aligned = coolers.every((p) => Math.abs(p.quat.w) > 0.999);
    const sv = aligned ? V(f[0], f[1], f[2]) : V(1, 1, 1).multiplyScalar((f[0] + f[1] + f[2]) / 3);
    const clones = cloneParts(coolers, (part) => ({
      position: part.pos.clone().sub(c).multiply(sv).add(c),
      scale: part.scale.clone().multiply(sv)
    }), { suffix: '_tune' });
    for (const o of clones) o.userData.label = label;
    if (option === 'fmic_race') refinish(clones, /tank/, 0xd5dbe2, 0.92, 0.18);
    if (option === 'fmic_oem') refinish(clones, /tank/, 0x2b2f35, 0.4, 0.55);
    return { meshes: clones, hide: /^intercooler_[a-z_]+(_\d+)?$/ };
  }
  const asm = new Assembly(model, 'intercooler_front', label, 'intercooling', 'Ladeluft', V(-0.25, 0, 0), false, { housing: true });
  const fc = frontCooler(model, option, asm, hotCentroid, coldP);
  const hotPipe = new Assembly(model, 'charge_pipe_hot', `Ladeluftrohr heiß (${label})`, 'intercooling', 'Ladeluft', V(-0.12, 0, 0.1), false, { exactId: true });
  const coldPipe = new Assembly(model, 'charge_pipe_cold', `Ladeluftrohr kalt (${label})`, 'intercooling', 'Ladeluft', V(-0.12, 0, 0.1), false, { exactId: true });
  const r = 0.022 * Math.min(1.2, k);
  if (hotPs.length > 1) {
    const col = fc.hotPort.clone().add(V(0.08, 0, 0.03));
    const rBranch = r * 0.78;
    for (const p of hotPs) {
      chargePipe(hotPipe, [p, p.clone().add(V(0, 0, 0.04)), V(Math.min(p.x, col.x + 0.12), (p.y + col.y) / 2, Math.max(col.z, p.z - 0.04)), col], rBranch);
    }
    hotPipe.add(sphere(r * 1.18, 16), 'alu', new THREE.Matrix4().makeTranslation(col.x, col.y, col.z));
    chargePipe(hotPipe, [col, col.clone().lerp(fc.hotPort, 0.5), fc.hotPort], r);
  } else if (hotP) {
    const overBelt = Math.abs(hotP.y - fr.crankY) < 0.09 && hotP.z > fr.crankZ + 0.15;
    const hotRoute = overBelt
      ? [
          hotP,
          V(hotP.x - 0.04, fc.hotPort.y * 0.75, hotP.z + 0.03),
          V(fc.hotPort.x + 0.09, fc.hotPort.y, Math.max(fc.hotPort.z + 0.06, hotP.z * 0.65)),
          fc.hotPort.clone().add(V(0.05, 0, 0)),
          fc.hotPort
        ]
      : [hotP, hotP.clone().add(V(0, 0, 0.04)), V(Math.min(hotP.x, fc.hotPort.x + 0.12), hotP.y, Math.max(fc.hotPort.z, hotP.z - 0.05)), fc.hotPort.clone().add(V(0.06, 0, 0)), fc.hotPort];
    chargePipe(hotPipe, hotRoute, r);
  }
  if (coldP) {
    const coldOverBelt = Math.abs(coldP.y - fr.crankY) < 0.09 && coldP.z > fr.crankZ + 0.15;
    const coldRoute = coldOverBelt
      ? [
          fc.coldPort,
          fc.coldPort.clone().add(V(0.05, 0, 0)),
          V(fc.coldPort.x + 0.09, fc.coldPort.y, Math.max(coldP.z, fc.coldPort.z) + 0.03),
          V(coldP.x - 0.04, fc.coldPort.y * 0.7, coldP.z + 0.02),
          coldP
        ]
      : [fc.coldPort, fc.coldPort.clone().add(V(0.06, 0, 0)), V(Math.min(coldP.x, fc.coldPort.x + 0.06), (fc.coldPort.y + coldP.y) / 2, Math.max(coldP.z, fc.coldPort.z) + 0.04), coldP.clone().addScaledVector(ti.a, -0.05), coldP];
    chargePipe(coldPipe, coldRoute, r);
  }
  if (hotP && coldP && (hotPipes.length || coldPipes.length)) hidePipes();
  meshes.push(...asm.meshes(), ...hotPipe.meshes(), ...coldPipe.meshes());
  return { meshes, hide: hide.length ? (id) => hide.some((re) => re.test(id)) : null };
}

// ---------- Vergaser ----------

const FOUR_BARREL = ['carb_4bbl_holley', 'carb_blowthrough', 'carb_tri_power', 'carb_nikki4', 'carb_weber48ida'];
const SIDEDRAFT = ['carb_twinchoke', 'carb_dcoe40', 'carb_dcoe45', 'carb_dcoe48', 'carb_phh40', 'carb_phh44', 'carb_quad_itb', 'mfi_kugelfischer'];

// Vergaser an einer Drosselklappe: Gehäuse, Schwimmerkammern, Gestänge; mit Druckhaube bei Aufladung
function carbAtThrottle(model, asm, tbBox, a, option, boosted, k, plateMeshes, idxPrefix) {
  const c = centerOf(tbBox);
  const v = (optData('carbSystem', option) || { venturiMm: 40 }).venturiMm || 40;
  const size = Math.max(0.05, Math.min(0.13, (v / 40) * 0.07 * Math.max(0.8, k)));
  const inlet = c.clone().addScaledVector(a, -halfAlong(tbBox, a));
  let up = UP.clone().addScaledVector(a, -UP.dot(a));
  if (up.lengthSq() < 1e-4) up = X.clone().addScaledVector(a, -X.dot(a));
  up.normalize();
  const side = new THREE.Vector3().crossVectors(a, up).normalize();
  const body = inlet.clone().addScaledVector(a, -size * 0.45);
  const four = FOUR_BARREL.includes(option) || boosted;
  asm.add(box(size * 0.9, size * (four ? 1.1 : 0.8), size * (four ? 1.1 : 0.9)), 'aluguss', basis(body, a, up));
  // Lufttrichter + animierte Drosselklappenscheiben
  const bores = four ? 4 : SIDEDRAFT.includes(option) ? 2 : 1;
  const plateQuat = new THREE.Quaternion().setFromRotationMatrix(basis(V(0, 0, 0), a, up));
  for (let i = 0; i < bores; i++) {
    const off = bores === 4 ? [[-1, -1], [-1, 1], [1, -1], [1, 1]][i] : bores === 2 ? [[0, -1], [0, 1]][i] : [0, 0];
    const at = body.clone().addScaledVector(a, -size * 0.45).addScaledVector(up, off[0] * size * 0.25).addScaledVector(side, off[1] * size * 0.25);
    const vr = size * (bores === 1 ? 0.3 : 0.17);
    asm.add(torus(vr, 0.003), 'alu', frame(at, a));
    if (plateMeshes) {
      plateMeshes.push(...animatedPart(model, {
        partId: `carb_thr_plate_${idxPrefix}_${i + 1}`,
        label: 'Vergaser-Drosselklappe (animiert)',
        workshopGroup: 'fuel',
        dims: 'Kraftstoff',
        explode: a.clone().multiplyScalar(-0.12).add(V(0, 0, 0.06)),
        pos: at.clone().addScaledVector(a, size * 0.2),
        quat: plateQuat,
        k: { t: 'thr', ax: [0, 0, 1] }
      }, (pAsm) => {
        pAsm.add(cyl(vr * 0.88, vr * 0.88, 0.0022, 18), 'messing', frame(V(0, 0, 0), V(1, 0, 0)));
      }));
    }
  }
  // Schwimmerkammern unten bzw. vorne/hinten
  for (const s of four ? [-1, 1] : [-1]) {
    const bowl = body.clone().addScaledVector(side, s * size * 0.62).addScaledVector(up, -size * 0.1);
    asm.add(roundBox(size * 0.5, size * 0.75, size * 0.28, 0.008), 'aluguss', basis(bowl, a, up));
    asm.add(hex(0.006, 0.01), 'messing', frame(bowl.clone().addScaledVector(side, s * size * 0.15).addScaledVector(up, size * 0.38), up));
  }
  // Gasgestänge und Kraftstoffzulauf (auf Seite der Schwimmerkammer)
  const bowlSide = four ? 1 : -1;
  asm.add(cyl(0.004, 0.004, size * 0.8), 'stahl', frame(body.clone().addScaledVector(up, size * 0.5).addScaledVector(side, -size * 0.4), side));
  asm.add(box(0.004, size * 0.35, 0.012), 'stahl', frame(body.clone().addScaledVector(up, size * 0.6).addScaledVector(side, size * 0.42), up, a));
  asm.tube([body.clone().addScaledVector(up, size * 0.42).addScaledVector(side, bowlSide * size * 0.62), body.clone().addScaledVector(up, size * 0.7).addScaledVector(side, bowlSide * size * 0.85), body.clone().addScaledVector(up, size * 0.65).addScaledVector(side, bowlSide * size * 0.95).addScaledVector(a, size * 0.85)], 0.004, 'geflecht');
  const mouth = body.clone().addScaledVector(a, -size * 0.45);
  if (boosted) {
    // Druckhaube (Blow-Through-Hat) mit Anschluss für das Ladeluftrohr
    asm.add(lathe([[size * 0.72, 0], [size * 0.74, size * 0.1], [size * 0.6, size * 0.42], [size * 0.28, size * 0.55], [size * 0.2, size * 0.78], [0.0001, size * 0.78]], 32), 'alu', frame(mouth, a.clone().negate()));
    asm.add(cyl(size * 0.22, size * 0.22, size * 0.25, 24), 'alu', frame(mouth.clone().addScaledVector(a, -size * 0.6), a.clone().negate()));
    asm.add(hex(0.008, 0.012), 'stahl', frame(mouth.clone().addScaledVector(up, size * 0.4), up));
    return mouth.clone().addScaledVector(a, -size * 0.85);
  }
  // Saugmotor: Ansaugtrompete
  asm.add(lathe([[size * 0.3, 0], [size * 0.32, size * 0.25], [size * 0.42, size * 0.4], [size * 0.44, size * 0.42]], 32), 'alu', frame(mouth, a.clone().negate()));
  return mouth;
}

// Einspritzung statt Vergaser am Vergasermotor: Drosselklappe mit Einspritzdüse am Vergaserplatz
function efiAtCarb(model, carbParts, k, label, axisHint) {
  const b = boxOf(carbParts);
  const c = centerOf(b);
  const a = axisHint || axisOf(b, false);
  const asm = new Assembly(model, 'efi_throttle', label, 'fuel', 'Kraftstoff', V(0, -0.08, 0.04));
  const r = Math.max(0.016, Math.min(sizeOf(b).y, sizeOf(b).z, sizeOf(b).x) * 0.32);
  const len = Math.max(0.04, Math.max(sizeOf(b).x, sizeOf(b).y, sizeOf(b).z) * 0.55);
  const start = c.clone().addScaledVector(a, -len / 2);
  asm.add(lathe([[r * 1.25, 0], [r * 1.25, len * 0.12], [r * 1.1, len * 0.15], [r * 1.1, len * 0.85], [r * 1.25, len * 0.88], [r * 1.25, len]], 28), 'alu', frame(start, a));
  let up = UP.clone().addScaledVector(a, -UP.dot(a));
  if (up.lengthSq() < 1e-4) up = X.clone();
  up.normalize();
  const side = new THREE.Vector3().crossVectors(a, up).normalize();
  asm.add(box(0.022 * k, 0.03 * k, 0.012), 'kunststoff', basis(c.clone().addScaledVector(side, r * 1.3), a, up));
  const inj = c.clone().addScaledVector(a, len * 0.25).addScaledVector(up, r * 1.1);
  asm.add(cyl(0.006, 0.006, 0.03 * k), 'dunkel', frame(inj, up.clone().addScaledVector(a, -0.4).normalize()));
  asm.add(box(0.012, 0.014, 0.01), 'kunststoff', frame(inj.clone().addScaledVector(up, 0.03 * k), up));
  asm.tube([inj.clone().addScaledVector(up, 0.026 * k), inj.clone().addScaledVector(up, 0.06 * k).addScaledVector(side, 0.05 * k), inj.clone().addScaledVector(up, 0.05 * k).addScaledVector(side, 0.12 * k)], 0.0035, 'geflecht');
  const plateQuat = new THREE.Quaternion().setFromRotationMatrix(basis(V(0, 0, 0), a, up));
  const plate = animatedPart(model, {
    partId: 'efi_thr_plate',
    label: 'Drosselklappe (EFI, animiert)',
    workshopGroup: 'fuel',
    dims: 'Kraftstoff',
    explode: V(0, -0.08, 0.04),
    pos: c.clone(),
    quat: plateQuat,
    k: { t: 'thr', ax: [0, 0, 1] }
  }, (pAsm) => {
    pAsm.add(cyl(r * 0.96, r * 0.96, 0.0022, 20), 'messing', frame(V(0, 0, 0), V(1, 0, 0)));
  });
  return [...asm.meshes(), ...plate];
}

function carbSystem(model, option, ctx) {
  const fr = engineFrame(model);
  const k = fr.k;
  const label = optName('carbSystem', option, 'Gemischaufbereitung');
  const ownCarb = find(model, /^(carb_[a-z_]+|carburetor_body)(_\d+)*$/).filter((p) => !/^carb_air_scoop$/.test(p.obj.userData.partId));
  // Motor hat eigenen Vergaser (Motorrad, Sternmotor); ein nachgerüsteter Lader bläst direkt in dessen Mund
  if (ownCarb.length) {
    if (option === 'efi') {
      const keep = /^(carb_air_scoop)$/;
      const parts = ownCarb.filter((p) => !keep.test(p.obj.userData.partId));
      const filter = find(model, /^(air_filter|air_filter_base)(_\d+)?$/);
      const runner = find(model, /^(intake_runner|intake_rubber|induction_elbow)(_\d+)?$/);
      let axis = null;
      if (filter.length && runner.length) axis = centerOf(boxOf(runner)).sub(centerOf(boxOf(filter))).normalize();
      if (!axis && has(model, /^carb_air_scoop$/)) axis = UP.clone();
      return { meshes: efiAtCarb(model, parts, k, label, axis), hide: (id) => /^(carb_[a-z_]+|carburetor_body)(_\d+)*$/.test(id) && !keep.test(id) };
    }
    const stock = optData('carbSystem', ctx.stockCarb) || { venturiMm: 40 };
    const cur = optData('carbSystem', option) || stock;
    const s = THREE.MathUtils.clamp((cur.venturiMm || 40) / (stock.venturiMm || 40), 0.7, 1.4);
    const intake = find(model, /^(intake_runner|intake_rubber|induction_elbow)(_\d+)?$/);
    const cb = boxOf(ownCarb);
    const anchor = intake.length ? nearestOn(ownCarb, centerOf(boxOf(intake))).p : centerOf(cb);
    const isTurboFilter = (p) => Boolean(p.obj.userData.isTurboFilter);
    const turboFilterIds = new Set(model.parts.filter(isTurboFilter).map((p) => p.obj.userData.partId));
    const group = [...ownCarb, ...find(model, /^(air_filter|air_filter_base|air_filter_cap|filter_[a-z_]+)(_\d+)*$/).filter((p) => !isTurboFilter(p))];
    const clones = scaledClones(group, anchor, s, { suffix: '_tune' });
    for (const o of clones) if (/^(carb_body|carburetor_body)/.test(o.userData.partId)) o.userData.label = label;
    if (option === 'carb_tmr41') refinish(clones, /^carb_(body|float_bowl|slide_cap)/, 0x1f2329, 0.6, 0.35);
    if (option === 'carb_fcr41') refinish(clones, /^carb_(body|float_bowl)/, 0xc8a24a, 0.85, 0.3);
    const extra = [];
    let hide = /^(carb_[a-z_]+|carburetor_body|air_filter|air_filter_base|air_filter_cap|filter_[a-z_]+)(_\d+)*$/;
    if (option === 'carb_marvel') {
      // Schwimmervergaser statt Druckvergaser: Membrandeckel entfällt, Schwimmerkammer seitlich
      refinish(clones, /^carburetor_body/, 0x9a8c6a, 0.7, 0.45);
      const keep = [];
      for (const o of clones) {
        if (/^carb_(diaphragm|regulator_cover)/.test(o.userData.partId)) disposeObjectTree(o);
        else keep.push(o);
      }
      clones.length = 0;
      clones.push(...keep);
      const asm = new Assembly(model, 'carb_float_chamber', label, 'fuel', 'Kraftstoff', V(0, 0.08, -0.05));
      const c = centerOf(cb);
      asm.add(roundBox(sizeOf(cb).x * 0.6, sizeOf(cb).z * 0.7, 0.05, 0.01), 'aluguss', basis(V(c.x, cb.max.y + 0.026, c.z), X, UP));
      asm.add(hex(0.008, 0.01), 'messing', frame(V(c.x, cb.max.y + 0.05, c.z), V(0, 1, 0)));
      extra.push(...asm.meshes());
      hide = /^(carb_[a-z_]+|carburetor_body)(_\d+)*$/;
      if (has(model, /^carb_air_scoop$/)) hide = (id) => /^(carb_[a-z_]+|carburetor_body)(_\d+)*$/.test(id) && id !== 'carb_air_scoop';
    }
    const scoopKeep = typeof hide === 'function'
      ? (id) => !turboFilterIds.has(id) && hide(id)
      : (id) => !turboFilterIds.has(id) && hide.test(id) && id !== 'carb_air_scoop';
    const finalClones = [];
    for (const o of clones) {
      if (o.userData.partId === 'carb_air_scoop_tune') disposeObjectTree(o);
      else finalClones.push(o);
    }
    return { meshes: [...finalClones, ...extra], hide: scoopKeep };
  }
  // Vergaser an jeder Drosselklappe (Blow-Through bei Aufladung)
  const tbs = bySuffix(model.parts, 'throttle_body');
  if (!tbs.length) return null;
  const manifold = find(model, /^(intake_manifold|intake_runner)(_\d+)?$/);
  const meshes = [];
  const boosted = Boolean(ctx.boosted);
  const spigots = [];
  tbs.forEach(([suffix, parts], i) => {
    const b = boxOf(parts);
    const c = centerOf(b);
    let a = axisOf(b, true);
    const to = (manifold.length ? centerOf(boxOf(manifold)) : fr.center).sub(c);
    if (a.dot(to) < 0) a.negate();
    const asm = new Assembly(model, `carb_proc${suffix || `_${i + 1}`}`, boosted ? `Blow-Through-Vergaser (${label})` : label, 'fuel', 'Kraftstoff', a.clone().multiplyScalar(-0.12).add(V(0, 0, 0.06)), false, { housing: true });
    spigots.push({ p: carbAtThrottle(model, asm, b, a, option, boosted, k, meshes, i + 1), a });
    meshes.push(...asm.meshes());
  });
  // Unter Ladedruck: kaltes Ladeluftrohr neu bis an den Stutzen der Druckhaube führen
  let hideCold = false;
  const cold = find(model, /^(charge_pipe_cold|charge_pipe_supercharger)(_\d+)?(_[a-z_]+)?$/);
  if (boosted && cold.length && spigots.length) {
    const s = spigots[0];
    const up = pipeEnd(cold, s.p);
    if (up) {
      const pipe = new Assembly(model, 'charge_pipe_cold', `Ladeluftrohr zur Druckhaube (${label})`, 'intercooling', 'Ladeluft', V(0, 0, 0.15), false, { exactId: true });
      const r = THREE.MathUtils.clamp(up.r, 0.016, 0.03);
      const pts = arch(up.p, s.p.clone().addScaledVector(s.a, -0.05), 0.05);
      pts.push(s.p);
      chargePipe(pipe, pts, r);
      meshes.push(...pipe.meshes());
      hideCold = true;
    }
  }
  return {
    meshes,
    hide: (id) =>
      /^(throttle_body|throttle_plate|fuel_injector|fuel_rail)(_\d+)*$/.test(id) ||
      (hideCold && /^(charge_pipe_cold|charge_pipe_supercharger)(_\d+)?(_[a-z_]+)?$/.test(id)) ||
      (!boosted && /^(air_filter|air_filter_cap|air_filter_base|intake_hose)(_\d+)?$/.test(id))
  };
}

// ---------- Einzeldrosseln ohne Umbausatz (Wankel, Motorrad, Kompressor-V) ----------

function itbRetro(model) {
  const fr = engineFrame(model);
  const k = Math.max(0.7, fr.k);
  const asm = new Assembly(model, 'itb_retro', optName('airFilter', 'itb', 'Einzeldrosselklappen'), 'intake', 'Ansaugung', V(0, 0, 0.12));
  const filter = find(model, /^air_filter(_\d+)?$/);
  const base = find(model, /^air_filter_base(_\d+)?$/);
  const carb = find(model, /^(carb_body|carburetor_body)(_\d+)?$/);
  const mouths = [];
  if (carb.length && (filter.length || base.length)) {
    // Vergasermotor: Filter entfällt, offener Ansaugtrichter direkt am Vergasermund
    const fb = boxOf(base.length ? base : filter);
    const cb = boxOf(carb);
    const dir = centerOf(fb).sub(centerOf(cb)).normalize();
    const s = sizeOf(cb);
    const r = Math.max(0.014, (s.x + s.y + s.z - Math.abs(s.dot(dir))) * 0.16);
    const mouth = base.length ? centerOf(boxOf(base)) : centerOf(fb).addScaledVector(dir, -halfAlong(fb, dir));
    asm.add(lathe([[r, 0], [r * 1.04, r * 0.8], [r * 1.35, r * 1.35], [r * 1.75, r * 1.6], [r * 1.8, r * 1.62]], 32), 'alu', frame(mouth, dir));
    asm.add(cyl(r * 1.1, r * 1.1, 0.008, 24), 'gummi', frame(mouth.clone().addScaledVector(dir, -0.004), dir));
    mouths.push(mouth.clone().addScaledVector(dir, r * 1.6));
    return { meshes: asm.meshes(), hide: /^(air_filter|air_filter_cap|air_filter_base)(_\d+)?$/, mouths };
  }
  const blower = find(model, /^supercharger_housing(_\d+)?$/);
  // Schraubenkompressor im V-Tal: Einzeldrossel-Trichter nach oben (+Z) auf dem Kompressorgehäuse anordnen
  if (blower.length) {
    const bb = boxOf(blower);
    const bc = centerOf(bb);
    const bs = sizeOf(bb);
    const pistons = find(model, /^piston(_\d+)*$/).map((p) => centerOf(boxOf([p])));
    const left = pistons.filter((p) => p.y < fr.crankY - 0.02);
    const right = pistons.filter((p) => p.y > fr.crankY + 0.02);
    const isTwoBank = left.length > 0 && right.length > 0;
    const marginX = Math.min(0.03, bs.x * 0.12);
    const xMin = bb.min.x + marginX;
    const xMax = bb.max.x - marginX;
    const fitRowXs = (pts) => {
      const n = Math.max(1, pts.length);
      if (n === 1) return [bc.x];
      const raw = pts.map((p) => THREE.MathUtils.clamp(p.x, xMin, xMax)).sort((a, b) => a - b);
      // Wenn Zylinderpaare sehr dicht liegen (z. B. W12/W16), gleichmäßig über die Gehäuselänge verteilen
      const minGap = raw.reduce((m, x, idx) => (idx ? Math.min(m, x - raw[idx - 1]) : m), Infinity);
      if (minGap < (xMax - xMin) / (n * 1.8)) {
        return Array.from({ length: n }, (_, idx) => xMin + ((xMax - xMin) * idx) / (n - 1));
      }
      return raw;
    };
    const rows = isTwoBank
      ? [
          { y: bc.y - Math.min(bs.y * 0.25, 0.048), xs: fitRowXs(left) },
          { y: bc.y + Math.min(bs.y * 0.25, 0.048), xs: fitRowXs(right) }
        ]
      : [{ y: bc.y, xs: fitRowXs(pistons.length ? pistons : [bc]) }];
    const maxPerRow = Math.max(...rows.map((row) => row.xs.length), 1);
    const r = THREE.MathUtils.clamp(
      Math.min(0.019 * k, (xMax - xMin) / Math.max(2, maxPerRow * 3.1), bs.y * (isTwoBank ? 0.15 : 0.28)),
      0.009,
      0.022
    );
    const zBase = bb.max.z - 0.004;
    const extraPlates = [];
    for (const row of rows) {
      for (const x of row.xs) {
        const start = V(x, row.y, zBase);
        asm.add(cyl(r * 1.15, r * 1.15, 0.01, 24), 'aluguss', frame(start, UP));
        asm.add(cyl(r, r, 0.036 * k, 24), 'alu', frame(start.clone().add(V(0, 0, 0.01)), UP));
        const t0 = start.clone().add(V(0, 0, 0.01 + 0.036 * k));
        asm.add(lathe([[r * 0.95, 0], [r, r * 0.9], [r * 1.32, r * 1.55], [r * 1.65, r * 1.85], [r * 1.7, r * 1.88]], 32), 'alu', frame(t0, UP));
        mouths.push(t0.clone().add(V(0, 0, r * 1.85)));
        extraPlates.push(...animatedPart(model, {
          partId: `itb_thr_plate_${extraPlates.length + 1}`,
          label: 'Einzeldrosselklappe (animiert)',
          workshopGroup: 'intake',
          dims: 'Ansaugung',
          explode: V(0, 0, 0.12),
          pos: start.clone().add(V(0, 0, 0.01 + 0.018 * k)),
          k: { t: 'thr', ax: [1, 0, 0] }
        }, (pAsm) => {
          pAsm.add(cyl(r * 0.88, r * 0.88, 0.002, 18), 'messing', frame(V(0, 0, 0), UP));
        }));
      }
      if (row.xs.length > 1) {
        const sideShift = Math.sign(row.y - bc.y) || 1;
        asm.rod(
          V(row.xs[0] - 0.012, row.y + sideShift * r * 1.25, zBase + 0.025 * k),
          V(row.xs[row.xs.length - 1] + 0.012, row.y + sideShift * r * 1.25, zBase + 0.025 * k),
          0.0035,
          'stahl'
        );
      }
    }
    return {
      meshes: [...asm.meshes(), ...extraPlates],
      hide: /^(throttle_body|throttle_plate|efi_throttle(_[a-z_]+)?|air_filter|air_filter_cap|air_filter_base|intake_hose)(_\d+)?$/,
      mouths
    };
  }
  const manifold = find(model, /^(intake_manifold|intake_runner)(_\d+)?$/);
  const efi = find(model, /^efi_throttle(_[a-z_]+)?$/);
  const ref = manifold.length ? boxOf(manifold) : efi.length ? boxOf(efi) : boxOf(find(model, /^throttle_body(_\d+)?$/));
  if (ref.isEmpty()) return null;
  const side = Math.sign(centerOf(ref).y - fr.crankY) || -1;
  const out = V(0, side, 0);
  let xs = bySuffix(model.parts, 'rotor_housing').map(([, p]) => centerOf(boxOf(p)).x);
  if (!xs.length) xs = find(model, /^piston(_\d+)*$/).map((p) => centerOf(boxOf([p])).x);
  if (!xs.length) xs = [centerOf(ref).x];
  xs.sort((a, b) => a - b);
  const r = 0.021 * k;
  const z = centerOf(ref).z + sizeOf(ref).z * 0.15;
  const edge = side > 0 ? ref.max.y : ref.min.y;
  const extraPlates = [];
  for (const x of xs) {
    const start = V(x, edge - side * 0.01, z);
    asm.add(cyl(r * 1.15, r * 1.15, 0.012, 24), 'aluguss', frame(start, out));
    asm.add(cyl(r, r, 0.045 * k, 24), 'alu', frame(start.clone().addScaledVector(out, 0.012), out));
    const t0 = start.clone().addScaledVector(out, 0.012 + 0.045 * k);
    asm.add(lathe([[r * 0.95, 0], [r, r * 0.9], [r * 1.35, r * 1.6], [r * 1.75, r * 1.9], [r * 1.8, r * 1.92]], 32), 'alu', frame(t0, out));
    mouths.push(t0.clone().addScaledVector(out, r * 1.9));
    extraPlates.push(...animatedPart(model, {
      partId: `itb_thr_plate_${extraPlates.length + 1}`,
      label: 'Einzeldrosselklappe (animiert)',
      workshopGroup: 'intake',
      dims: 'Ansaugung',
      explode: V(0, 0, 0.12),
      pos: start.clone().addScaledVector(out, 0.012 + 0.022 * k),
      k: { t: 'thr', ax: [1, 0, 0] }
    }, (pAsm) => {
      pAsm.add(cyl(r * 0.88, r * 0.88, 0.002, 18), 'messing', frame(V(0, 0, 0), out));
    }));
    // Drosselwelle mit Hebel
    asm.add(box(0.006, 0.02 * k, 0.012), 'stahl', frame(start.clone().addScaledVector(out, 0.035 * k).add(V(0, 0, r * 1.2)), UP));
  }
  if (xs.length > 1) asm.rod(V(xs[0] - 0.02, edge + side * 0.03 * k, z + r * 1.3), V(xs[xs.length - 1] + 0.02, edge + side * 0.03 * k, z + r * 1.3), 0.004, 'stahl');
  return {
    meshes: [...asm.meshes(), ...extraPlates],
    hide: /^(throttle_body|throttle_plate|efi_throttle(_[a-z_]+)?|air_filter|air_filter_cap|air_filter_base|air_filter_clamp|intake_hose)(_\d+)?$/,
    mouths
  };
}

// ---------- Einzeldrosseln unter Ladedruck: Druckplenum über den Trichtern ----------

const BOOST_KEEP_INTAKE = /^(air_filter|air_filter_cap|air_filter_base|air_filter_clamp|intake_hose)(_\d+)?$/;

function itbPlenum(model) {
  const stacks = find(model, /^(velocity_stack|itb_trumpet|intake_trumpet)(_\d+)*$/);
  let pre = null;
  let b;
  if (stacks.length) b = boxOf(stacks).expandByScalar(0.018);
  else {
    pre = itbRetro(model);
    if (!pre) return null;
    b = new THREE.Box3();
    for (const m of pre.meshes) {
      m.updateMatrix();
      m.geometry.computeBoundingBox();
      b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrix));
    }
    b.expandByScalar(0.018);
  }
  const c = centerOf(b);
  const s = sizeOf(b);
  const asm = new Assembly(model, 'itb_plenum', 'Carbon-Druckplenum für Einzeldrosseln (Turbo-ITB)', 'intake', 'Ansaugung', V(0, 0, 0.16), false, { housing: true });
  asm.add(roundBox(s.x, s.y, s.z, Math.min(0.03, s.y * 0.3)), 'carbon', basis(c, X, V(0, 1, 0)));
  // Einlassstutzen zum Ladeluftrohr
  const cold = find(model, /^(charge_pipe_cold|charge_pipe_supercharger)(_\d+)?(_[a-z_]+)?$/);
  const fr = engineFrame(model);
  const awayY = Math.sign(c.y - fr.crankY) || 1;
  const spigot = V(b.min.x, c.y, c.z);
  asm.add(cyl(0.028, 0.028, 0.05, 24), 'alu', frame(spigot, X.clone().negate()));
  if (cold.length) {
    const end = nearestOn(cold, spigot);
    if (end) asm.tube([spigot.clone().add(V(-0.05, 0, 0)), spigot.clone().add(V(-0.09, awayY * 0.01, 0)), end.p.clone().lerp(spigot, 0.3).add(V(0, 0, 0.03)), end.p], 0.024, 'alu');
  }
  addTag(asm, 'ITB BOOST', V(c.x, c.y, b.max.z + 0.001), UP, X.clone().negate(), Math.min(0.09, s.x * 0.4));
  if (pre) {
    // Aufgeladenen Motoren ohne itb.glb bleibt der Luftfilter & Ansaugschlauch am Verdichter erhalten
    const hide = pre.hide
      ? (id) => !BOOST_KEEP_INTAKE.test(id) && (typeof pre.hide === 'function' ? pre.hide(id) : pre.hide.test(id))
      : null;
    return { meshes: [...pre.meshes, ...asm.meshes()], hide };
  }
  return { meshes: asm.meshes() };
}

// ---------- Luftfilter-Einheit an der Ansaugöffnung (Sternmotor, sonst Ansaugtrakt) ----------

function filterAtInlet(model, option, ctx) {
  const unit = ctx.units && ctx.filterUnit && ctx.units[ctx.filterUnit];
  if (!unit) return null;
  const scoop = find(model, /^carb_air_scoop$/);
  let foot;
  let axis;
  let radius;
  if (scoop.length) {
    const b = boxOf(scoop);
    const c = centerOf(b);
    foot = V(c.x, c.y, b.min.z);
    axis = V(0, 0, -1);
    radius = Math.min(sizeOf(b).x, sizeOf(b).y) * 0.45;
  } else {
    const t = intakeTarget(model);
    if (!t) return null;
    foot = t.c.clone().addScaledVector(t.away, halfAlong(t.box, t.away));
    axis = t.away.clone();
    radius = Math.min(...sizeOf(t.box).toArray()) * 0.45;
  }
  const meshes = placeUnit(unit, { position: foot, quaternion: Q_FROM_Z(axis), scale: Math.max(0.4, radius / 0.062) }, { label: '', explode: [0, 0, -0.1] });
  return { meshes };
}

// ---------- Zweitakt: Vergasergröße und Drehschieber ----------

function twoStrokeCarb(model, option, ctx) {
  const stock = optData('twoStrokeCarb', ctx.stockOption) || { venturiMm: 24 };
  const cur = optData('twoStrokeCarb', option) || stock;
  const s = THREE.MathUtils.clamp((cur.venturiMm || 24) / (stock.venturiMm || 24), 0.55, 1.9);
  const label = optName('twoStrokeCarb', option, 'Vergaser');
  const meshes = [];
  const bodies = bySuffix(model.parts, 'carb_body');
  if (!bodies.length) return null;
  const turboFilterIds = new Set(model.parts.filter((p) => p.obj.userData.isTurboFilter).map((p) => p.obj.userData.partId));
  for (const [suffix] of bodies) {
    const re = suffix
      ? new RegExp(`^(?:(?:carb_[a-z_]+?(?:_\\d+)?|air_filter|air_filter_base|air_filter_cap|filter_[a-z_]+?(?:_\\d+)?)${suffix})$`)
      : /^(carb_[a-z_]+|air_filter|air_filter_base|air_filter_cap|filter_[a-z_]+)(_\d+)*$/;
    const group = find(model, re).filter((p) => !p.obj.userData.isTurboFilter);
    const rubber = find(model, new RegExp(`^intake_rubber${suffix}$`));
    const anchor = rubber.length ? nearestOn(group, centerOf(boxOf(rubber))).p : centerOf(boxOf(group));
    const clones = scaledClones(group, anchor, s, { suffix: '_tune' });
    for (const o of clones) if (/^carb_body/.test(o.userData.partId)) o.userData.label = label;
    meshes.push(...clones);
  }
  return {
    meshes,
    hide: (id) => !turboFilterIds.has(id) && /^(carb_[a-z_]+|air_filter|air_filter_base|air_filter_cap|filter_[a-z_]+)(_\d+)*$/.test(id)
  };
}

function rotaryValve(model) {
  const cages = bySuffix(model.parts, 'reed_cage');
  if (!cages.length) return null;
  const asm = new Assembly(model, 'rotary_valve', optName('twoStrokeReeds', 'reed_rotary', 'Drehschieber-Einlass'), 'intake', 'Ansaugung', V(0, -0.08, 0));
  const extraMeshes = [];
  cages.forEach(([suffix, parts], ci) => {
    const b = boxOf(parts);
    const c = centerOf(b);
    const rubber = find(model, new RegExp(`^intake_rubber${suffix}$`));
    const dir = rubber.length ? centerOf(boxOf(rubber)).sub(c).normalize() : V(0, -1, 0);
    const R = Math.max(sizeOf(b).x, sizeOf(b).y, sizeOf(b).z) * 0.75;
    asm.add(cyl(R, R, 0.014, 40), 'aluguss', frame(c.clone().addScaledVector(dir, -0.004), dir));
    const discQuat = new THREE.Quaternion().setFromRotationMatrix(frame(V(0, 0, 0), dir));
    extraMeshes.push(...animatedPart(model, {
      partId: cages.length > 1 ? `rotary_valve_disc_${ci + 1}` : 'rotary_valve_disc',
      label: 'Carbon-Drehschieberscheibe (animiert)',
      workshopGroup: 'intake',
      dims: 'Ansaugung',
      explode: V(0, -0.08, 0),
      pos: c.clone().addScaledVector(dir, 0.011),
      quat: discQuat,
      k: { t: 'rot', r: 1, ax: [0, 1, 0] }
    }, (dAsm) => {
      dAsm.add(cyl(R * 0.94, R * 0.94, 0.0025, 40), 'carbon');
      // Sichtbares Einlass-Steuerfenster (Markierung für Drehung)
      dAsm.add(box(R * 0.35, 0.0032, R * 0.55), 'alu', new THREE.Matrix4().makeTranslation(R * 0.48, 0.00125, 0));
    }));
    asm.add(cyl(R * 0.5, R * 0.5, 0.012, 32), 'aluguss', frame(c.clone().addScaledVector(dir, 0.012), dir));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const side = new THREE.Vector3().crossVectors(dir, UP);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      side.normalize();
      const up = new THREE.Vector3().crossVectors(side, dir).normalize();
      asm.add(hex(0.004, 0.005), 'stahl', frame(c.clone().addScaledVector(dir, 0.01).addScaledVector(side, Math.cos(a) * R * 0.85).addScaledVector(up, Math.sin(a) * R * 0.85), dir));
    }
  });
  return { meshes: [...asm.meshes(), ...extraMeshes], hide: /^(reed_cage|reed_petals)(_\d+)?$/ };
}

export const INDUCTION_BUILDERS = {
  turboCharger: retroTurbo,
  intercooler,
  carbSystem,
  itbPlenum,
  itbRetro,
  airFilter: filterAtInlet,
  twoStrokeCarb,
  twoStrokeReeds: rotaryValve
};
