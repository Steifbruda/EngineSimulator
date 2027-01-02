// Anbauteile für die Detailmodelle, die es nicht als eigenen Blender-Umbausatz gibt:
// Wastegate und Schubumluft, Lachgas, Ölkühler und Trockensumpf, Benzindruckregler, Kat-Ersatzrohr.
// Jedes Teil wird an den echten Bauteilen des Modells vermessen und in Wurzelkoordinaten gebaut
// (Meter, X entlang der Kurbelwelle, Z nach oben). Die Seiten (Ansaug-/Abgasseite) ergeben sich
// aus den Teilen selbst, nicht aus Annahmen.
import {
  THREE, UP, AXES, boxOf, halfAlong, axisOf, surface, bySuffix, horizontal, frame, lathe, cyl, hex, torus, box, tube,
  Assembly, animatedPart, anFitting, find, engineFrame, intakeTarget, centerOf, sizeOf, turbineOutlets, optName, nearestOn
} from './bolt-on-core.js?v=20270102e';
import { disposeObjectTree } from './materials.js?v=20261227p';
import { HEAD_BUILDERS } from './bolt-ons-head.js?v=20270102e';
import { EXHAUST_BUILDERS } from './bolt-ons-exhaust.js?v=20270102e';
import { DRIVE_BUILDERS } from './bolt-ons-drive.js?v=20270102e';
import { INDUCTION_BUILDERS } from './bolt-ons-induction.js?v=20270102e';
import { MISC_BUILDERS } from './bolt-ons-misc.js?v=20270102e';

// ---------- Wastegate, Schubumluft, BOV ----------

function wastegates(model, option) {
  const turbines = bySuffix(model.parts, 'turbine_housing');
  if (!turbines.length) return null;
  const block = boxOf(model.parts.filter((p) => /^engine_block$/.test(p.obj.userData.partId)));
  const center = block.isEmpty() ? boxOf(model.parts).getCenter(new THREE.Vector3()) : block.getCenter(new THREE.Vector3());
  // Hindernisse: alle Teile außer Lader und Rohren direkt am Lader
  const obstacles = model.parts
    .filter((p) => !/^(turbine_|turbo_|compressor_|vband|wastegate|turbine_outlet)/.test(p.obj.userData.partId))
    .map((p) => boxOf([p]))
    .filter((b) => !b.isEmpty());
  const overlap = (b) => {
    let sum = 0;
    for (const o of obstacles) {
      const i = b.clone().intersect(o);
      if (!i.isEmpty()) {
        const s = i.getSize(new THREE.Vector3());
        sum += s.x * s.y * s.z;
      }
    }
    return sum;
  };
  const dual = option === 'dual_external_wg';
  const perTurbo = dual && turbines.length === 1 ? 2 : 1;
  const capColor = dual ? 'blau' : 'rot';
  const label = dual ? 'Dual 50mm V-Band Wastegates (ALS)' : 'Externes 44mm Wastegate (Screamer)';
  const meshes = [];
  turbines.forEach(([, parts], i) => {
    const ownSet = new Set(parts.map((p) => p.obj.userData.partId));
    const localObstacles = model.parts
      .filter((p) => !ownSet.has(p.obj.userData.partId) && !/^(vband|wastegate|turbine_outlet)/.test(p.obj.userData.partId))
      .map((p) => boxOf([p]))
      .filter((b) => !b.isEmpty());
    const localOverlap = (b) => {
      let sum = 0;
      for (const o of localObstacles) {
        const ix = b.clone().intersect(o);
        if (!ix.isEmpty()) {
          const s = ix.getSize(new THREE.Vector3());
          sum += s.x * s.y * s.z;
        }
      }
      return sum;
    };
    const tb = boxOf(parts);
    const tc = tb.getCenter(new THREE.Vector3());
    const inward = horizontal(center.clone().sub(tc));
    const outward = inward.clone().negate();
    const along = new THREE.Vector3().crossVectors(UP, inward).normalize();
    const scale = dual ? 1.12 : 1; // 50 statt 44 mm
    for (let k = 0; k < perTurbo; k++) {
      const offset = perTurbo === 2 ? (k - 0.5) * 0.085 : 0;
      const ts = tb.getSize(new THREE.Vector3());
      // Mögliche Plätze am Turbineneinlass; gewählt wird der mit den wenigsten Überschneidungen
      const candidates = [
        tc.clone().addScaledVector(inward, halfAlong(tb, inward) + 0.032).addScaledVector(UP, ts.z * 0.22),
        tc.clone().addScaledVector(inward, halfAlong(tb, inward) * 0.4).addScaledVector(UP, ts.z / 2 + 0.006),
        tc.clone().addScaledVector(UP, ts.z / 2 + 0.006),
        tc.clone().addScaledVector(along, halfAlong(tb, along) + 0.04).addScaledVector(UP, ts.z * 0.2),
        tc.clone().addScaledVector(along, -halfAlong(tb, along) - 0.04).addScaledVector(UP, ts.z * 0.2)
      ].map((p) => p.addScaledVector(along, offset));
      const route = (base, reach) => {
        const out = base.clone().addScaledVector(outward, 0.027 * scale).addScaledVector(UP, 0.02 * scale);
        return [
          out,
          out.clone().addScaledVector(outward, reach * 0.45),
          out.clone().addScaledVector(outward, reach * 0.9).addScaledVector(UP, 0.05),
          out.clone().addScaledVector(outward, reach).addScaledVector(UP, 0.17)
        ];
      };
      const pipeBox = (pts) => {
        const b = new THREE.Box3();
        for (let i = 1; i < pts.length; i++) b.union(new THREE.Box3().setFromPoints([pts[i - 1], pts[i]]).expandByScalar(0.018));
        return b;
      };
      let best = null;
      for (const base of candidates) {
        const body = new THREE.Box3().setFromCenterAndSize(base.clone().addScaledVector(UP, 0.045), new THREE.Vector3(0.08, 0.08, 0.09));
        for (const reach of [0.085, 0.13, 0.18, 0.24]) {
          const pts = route(base, reach);
          const score = localOverlap(body) * 3 + localOverlap(pipeBox(pts)) + reach * 1e-5;
          if (!best || score < best.score) best = { score, base, pts };
        }
      }
      const base = best.base;
      const asm = new Assembly(
        model,
        `wastegate_${i * perTurbo + k + 1}`,
        label,
        'turbo',
        'Ladedruck',
        outward.clone().multiplyScalar(0.12).addScaledVector(UP, 0.14),
        true
      );
      const f = frame(base, UP, outward);
      // Abzweig zum Ventilgehäuse: Rohr direkt bis zum eigenen Turbinengehäuse
      const near = nearestOn(parts, base);
      const feedTarget = near ? near.p : tc.clone();
      const feedMid = base.clone().lerp(feedTarget, 0.5).addScaledVector(UP, -0.012);
      asm.add(tube([feedTarget, feedMid, base.clone()], 0.017 * scale), 'abgas');
      // Ventilgehäuse aus Edelstahlguss mit V-Band-Flanschen
      asm.add(lathe([[0, 0], [0.021, 0], [0.023, 0.004], [0.029, 0.01], [0.029, 0.03], [0.034, 0.034], [0.034, 0.042], [0, 0.042]].map(([r, y]) => [r * scale, y * scale])), 'abgas', f);
      asm.add(torus(0.024 * scale, 0.0035), 'stahl', frame(base.clone().addScaledVector(UP, 0.003), UP));
      // Membrandose aus Alu, eloxierter Deckel, Druckanschlüsse
      asm.add(lathe([[0, 0], [0.039, 0], [0.041, 0.005], [0.041, 0.026], [0.037, 0.031], [0, 0.031]].map(([r, y]) => [r * scale, y * scale])), 'alu', frame(base.clone().addScaledVector(UP, 0.042 * scale), UP, outward));
      asm.add(cyl(0.031 * scale, 0.028 * scale, 0.011), capColor, frame(base.clone().addScaledVector(UP, 0.073 * scale), UP));
      for (const s of [-1, 1]) {
        asm.add(cyl(0.0032, 0.0032, 0.014), 'messing', frame(base.clone().addScaledVector(UP, 0.058 * scale).addScaledVector(along, s * 0.038 * scale), along.clone().multiplyScalar(s)));
      }
      // Screamer-Pipe: seitlicher Auslass, Bogen nach außen und oben, Titan
      const pipe = best.pts;
      asm.add(tube(pipe, 0.019 * scale), 'titan');
      asm.add(torus(0.0205 * scale, 0.003), 'titan', frame(pipe[3], UP));
      const wgValve = animatedPart(model, {
        partId: `wastegate_valve_${i * perTurbo + k + 1}`,
        label: 'Wastegate-Ventilstößel (animiert)',
        workshopGroup: 'turbo',
        dims: 'Ladedruck',
        explode: outward.clone().multiplyScalar(0.12).addScaledVector(UP, 0.14),
        pos: base.clone().addScaledVector(UP, 0.032 * scale),
        k: { t: 'wg', l: 0.007 }
      }, (vAsm) => {
        vAsm.add(cyl(0.011 * scale, 0.011 * scale, 0.018 * scale, 18), 'chrom', frame(new THREE.Vector3(0, 0, -0.014 * scale), UP));
      });
      meshes.push(...asm.meshes(), ...wgValve);
    }
  });
  return { meshes };
}

function blowOff(model, option) {
  let pipes = find(model, /^(charge_pipe_cold|charge_pipe_supercharger)(_\d+)?(_[a-z_]+)?$/);
  // Ohne Ladeluftrohr sitzt das Ventil direkt am Verdichtergehäuse
  if (!pipes.length) pipes = find(model, /^(charge_pipe_hot|compressor_housing|supercharger_housing|induction_elbow|blower_case)(_\d+)?(_[a-z_]+)?$/);
  if (!pipes.length) return null;
  const throttles = model.parts.filter((p) => /^throttle_body(_\d+)?$/.test(p.obj.userData.partId));
  const target = boxOf(throttles.length ? throttles : pipes).getCenter(new THREE.Vector3());
  // Ventil kurz vor der Drosselklappe, oben auf dem Rohr
  const points = pipes.flatMap((p) => surface(p));
  let best = null;
  for (const s of points) {
    const d = s.p.distanceTo(target);
    if (d < 0.07 || d > 0.17) continue;
    const score = s.n.z * 2 - Math.abs(d - 0.11) * 4;
    if (!best || score > best.score) best = { ...s, score };
  }
  if (!best) {
    points.sort((a, b) => a.p.distanceTo(target) - b.p.distanceTo(target));
    best = points.slice(0, Math.max(1, points.length / 4)).sort((a, b) => b.n.z - a.n.z)[0];
  }
  const n = best.n.clone().addScaledVector(UP, 0.8).normalize();
  const at = best.p.clone().addScaledVector(n, -0.003);
  const side = new THREE.Vector3().crossVectors(n, AXES[0]);
  if (side.lengthSq() < 1e-4) side.crossVectors(n, AXES[1]);
  side.normalize();
  const labels = {
    open_bov: 'Offenes HKS / Tial Blow-Off Ventil',
    turbo_flutter: 'BOV-Delete (Blindstopfen, Compressor Flutter)',
    forged_diverter: 'Billet Kolben-Schubumluftventil',
    internal_recirc: 'Serien-Schubumluftventil mit Rückführschlauch'
  };
  const s = THREE.MathUtils.clamp(engineFrame(model).k, 0.55, 1.15);
  const asm = new Assembly(model, 'bov', labels[option], 'turbo', 'Ladeluft', n.clone().multiplyScalar(0.11 * s));
  // Aufgeschweißter Stutzen
  asm.add(cyl(0.017 * s, 0.017 * s, 0.012 * s), 'alu', frame(at, n));
  const top = at.clone().addScaledVector(n, 0.012 * s);
  const extraMeshes = [];
  if (option === 'turbo_flutter') {
    asm.add(cyl(0.0165 * s, 0.0155 * s, 0.01 * s), 'alu', frame(top, n));
    asm.add(hex(0.0075 * s, 0.005 * s), 'stahl', frame(top.clone().addScaledVector(n, 0.01 * s), n));
  } else if (option === 'open_bov') {
    asm.add(lathe([[0, 0], [0.019, 0], [0.023, 0.006], [0.023, 0.036], [0.02, 0.04], [0, 0.04]].map(([r, y]) => [r * s, y * s])), 'blau', frame(top, n, side));
    asm.add(cyl(0.017 * s, 0.015 * s, 0.012 * s), 'dunkel', frame(top.clone().addScaledVector(n, 0.04 * s), n));
    // offener Trompetenauslass zur Seite
    asm.add(lathe([[0.009, 0], [0.0105, 0.016], [0.0155, 0.028], [0.0145, 0.03], [0.0088, 0.016], [0.0075, 0]].map(([r, y]) => [r * s, y * s])), 'alu', frame(top.clone().addScaledVector(n, 0.016 * s).addScaledVector(side, 0.018 * s), side));
    const bovQuat = new THREE.Quaternion().setFromUnitVectors(UP, n);
    extraMeshes.push(...animatedPart(model, {
      partId: 'bov_piston',
      label: 'Blow-Off Ventilkolben (animiert)',
      workshopGroup: 'turbo',
      dims: 'Ladedruck',
      explode: n.clone().multiplyScalar(0.11 * s),
      pos: top.clone().addScaledVector(n, 0.048 * s),
      quat: bovQuat,
      k: { t: 'bov', l: 0.008 * s }
    }, (bAsm) => {
      bAsm.add(cyl(0.011 * s, 0.011 * s, 0.01 * s, 20), 'rot', frame(new THREE.Vector3(0, 0, -0.004 * s), UP));
    }));
  } else if (option === 'internal_recirc') {
    // Kunststoff-Membranventil wie ab Werk, Rückführung in den Ansaugschlauch
    asm.add(lathe([[0, 0], [0.017, 0], [0.018, 0.004], [0.018, 0.026], [0.014, 0.03], [0, 0.03]].map(([r, y]) => [r * s, y * s])), 'kunststoff', frame(top, n, side));
    asm.add(box(0.012 * s, 0.014 * s, 0.01 * s), 'kunststoff', frame(top.clone().addScaledVector(n, 0.03 * s).addScaledVector(side, 0.012 * s), n, side));
    const barb = top.clone().addScaledVector(n, 0.012 * s).addScaledVector(side, 0.017 * s);
    asm.add(cyl(0.0065 * s, 0.0065 * s, 0.02 * s), 'kunststoff', frame(barb, side));
    const hoseStart = barb.clone().addScaledVector(side, 0.018 * s);
    asm.add(tube([hoseStart, hoseStart.clone().addScaledVector(side, 0.03 * s).addScaledVector(n, -0.015 * s), hoseStart.clone().addScaledVector(side, 0.055 * s).addScaledVector(n, -0.05 * s), hoseStart.clone().addScaledVector(side, 0.06 * s).addScaledVector(n, -0.09 * s)], 0.0095 * s), 'gummi');
  } else {
    asm.add(lathe([[0, 0], [0.018, 0], [0.019, 0.004], [0.019, 0.034], [0, 0.034]].map(([r, y]) => [r * s, y * s])), 'alu', frame(top, n, side));
    asm.add(cyl(0.0195 * s, 0.018 * s, 0.01 * s), 'dunkel', frame(top.clone().addScaledVector(n, 0.034 * s), n));
    const barb = top.clone().addScaledVector(n, 0.014 * s).addScaledVector(side, 0.018 * s);
    asm.add(cyl(0.006 * s, 0.006 * s, 0.022 * s), 'messing', frame(barb, side));
    const hoseStart = barb.clone().addScaledVector(side, 0.02 * s);
    asm.add(tube([hoseStart, hoseStart.clone().addScaledVector(side, 0.03 * s).addScaledVector(n, -0.02 * s), hoseStart.clone().addScaledVector(side, 0.05 * s).addScaledVector(n, -0.06 * s)], 0.009 * s), 'gummi');
    const bovQuat = new THREE.Quaternion().setFromUnitVectors(UP, n);
    extraMeshes.push(...animatedPart(model, {
      partId: 'bov_piston',
      label: 'Schubumluft-Kolben (animiert)',
      workshopGroup: 'turbo',
      dims: 'Ladedruck',
      explode: n.clone().multiplyScalar(0.11 * s),
      pos: top.clone().addScaledVector(n, 0.042 * s),
      quat: bovQuat,
      k: { t: 'bov', l: 0.007 * s }
    }, (bAsm) => {
      bAsm.add(cyl(0.01 * s, 0.01 * s, 0.008 * s, 20), 'blau', frame(new THREE.Vector3(0, 0, -0.003 * s), UP));
    }));
  }
  return { meshes: [...asm.meshes(), ...extraMeshes] };
}

// ---------- Lachgas ----------

function solenoid(asm, at, color) {
  asm.add(cyl(0.015, 0.015, 0.048), color, frame(at, UP));
  asm.add(cyl(0.0165, 0.0165, 0.014), 'dunkel', frame(at.clone().addScaledVector(UP, 0.048), UP));
  asm.add(cyl(0.012, 0.012, 0.006), 'alu', frame(at.clone().addScaledVector(UP, -0.006), UP));
}

function nitrous(model, option) {
  const find = (re) => model.parts.filter((p) => re.test(p.obj.userData.partId));
  const throttles = find(/^throttle_body(_\d+)?$/);
  const injectors = bySuffix(model.parts, 'fuel_injector').length ? find(/^fuel_injector(_\d+)?$/) : [];
  const runners = find(/^intake_runner(_\d+)?$/);
  const manifold = find(/^intake_manifold(_\d+)?$/).concat(runners);
  const single = throttles.length === 1;
  const direct = option === 'nos_175' || option === 'nos_250' || (!single && throttles.length > 1);
  const plate = single && (option === 'nos_100' || option === 'nos_250');
  const dry = single && option === 'nos_50';
  if (direct && (!injectors.length || !manifold.length)) return null;
  if (!direct && !single) return null;

  const all = boxOf(model.parts);
  const center = all.getCenter(new THREE.Vector3());
  const labels = {
    nos_50: 'Dry-Shot Lachgas (+50 PS)',
    nos_100: 'NX Wet-Shot Lachgasplatte (+100 PS)',
    nos_175: 'Direct-Port Wet-Shot (+175 PS)',
    nos_250: 'Dual-Stage Pro Fogger (+250 PS)'
  };
  const asm = new Assembly(model, 'nitrous', labels[option], 'ignition', 'Lachgas', new THREE.Vector3(0, 0, 0.14));
  const lines = new Assembly(model, 'nitrous_lines', labels[option], 'ignition', 'Lachgas', new THREE.Vector3(0, 0, 0.14));

  let tb = null;
  let a = null;
  let s = null;
  if (single) {
    tb = boxOf(throttles);
    const tc = tb.getCenter(new THREE.Vector3());
    a = axisOf(tb, true);
    const towards = (manifold.length ? boxOf(manifold).getCenter(new THREE.Vector3()) : center).sub(tc);
    if (a.dot(towards) < 0) a.negate();
    s = new THREE.Vector3().crossVectors(UP, a).normalize();
    if (s.dot(tc.clone().sub(center)) < 0) s.negate();
  }

  // Magnetventile auf einem Halter neben der Drosselklappe (N2O blau, Kraftstoff rot)
  const valves = [];
  const mountValves = (origin, dirA, count, armTo) => {
    const hint = new THREE.Vector3().crossVectors(UP, dirA).normalize();
    const bracketLen = 0.045 * (count - 1) + 0.04;
    const mid = origin.clone().addScaledVector(dirA, (0.045 * (count - 1)) / 2);
    const plate = mid.clone().addScaledVector(UP, -0.008);
    asm.add(box(0.036, bracketLen, 0.004), 'alu', frame(plate, dirA, hint));
    if (armTo) {
      // Haltearm vom Blech bis an die Drosselklappe
      const arm = armTo.clone().sub(plate);
      const len = arm.length();
      asm.add(box(0.016, len, 0.004), 'alu', frame(plate.clone().addScaledVector(arm, 0.5), arm, UP));
    }
    for (let i = 0; i < count; i++) {
      const at = origin.clone().addScaledVector(dirA, 0.045 * i);
      solenoid(asm, at, i % 2 === 0 ? 'blau' : 'rot');
      valves.push(at.clone().addScaledVector(UP, 0.024));
    }
  };

  if (single) {
    const tc = tb.getCenter(new THREE.Vector3());
    const origin = tc.clone().addScaledVector(s, halfAlong(tb, s) + 0.055).addScaledVector(a, -0.035).addScaledVector(UP, -tb.getSize(new THREE.Vector3()).z * 0.25);
    const count = dry ? 1 : option === 'nos_250' ? 4 : 2;
    const anchor = tc.clone().addScaledVector(s, halfAlong(tb, s) - 0.004).addScaledVector(UP, -tb.getSize(new THREE.Vector3()).z * 0.25 - 0.008).addScaledVector(a, (0.045 * (count - 1)) / 2 - 0.035);
    mountValves(origin, a, count, anchor);
  }

  if (dry) {
    // Düse im Ansaugrohr vor der Drosselklappe
    const tc = tb.getCenter(new THREE.Vector3());
    const nozzle = tc.clone().addScaledVector(a, -(halfAlong(tb, a) + 0.03)).addScaledVector(UP, tb.getSize(new THREE.Vector3()).z * 0.42);
    asm.add(cyl(0.005, 0.005, 0.02), 'messing', frame(nozzle, UP));
    anFitting(asm, nozzle.clone().addScaledVector(UP, 0.02), UP, 'blau', 0.0065);
    const from = valves[0].clone().addScaledVector(s, -0.016);
    lines.add(tube([from, from.clone().addScaledVector(s, -0.02).addScaledVector(UP, 0.03), nozzle.clone().addScaledVector(UP, 0.06), nozzle.clone().addScaledVector(UP, 0.03)], 0.0045), 'geflecht');
  }

  if (plate) {
    // Platte zwischen Drosselklappe und Sammler, Rand sichtbar
    const tc = tb.getCenter(new THREE.Vector3());
    const size = tb.getSize(new THREE.Vector3());
    const pc = tc.clone().addScaledVector(a, halfAlong(tb, a));
    const wide = halfAlong(tb, s) * 2 * 1.16;
    // lokale X = oben, lokale Z = Querrichtung
    asm.add(box(size.z * 1.16, 0.012, wide), 'alu', frame(pc, a, UP));
    const edge = pc.clone().addScaledVector(s, wide / 2);
    anFitting(asm, edge.clone().addScaledVector(UP, 0.012), s, 'blau', 0.006);
    anFitting(asm, edge.clone().addScaledVector(UP, -0.012), s, 'rot', 0.006);
    valves.slice(0, 2).forEach((v, i) => {
      const to = edge.clone().addScaledVector(UP, i === 0 ? 0.012 : -0.012).addScaledVector(s, 0.02);
      lines.add(tube([v.clone().addScaledVector(s, -0.016), v.clone().addScaledVector(s, -0.03).addScaledVector(a, 0.02), to.clone().addScaledVector(s, 0.02), to], 0.0045), 'geflecht');
    });
  }

  if (direct) {
    // Verteilerblock oben auf dem Sammler, je Zylinder eine Düse im Saugrohr
    const mb = boxOf(manifold);
    const mc = mb.getCenter(new THREE.Vector3());
    const hub = new THREE.Vector3(mc.x, mc.y, mb.max.z + 0.022);
    asm.add(box(0.05, 0.022, 0.036), 'alu', frame(hub, UP));
    if (!single) {
      // vor der Saugrohrreihe, frei von Drosselklappen und Trichtern
      const origin = new THREE.Vector3(mb.min.x - 0.06, mc.y - 0.0225, mb.max.z - 0.01);
      mountValves(origin, AXES[1], 2, new THREE.Vector3(mb.min.x + 0.004, mc.y, mb.max.z - 0.018));
    }
    const groups = bySuffix(model.parts, 'fuel_injector');
    const allSurf = manifold.flatMap((p) => surface(p));
    const skin = allSurf.filter((s) => s.n.z > 0.55);
    for (const [suffix, parts] of groups) {
      const ic = boxOf(parts).getCenter(new THREE.Vector3());
      // Echte Direct-Port-Kits bohren die Düse oben in jedes Saugrohr, kurz vor der Einspritzdüse
      const own = runners.filter((p) => p.obj.userData.partId === `intake_runner${suffix}`);
      const ownSurf = own.length ? own.flatMap((p) => surface(p)) : null;
      let candidates = (ownSurf ? ownSurf.filter((s) => s.n.z > 0.55) : skin).filter((s) => {
        const d = s.p.distanceTo(ic);
        return d > 0.035 && d < 0.11 && s.p.z > ic.z;
      });
      if (!candidates.length) {
        const pool = ownSurf || allSurf;
        candidates = pool.filter((s) => s.n.z > 0.35 && s.p.distanceTo(ic) < 0.18);
      }
      candidates.sort((a, b) => a.p.distanceTo(ic) - b.p.distanceTo(ic));
      const hit = candidates[0];
      if (!hit) continue;
      const nozzle = hit.p.clone();
      const n = hit.n.clone();
      asm.add(cyl(0.0045, 0.0045, 0.012), 'messing', frame(nozzle.clone().addScaledVector(n, -0.002), n));
      anFitting(asm, nozzle.clone().addScaledVector(n, 0.01), n, 'blau', 0.0055);
      const top = nozzle.clone().addScaledVector(n, 0.024);
      const mid = hub.clone().lerp(top, 0.5).addScaledVector(UP, 0.05);
      lines.add(tube([hub.clone().addScaledVector(UP, 0.011), mid, top], 0.0032, 8), 'geflecht');
    }
    valves.forEach((v) => {
      lines.add(tube([v.clone().addScaledVector(UP, 0.03), v.clone().lerp(hub, 0.5).addScaledVector(UP, 0.07), hub.clone().addScaledVector(UP, 0.011)], 0.0045), 'geflecht');
    });
  }
  return { meshes: [...asm.meshes(), ...lines.meshes()] };
}

// ---------- Ölkühler und Trockensumpf ----------

function oilCooler(model) {
  const find = (re) => model.parts.filter((p) => re.test(p.obj.userData.partId));
  const filter = find(/^oil_filter(_\d+)?$/);
  const pulley = find(/^crank_pulley$/);
  if (!filter.length || !pulley.length) return null;
  const pan = find(/^oil_pan$/);
  const cooler = find(/^intercooler_/);
  const block = find(/^engine_block$/);
  const center = boxOf(block.length ? block : model.parts).getCenter(new THREE.Vector3());

  const fb = boxOf(filter.slice(0, 1));
  const fc = fb.getCenter(new THREE.Vector3());
  const axis = axisOf(fb, false);
  if (axis.dot(center.clone().sub(fc)) < 0) axis.negate();
  const fs = fb.getSize(new THREE.Vector3());
  const len = Math.abs(fs.dot(axis));
  const radius = (fs.x + fs.y + fs.z - len) / 4;

  const asm = new Assembly(model, 'oil_cooler', 'Thermostat-Ölkühler mit AN-Leitungen', 'coolingOil', 'Schmierung', new THREE.Vector3(-0.14, 0, -0.06));
  const lines = new Assembly(model, 'oil_cooler_lines', 'Thermostat-Ölkühler mit AN-Leitungen', 'coolingOil', 'Schmierung', new THREE.Vector3(-0.07, 0, -0.03));

  // Sandwichplatte zwischen Filter und Block
  const plateC = fc.clone().addScaledVector(axis, len / 2 - 0.006);
  asm.add(cyl(radius * 1.14, radius * 1.14, 0.014, 32), 'alu', frame(plateC.clone().addScaledVector(axis, -0.007), axis));
  let out = AXES[0].clone().negate();
  out.addScaledVector(axis, -out.dot(axis));
  if (out.lengthSq() < 0.05) {
    out = UP.clone().negate();
    out.addScaledVector(axis, -out.dot(axis));
  }
  out.normalize();
  const perp = new THREE.Vector3().crossVectors(axis, out).normalize();
  const fittings = [-1, 1].map((k) => plateC.clone().addScaledVector(out, radius * 1.14).addScaledVector(perp, k * radius * 0.45));
  fittings.forEach((p, i) => anFitting(asm, p, out, i ? 'blau' : 'rot', 0.0085));

  // Kühler vorne unten vor der Riemenscheibe, unter einem vorhandenen Ladeluftkühler
  const pb = boxOf(pulley);
  const low = pan.length ? boxOf(pan).min.z : pb.min.z;
  const size = new THREE.Vector3(0.032, 0.2, 0.09);
  const core = new THREE.Vector3(pb.min.x - 0.07, THREE.MathUtils.clamp(fc.y * 0.55, -0.08, 0.08), low + 0.05);
  if (cooler.length) {
    const ib = boxOf(cooler);
    const mine = new THREE.Box3().setFromCenterAndSize(core, size.clone().add(new THREE.Vector3(0.01, 0.06, 0.01)));
    if (mine.intersectsBox(ib)) core.z = Math.min(core.z, ib.min.z - size.z / 2 - 0.012);
  }
  asm.add(box(size.x * 0.7, size.z, size.y), 'dunkel', frame(core, UP, AXES[0]));
  for (let i = 0; i < 10; i++) {
    const z = core.z - size.z / 2 + 0.006 + (i * (size.z - 0.012)) / 9;
    asm.add(box(size.x, 0.0035, size.y - 0.004), 'aluguss', frame(new THREE.Vector3(core.x, core.y, z), UP, AXES[0]));
  }
  const ports = [];
  for (const k of [-1, 1]) {
    const tank = new THREE.Vector3(core.x, core.y + k * (size.y / 2 + 0.008), core.z);
    asm.add(box(size.x + 0.006, size.z + 0.008, 0.016), 'alu', frame(tank, UP, AXES[0]));
    const port = tank.clone().add(new THREE.Vector3(size.x / 2 + 0.003, 0, k * 0.0));
    anFitting(asm, port, AXES[0], k < 0 ? 'rot' : 'blau', 0.0085);
    ports.push(port.clone().add(new THREE.Vector3(0.026, 0, 0)));
  }
  // Zwei Haltelaschen vom Kühler zur Stirnseite der Ölwanne (bei tiefem Kühler L-Winkel hoch bis Ölwanne)
  if (pan.length) {
    const panBox = boxOf(pan);
    const panFront = panBox.min.x;
    const back = core.x + size.x / 2;
    const len = Math.max(0.01, panFront - back);
    const strapZ = Math.max(core.z - size.z / 2 + 0.012, panBox.min.z + 0.010);
    for (const k of [-1, 1]) {
      const y = core.y + k * size.y * 0.3;
      const strap = new THREE.Vector3(back + len / 2, y, strapZ);
      asm.add(box(len, 0.012, 0.004), 'dunkel', frame(strap, UP, AXES[0]));
      if (strapZ > core.z + size.z / 2) {
        const dropH = strapZ - (core.z + size.z / 2);
        asm.add(box(0.006, 0.012, dropH + 0.01), 'dunkel', frame(new THREE.Vector3(back, y, core.z + size.z / 2 + dropH * 0.5), UP, AXES[0]));
      }
    }
  }

  fittings.forEach((f, i) => {
    const start = f.clone().addScaledVector(out, 0.026);
    const end = ports[fc.y > core.y ? 1 - i : i];
    const a = start.clone().addScaledVector(out, 0.05);
    const b = new THREE.Vector3((a.x + end.x) / 2, (a.y + end.y) / 2, Math.min(a.z, end.z) - 0.02);
    lines.add(tube([start, a, b, end.clone().add(new THREE.Vector3(0.04, 0, 0)), end], 0.0078), 'geflecht');
  });
  return { meshes: [...asm.meshes(), ...lines.meshes()] };
}

function drySump(model) {
  const find = (re) => model.parts.filter((p) => re.test(p.obj.userData.partId));
  const pan = find(/^oil_pan$/);
  const pulley = find(/^crank_pulley$/);
  if (!pan.length || !pulley.length) return null;
  const filter = find(/^oil_filter(_\d+)?$/);
  const pb = boxOf(pan);
  const pc = pb.getCenter(new THREE.Vector3());
  const fy = filter.length ? boxOf(filter).getCenter(new THREE.Vector3()).y - pc.y : 1;
  const side = fy >= 0 ? -1 : 1;
  const y = pc.y + side * (pb.getSize(new THREE.Vector3()).y / 2 + 0.034);
  const z = pc.z + 0.004;
  const front = boxOf(pulley).getCenter(new THREE.Vector3()).x;
  const asm = new Assembly(model, 'drysump_pump', '4-Stufen Trockensumpf-Pumpe', 'coolingOil', 'Schmierung', new THREE.Vector3(0, side * 0.12, -0.04));
  const lines = new Assembly(model, 'drysump_lines', '4-Stufen Trockensumpf-Pumpe', 'coolingOil', 'Schmierung', new THREE.Vector3(0, side * 0.06, -0.02));
  const panLen = pb.getSize(new THREE.Vector3()).x;
  const length = Math.min(0.2, panLen * 0.5);
  const startX = THREE.MathUtils.clamp(Math.max(front + 0.03, pb.min.x), pb.min.x, Math.max(pb.min.x, pb.max.x - length));
  const start = new THREE.Vector3(startX, y, z);
  asm.add(cyl(0.026, 0.026, length, 28), 'alu', frame(start, AXES[0]));
  for (let i = 0; i < 4; i++) {
    asm.add(cyl(0.029, 0.029, 0.01, 28), 'rot', frame(start.clone().add(new THREE.Vector3(0.03 + i * (length - 0.05) / 3, 0, 0)), AXES[0]));
  }
  const shaftLen = Math.max(0.03, start.x - front);
  const pulleyMeshes = animatedPart(model, {
    partId: 'drysump_pulley_rot',
    label: 'Trockensumpf-Riemenscheibe (animiert)',
    workshopGroup: 'coolingOil',
    dims: 'Schmierung',
    explode: new THREE.Vector3(0, side * 0.12, -0.04),
    pos: new THREE.Vector3(front, y, z),
    k: { t: 'rot', r: 1.5 }
  }, (pAsm) => {
    pAsm.add(cyl(0.034, 0.034, 0.014, 32), 'dunkel', frame(new THREE.Vector3(0, 0, 0), AXES[0]));
    pAsm.add(cyl(0.008, 0.008, shaftLen), 'stahl', frame(new THREE.Vector3(0, 0, 0), AXES[0]));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      pAsm.add(hex(0.004, 0.005), 'alu', frame(new THREE.Vector3(-0.003, Math.cos(a) * 0.02, Math.sin(a) * 0.02), AXES[0].clone().negate()));
    }
  });
  // Zahnriemen zwischen Kurbelwellen-Riemenscheibe und Trockensumpf-Scheibe
  const pC = boxOf(pulley).getCenter(new THREE.Vector3());
  const beltMid = new THREE.Vector3(front + 0.007, (pC.y + y) * 0.5, (pC.z + z) * 0.5);
  const beltDir = new THREE.Vector3(0, y - pC.y, z - pC.z);
  const beltLen = beltDir.length();
  if (beltLen > 0.03) {
    beltDir.normalize();
    const beltPerp = new THREE.Vector3().crossVectors(AXES[0], beltDir).normalize();
    for (const sgn of [-1, 1]) {
      asm.add(box(0.01, beltLen, 0.0035), 'gummi', frame(beltMid.clone().addScaledVector(beltPerp, sgn * 0.032), beltDir, AXES[0]));
    }
  }
  const wall = pc.y + side * (pb.getSize(new THREE.Vector3()).y / 2);
  const xMargin = Math.min(0.015, panLen * 0.15);
  const xLo = pb.min.x + xMargin;
  const xHi = pb.max.x - xMargin;
  // Halteböcke zwischen Wannenwand und Pumpe
  for (const t of [0.25, 0.75]) {
    const gap = Math.abs(y - wall);
    const bx = THREE.MathUtils.clamp(start.x + length * t, xLo, xHi);
    const at = new THREE.Vector3(bx, (y + wall) / 2, z);
    asm.add(box(0.022, gap, 0.03), 'aluguss', frame(at, AXES[1], AXES[0]));
  }
  for (let i = 1; i < 4; i++) {
    const x = THREE.MathUtils.clamp(start.x + 0.03 + (i * (length - 0.05)) / 3, xLo, xHi);
    const from = new THREE.Vector3(x, wall, pb.min.z + 0.02);
    const to = new THREE.Vector3(x, y, z - 0.026);
    lines.add(tube([from, from.clone().add(new THREE.Vector3(0, side * 0.012, -0.012)), to.clone().add(new THREE.Vector3(0, 0, -0.016)), to], 0.0072), 'geflecht');
  }
  return { meshes: [...asm.meshes(), ...lines.meshes(), ...pulleyMeshes] };
}

// ---------- Benzindruckregler ----------

function pressureRegulator(model, option) {
  const rails = bySuffix(model.parts, 'fuel_rail');
  if (!rails.length) return null;
  const throttles = model.parts.filter((p) => /^throttle_body(_\d+)?$/.test(p.obj.userData.partId));
  const rb = boxOf(rails[0][1]);
  const rc = rb.getCenter(new THREE.Vector3());
  const axis = axisOf(rb, false);
  const half = Math.abs(rb.getSize(new THREE.Vector3()).dot(axis)) / 2;
  let sign = 1;
  if (throttles.length) {
    const tc = boxOf(throttles).getCenter(new THREE.Vector3());
    const plus = rc.clone().addScaledVector(axis, half).distanceTo(tc);
    const minus = rc.clone().addScaledVector(axis, -half).distanceTo(tc);
    sign = plus >= minus ? 1 : -1;
  }
  const dir = axis.clone().multiplyScalar(sign);
  const end = rc.clone().addScaledVector(dir, half);
  const color = { reg_40: 'alu', reg_rising: 'blau', reg_race_50: 'rot' }[option];
  const labels = { reg_40: 'Benzindruckregler 4,0 bar', reg_rising: 'Einstellbarer Benzindruckregler (1:1)', reg_race_50: 'Motorsport Billet-Benzindruckregler 5,0 bar' };
  const asm = new Assembly(model, 'fuel_pressure_regulator', labels[option], 'fuel', 'Kraftstoff', dir.clone().multiplyScalar(0.06).addScaledVector(UP, 0.1));
  const body = end.clone().addScaledVector(dir, 0.03).addScaledVector(UP, -0.012);
  asm.add(cyl(0.0055, 0.0055, 0.032), 'alu', frame(end.clone().addScaledVector(dir, -0.004), dir));
  asm.add(lathe([[0, 0], [0.015, 0], [0.017, 0.004], [0.017, 0.036], [0.014, 0.04], [0, 0.04]]), color, frame(body, UP, dir));
  asm.add(hex(0.008, 0.008), 'stahl', frame(body.clone().addScaledVector(UP, 0.04), UP));
  // Manometer seitlich mit Blickrichtung nach oben
  const gauge = body.clone().addScaledVector(dir, 0.026).addScaledVector(UP, 0.02);
  asm.add(cyl(0.0035, 0.0035, 0.02), 'messing', frame(body.clone().addScaledVector(UP, 0.02), dir));
  asm.add(cyl(0.017, 0.017, 0.011, 32), 'alu', frame(gauge, UP));
  asm.add(cyl(0.0145, 0.0145, 0.0015, 32), 'weiss', frame(gauge.clone().addScaledVector(UP, 0.011), UP));
  const needleMeshes = animatedPart(model, {
    partId: 'fuel_reg_needle',
    label: 'Benzindruck-Manometernadel (animiert)',
    workshopGroup: 'fuel',
    dims: 'Kraftstoff',
    explode: dir.clone().multiplyScalar(0.06).addScaledVector(UP, 0.1),
    pos: gauge.clone().addScaledVector(UP, 0.0138),
    k: { t: 'gauge' }
  }, (nAsm) => {
    nAsm.add(box(0.0016, 0.0115, 0.0012), 'rot', new THREE.Matrix4().makeTranslation(0, 0.0042, 0));
    nAsm.add(cyl(0.0022, 0.0022, 0.0018, 12), 'dunkel', frame(new THREE.Vector3(0, 0, -0.0004), UP));
  });
  if (option !== 'reg_40') {
    const side = new THREE.Vector3().crossVectors(UP, dir).normalize();
    asm.add(cyl(0.003, 0.003, 0.016), 'messing', frame(body.clone().addScaledVector(UP, 0.03).addScaledVector(side, 0.016), side));
  }
  return { meshes: [...asm.meshes(), ...needleMeshes] };
}

// ---------- Kat-Ersatzrohr ----------

// Im Modell bildet das Downpipe-Teil das Katgehäuse, "catalyst" ist nur der Keramikblock darin.
// Beides weicht einem geraden Edelstahlrohr mit Flanschen auf derselben Achse.
function catless(model) {
  const downpipes = bySuffix(model.parts, 'downpipe');
  if (!downpipes.length) return null;
  const meshes = [];
  downpipes.forEach(([suffix, parts], i) => {
    const part = parts[0];
    const b = boxOf([part]);
    const axis = axisOf(b, false);
    const pts = surface(part).map((s) => s.p);
    const along = pts.map((p) => p.dot(axis));
    const lo = Math.min(...along);
    const hi = Math.max(...along);
    const len = hi - lo;
    // Rohrquerschnitt aus den Enden (dort sitzt nur Rohr, kein Katgehäuse)
    const end = (from, to) => {
      const ring = pts.filter((p, k) => along[k] >= from && along[k] <= to);
      const c = ring.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, ring.length));
      const r = ring.reduce((acc, p) => {
        const d = p.clone().sub(c);
        return acc + Math.sqrt(Math.max(0, d.lengthSq() - d.dot(axis) ** 2));
      }, 0) / Math.max(1, ring.length);
      return { c, r };
    };
    const a = end(lo, lo + len * 0.08);
    const z = end(hi - len * 0.08, hi);
    const r = Math.max(0.012, Math.min(a.r, z.r));
    const asm = new Assembly(model, `test_pipe${suffix || `_${i + 1}`}`, 'Catless Downpipe / Kat-Ersatzrohr', 'exhaust', 'Abgas', axis.clone().multiplyScalar(0.06), true);
    asm.add(tube([a.c, a.c.clone().lerp(z.c, 0.5), z.c], r, 20), 'abgas');
    for (const e of [a.c.clone().lerp(z.c, 0.03), z.c.clone().lerp(a.c, 0.03)]) {
      asm.add(cyl(r * 1.55, r * 1.55, 0.006, 24), 'abgas', frame(e.clone().addScaledVector(axis, -0.003), axis));
    }
    meshes.push(...asm.meshes());
  });
  return { meshes, hide: /^(catalyst|downpipe)(_\d+)?$/ };
}

// Ohne Downpipe (z. B. W16 mit vier Ladern): Rohr an jedem Turbinenauslass, auf Wunsch mit Katalysator
function pipesFromTurbines(model, option) {
  const outlets = turbineOutlets(model);
  if (!outlets.length) return null;
  const fr = engineFrame(model);
  const cat = option && option !== 'dp_catless';
  const finish = { dp_stock: 'abgas', dp_300cell: 'edelstahl', dp_200cell: 'edelstahl', dp_100cell: 'chrom' }[option] || 'abgas';
  const label = cat ? optName('downpipe', option, 'Downpipe mit Katalysator') : 'Catless Downpipe / Kat-Ersatzrohr';
  const housings = find(model, /^(compressor_housing|turbine_housing)(_\d+)?$/).map((p) => boxOf([p]));
  const meshes = [];
  outlets.forEach((o, i) => {
    const r = o.r;
    const start = o.p.clone();
    const probe = new THREE.Box3()
      .setFromPoints([
        start.clone().addScaledVector(o.dir, 0.015),
        start.clone().addScaledVector(o.dir, 0.15).add(new THREE.Vector3(0, 0, -0.06))
      ])
      .expandByScalar(r * 1.1);
    const blocked = housings.find((hb) => hb.distanceToPoint(start) >= 0.008 && hb.intersectsBox(probe));
    let a;
    let down;
    let end;
    let pts;
    if (blocked) {
      // Benachbarter Lader liegt direkt vor dem Turbinenauslass (z. B. R6-Triturbo): sauber nach außen und steiler abwärts führen
      const outY = Math.sign(o.p.y - fr.crankY) || 1;
      const clearY =
        outY > 0
          ? Math.max(blocked.max.y + r * 1.5, o.p.y + 0.08)
          : Math.min(blocked.min.y - r * 1.5, o.p.y - 0.08);
      const p1 = start.clone().addScaledVector(o.dir, 0.018);
      const p2 = start.clone().addScaledVector(o.dir, 0.03).add(new THREE.Vector3(0, (clearY - o.p.y) * 0.85, -0.035));
      a = new THREE.Vector3(p2.x + o.dir.x * 0.015, clearY, p2.z - 0.035);
      down = new THREE.Vector3(0.12, 0, -1).normalize();
      end = a.clone().addScaledVector(down, Math.max(0.12, (a.z - fr.bottom) * 0.85));
      pts = [start, p1, p2, a, a.clone().lerp(end, 0.5), end];
    } else {
      a = start.clone().addScaledVector(o.dir, 0.05);
      down = new THREE.Vector3(0.35, 0, -1).normalize();
      end = a.clone().addScaledVector(down, Math.max(0.14, (a.z - fr.bottom) * 0.85));
      pts = [start, a, a.clone().lerp(end, 0.5), end];
    }
    const id = cat ? `downpipe_cat_${i + 1}` : `test_pipe_${i + 1}`;
    const asm = new Assembly(model, id, label, 'exhaust', 'Abgas', down.clone().multiplyScalar(0.06), true);
    asm.tube(pts, r, cat ? finish : 'abgas', 18);
    asm.add(cyl(r * 1.55, r * 1.55, 0.006, 24), 'abgas', frame(start.clone().addScaledVector(o.dir, 0.002), o.dir));
    if (cat) {
      // Katgehäuse mitten im geraden Fallrohr
      const mid = a.clone().lerp(end, 0.55);
      const len = Math.min(0.14, a.distanceTo(end) * 0.5);
      const at = mid.clone().addScaledVector(down, -len / 2);
      asm.add(lathe([[r, 0], [r * 1.9, len * 0.2], [r * 1.9, len * 0.8], [r, len]], 32), finish, frame(at, down));
      asm.add(cyl(0.006, 0.006, 0.03), 'stahl', frame(mid.clone().add(new THREE.Vector3(0, r * 1.8, 0)), AXES[1]));
    }
    meshes.push(...asm.meshes());
  });
  return { meshes };
}
const catlessFromTurbines = (model) => pipesFromTurbines(model, 'dp_catless');

// ---------- Ersatzlösungen, wenn dem Modell die üblichen Befestigungspunkte fehlen ----------

// Lachgas mit Flasche, Magnetventilen und Leitung zur Ansaugung (Vergaser-, Zweitakt- und Sternmotoren)
function nitrousBottle(model, option) {
  const target = intakeTarget(model);
  if (!target) return null;
  const fr = engineFrame(model);
  const labels = {
    nos_50: 'Dry-Shot Lachgas (+50 PS)',
    nos_100: 'NX Wet-Shot Lachgas-Kit (+100 PS)',
    nos_175: 'Direct-Port Wet-Shot (+175 PS)',
    nos_250: 'Dual-Stage Pro Fogger (+250 PS)'
  };
  const asm = new Assembly(model, 'nitrous', labels[option] || 'Lachgasanlage', 'ignition', 'Lachgas', new THREE.Vector3(0, 0, 0.14));
  const lines = new Assembly(model, 'nitrous_lines', labels[option] || 'Lachgasanlage', 'ignition', 'Lachgas', new THREE.Vector3(0, 0, 0.1));
  const k = fr.k;
  // Flasche liegend neben dem Motor auf der Seite der Ansaugung, frei von anderen Teilen
  const side = Math.sign(target.c.y - fr.crankY) || -1;
  const len = 0.26 * k;
  const R = 0.042 * k;
  const bottle = new THREE.Vector3(fr.center.x - len / 2, fr.crankY + side * (fr.all.max.y - fr.crankY + R + 0.04), fr.bottom + R + 0.02);
  if (side < 0) bottle.y = fr.crankY - (fr.crankY - fr.all.min.y + R + 0.04);
  asm.add(lathe([[0, 0], [R * 0.6, 0], [R, R * 0.4], [R, len - R * 0.8], [R * 0.55, len - R * 0.1], [R * 0.3, len], [0, len]], 32), 'blau', frame(bottle, AXES[0]));
  asm.add(cyl(R * 0.3, R * 0.3, R * 0.6), 'messing', frame(bottle.clone().addScaledVector(AXES[0], len), AXES[0]));
  asm.add(hex(R * 0.38, R * 0.35), 'messing', frame(bottle.clone().addScaledVector(AXES[0], len + R * 0.55), AXES[0]));
  // Spannbänder
  for (const t of [0.25, 0.7]) asm.add(torus(R * 1.02, R * 0.06), 'dunkel', frame(bottle.clone().addScaledVector(AXES[0], len * t), AXES[0]));
  // Magnetventile an der Ansaugung
  const inlet = target.c.clone().addScaledVector(target.away, Math.max(0.03, halfAlong(target.box, target.away)) + 0.02);
  const valves = option === 'nos_250' ? 4 : option === 'nos_50' ? 1 : 2;
  const along = new THREE.Vector3().crossVectors(UP, target.away).normalize();
  const base = inlet.clone().addScaledVector(UP, -0.05 * k);
  for (let i = 0; i < valves; i++) {
    const at = base.clone().addScaledVector(along, (i - (valves - 1) / 2) * 0.04 * k);
    asm.add(cyl(0.014 * k, 0.014 * k, 0.044 * k), i % 2 === 0 ? 'blau' : 'rot', frame(at, UP));
    asm.add(cyl(0.0155 * k, 0.0155 * k, 0.012 * k), 'dunkel', frame(at.clone().addScaledVector(UP, 0.044 * k), UP));
  }
  asm.add(box(0.05 * k * valves, 0.004, 0.032 * k), 'alu', frame(base.clone().addScaledVector(UP, -0.006), UP, along));
  // Düse an der Ansaugöffnung
  const nozzle = inlet.clone().addScaledVector(UP, 0.012);
  asm.add(cyl(0.005, 0.005, 0.02), 'messing', frame(nozzle, target.away.clone().negate()));
  anFitting(asm, nozzle, target.away, 'blau', 0.0065);
  // Geflechtleitung Flasche -> Ventile -> Düse
  const valveTop = base.clone().addScaledVector(UP, 0.06 * k);
  const outlet = bottle.clone().addScaledVector(AXES[0], len + R * 0.9);
  lines.tube([outlet, outlet.clone().add(new THREE.Vector3(0.05, 0, 0.04)), outlet.clone().lerp(valveTop, 0.5).addScaledVector(UP, 0.06), valveTop], 0.0045, 'geflecht');
  lines.tube([valveTop, valveTop.clone().lerp(nozzle, 0.5).addScaledVector(UP, 0.04), nozzle.clone().addScaledVector(target.away, 0.018)], 0.004, 'geflecht');
  return { meshes: [...asm.meshes(), ...lines.meshes()] };
}

// Ölkühler ohne Ölfilter am Block (Wankel): Adapterplatte an der Ölwanne bzw. am Gehäuse
function oilCoolerFallback(model) {
  const fr = engineFrame(model);
  const pan = find(model, /^(oil_pan|oil_pan_adapter|crankcase|crankcase_left)$/);
  const anchorBox = pan.length ? boxOf(pan) : fr.core;
  const ac = centerOf(anchorBox);
  const asm = new Assembly(model, 'oil_cooler', 'Thermostat-Ölkühler mit AN-Leitungen', 'coolingOil', 'Schmierung', new THREE.Vector3(-0.14, 0, -0.06));
  const lines = new Assembly(model, 'oil_cooler_lines', 'Thermostat-Ölkühler mit AN-Leitungen', 'coolingOil', 'Schmierung', new THREE.Vector3(-0.07, 0, -0.03));
  const side = -1;
  const plate = new THREE.Vector3(ac.x, ac.y + side * (sizeOf(anchorBox).y / 2 + 0.008), ac.z);
  const out = new THREE.Vector3(0, side, 0);
  asm.add(cyl(0.032, 0.032, 0.016, 28), 'alu', frame(plate.clone().addScaledVector(out, -0.008), out));
  const fittings = [-1, 1].map((s) => plate.clone().addScaledVector(out, 0.008).add(new THREE.Vector3(s * 0.016, 0, 0)));
  fittings.forEach((p, i) => anFitting(asm, p, out, i ? 'blau' : 'rot', 0.0085));
  const size = new THREE.Vector3(0.032, 0.2 * fr.k, 0.09 * fr.k);
  const isRad = find(model, /^nose_case$/).length > 0;
  const core = isRad
    ? new THREE.Vector3(fr.core.max.x + 0.08, fr.crankY, fr.bottom + size.z / 2 + 0.02)
    : new THREE.Vector3(fr.front - 0.05, fr.crankY, fr.bottom + size.z / 2 + 0.01);
  asm.add(box(size.x * 0.7, size.z, size.y), 'dunkel', frame(core, UP, AXES[0]));
  for (let i = 0; i < 10; i++) {
    const z = core.z - size.z / 2 + 0.006 + (i * (size.z - 0.012)) / 9;
    asm.add(box(size.x, 0.0035, size.y - 0.004), 'aluguss', frame(new THREE.Vector3(core.x, core.y, z), UP, AXES[0]));
  }
  const ports = [];
  for (const s of [-1, 1]) {
    const tank = new THREE.Vector3(core.x, core.y + s * (size.y / 2 + 0.008), core.z);
    asm.add(box(size.x + 0.006, size.z + 0.008, 0.016), 'alu', frame(tank, UP, AXES[0]));
    const port = tank.clone().add(new THREE.Vector3(size.x / 2 + 0.003, 0, 0));
    anFitting(asm, port, AXES[0], s < 0 ? 'rot' : 'blau', 0.0085);
    ports.push(port.clone().add(new THREE.Vector3(0.026, 0, 0)));
  }
  fittings.forEach((f, i) => {
    const start = f.clone().addScaledVector(out, 0.026);
    const end = ports[i];
    const mid = new THREE.Vector3((start.x + end.x) / 2, (start.y + end.y) / 2, Math.min(start.z, end.z) - 0.03);
    lines.tube([start, start.clone().addScaledVector(out, 0.04), mid, end.clone().add(new THREE.Vector3(0.04, 0, 0)), end], 0.0078, 'geflecht');
  });
  return { meshes: [...asm.meshes(), ...lines.meshes()] };
}

// Trockensumpf ohne Ölwanne: Pumpe unter dem Gehäuse
function drySumpFallback(model) {
  const fr = engineFrame(model);
  const asm = new Assembly(model, 'drysump_pump', '4-Stufen Trockensumpf-Pumpe', 'coolingOil', 'Schmierung', new THREE.Vector3(0, -0.12, -0.04));
  const lines = new Assembly(model, 'drysump_lines', '4-Stufen Trockensumpf-Pumpe', 'coolingOil', 'Schmierung', new THREE.Vector3(0, -0.06, -0.02));
  const len = Math.min(0.2, sizeOf(fr.core).x * 0.5);
  const start = new THREE.Vector3(fr.core.min.x + 0.02, fr.core.min.y - 0.035, fr.core.min.z + 0.03);
  asm.add(cyl(0.026, 0.026, len, 28), 'alu', frame(start, AXES[0]));
  for (let i = 0; i < 4; i++) asm.add(cyl(0.029, 0.029, 0.01, 28), 'rot', frame(start.clone().add(new THREE.Vector3(0.03 + (i * (len - 0.05)) / 3, 0, 0)), AXES[0]));
  for (let i = 1; i < 4; i++) {
    const x = start.x + 0.03 + (i * (len - 0.05)) / 3;
    const from = new THREE.Vector3(x, fr.core.min.y + 0.01, fr.core.min.z + 0.01);
    const to = new THREE.Vector3(x, start.y, start.z - 0.026);
    lines.tube([from, from.clone().add(new THREE.Vector3(0, -0.012, -0.015)), to.clone().add(new THREE.Vector3(0, 0, -0.016)), to], 0.0072, 'geflecht');
  }
  // Ölbehälter (Tank) neben dem Motor
  const tank = new THREE.Vector3(fr.core.max.x - 0.04, fr.core.min.y - 0.07, fr.crankZ);
  asm.add(cyl(0.045, 0.045, 0.16, 28), 'alu', frame(tank.clone().addScaledVector(UP, -0.08), UP));
  asm.add(cyl(0.018, 0.018, 0.016), 'dunkel', frame(tank.clone().addScaledVector(UP, 0.08), UP));
  lines.tube([start.clone().add(new THREE.Vector3(len, 0, 0)), tank.clone().addScaledVector(UP, -0.06)], 0.0072, 'geflecht');
  return { meshes: [...asm.meshes(), ...lines.meshes()] };
}

// Druckregler ohne Benzinverteiler: an der Drosselklappe bzw. dem Ansaugtrakt
function regulatorFallback(model, option) {
  const target = intakeTarget(model) || { c: engineFrame(model).center, box: engineFrame(model).core, away: AXES[1].clone() };
  const color = { reg_40: 'alu', reg_rising: 'blau', reg_race_50: 'rot' }[option] || 'alu';
  const labels = { reg_40: 'Benzindruckregler 4,0 bar', reg_rising: 'Einstellbarer Benzindruckregler (1:1)', reg_race_50: 'Motorsport Billet-Benzindruckregler 5,0 bar' };
  const asm = new Assembly(model, 'fuel_pressure_regulator', labels[option] || 'Benzindruckregler', 'fuel', 'Kraftstoff', new THREE.Vector3(0, 0, 0.1));
  const body = target.c.clone().addScaledVector(target.away, halfAlong(target.box, target.away) + 0.03).addScaledVector(UP, -0.04);
  asm.add(lathe([[0, 0], [0.015, 0], [0.017, 0.004], [0.017, 0.036], [0.014, 0.04], [0, 0.04]]), color, frame(body, UP));
  asm.add(hex(0.008, 0.008), 'stahl', frame(body.clone().addScaledVector(UP, 0.04), UP));
  const gauge = body.clone().addScaledVector(target.away, 0.026).addScaledVector(UP, 0.02);
  asm.add(cyl(0.0035, 0.0035, 0.02), 'messing', frame(body.clone().addScaledVector(UP, 0.02), target.away));
  asm.add(cyl(0.017, 0.017, 0.011, 32), 'alu', frame(gauge, UP));
  asm.add(cyl(0.0145, 0.0145, 0.0015, 32), 'weiss', frame(gauge.clone().addScaledVector(UP, 0.011), UP));
  const needleMeshes = animatedPart(model, {
    partId: 'fuel_reg_needle',
    label: 'Benzindruck-Manometernadel (animiert)',
    workshopGroup: 'fuel',
    dims: 'Kraftstoff',
    explode: new THREE.Vector3(0, 0, 0.1),
    pos: gauge.clone().addScaledVector(UP, 0.0138),
    k: { t: 'gauge' }
  }, (nAsm) => {
    nAsm.add(box(0.0016, 0.0115, 0.0012), 'rot', new THREE.Matrix4().makeTranslation(0, 0.0042, 0));
    nAsm.add(cyl(0.0022, 0.0022, 0.0018, 12), 'dunkel', frame(new THREE.Vector3(0, 0, -0.0004), UP));
  });
  asm.tube([body.clone().addScaledVector(UP, 0.005), body.clone().addScaledVector(target.away, -0.03).addScaledVector(UP, -0.02), target.c.clone().addScaledVector(UP, -halfAlong(target.box, UP))], 0.004, 'geflecht');
  return { meshes: [...asm.meshes(), ...needleMeshes] };
}

// Fehler eines Bauvorschlags abfangen, damit die Ersatzlösung greifen kann
const safe = (fn) => {
  try {
    return fn();
  } catch (err) {
    console.warn('[3D] Anbauteil: Ersatzlösung wird verwendet:', err);
    return null;
  }
};

const BASE_BUILDERS = {
  wastegate: (model, option) =>
    ['open_bov', 'turbo_flutter', 'forged_diverter', 'internal_recirc'].includes(option) ? blowOff(model, option) : wastegates(model, option),
  nitrous: (model, option) => safe(() => nitrous(model, option)) || nitrousBottle(model, option),
  oilSystem: (model, option) =>
    option === 'oil_drysump' ? safe(() => drySump(model)) || drySumpFallback(model) : safe(() => oilCooler(model)) || oilCoolerFallback(model),
  fuelRegulator: (model, option) => safe(() => pressureRegulator(model, option)) || regulatorFallback(model, option),
  downpipe: (model) => safe(() => catless(model)) || catlessFromTurbines(model),
  downpipeCat: (model, option) => pipesFromTurbines(model, option)
};

const BUILDERS = { ...BASE_BUILDERS, ...HEAD_BUILDERS, ...EXHAUST_BUILDERS, ...DRIVE_BUILDERS, ...INDUCTION_BUILDERS, ...MISC_BUILDERS };

// Baut ein Anbauteil; null, wenn dem Modell die nötigen Befestigungspunkte fehlen.
// ctx: { parts, stock, units } – verbaute Teile, Serienstand und geladene Einheiten (Lader, Filter)
export function buildBoltOn(slot, option, model, ctx = {}) {
  const build = BUILDERS[slot];
  if (!build) return null;
  let built = null;
  try {
    built = build(model, option, ctx);
    if (!built || !built.meshes) return null;
    // Unbrauchbare Geometrie (NaN, leer) nie einbauen
    for (const m of built.meshes) {
      const g = m.geometry;
      if (!g) continue;
      if (!g.boundingBox) g.computeBoundingBox();
      const b = g.boundingBox;
      if (!b || [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].some((v) => !Number.isFinite(v))) {
        throw new Error(`ungültige Geometrie in ${m.userData.partId}`);
      }
    }
    return built;
  } catch (err) {
    if (built && Array.isArray(built.meshes)) {
      for (const m of built.meshes) disposeObjectTree(m);
    }
    console.warn(`[3D] Anbauteil ${slot}=${typeof option === 'string' ? option : JSON.stringify(option)} nicht darstellbar:`, err);
    return null;
  }
}
