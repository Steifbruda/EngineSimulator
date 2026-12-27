// Abgasanlage hinter Downpipe/Kat: Mittelschalldämpfer und Endschalldämpfer, Zweitakt-Resonanzauspuff,
// offene Auspuffstutzen am Sternmotor. Die Rohre beginnen am vermessenen Ende der vorhandenen Downpipe.
import {
  THREE, UP, X, boxOf, centerOf, sizeOf, bySuffix, find, has, engineFrame, frame, lathe, cyl, torus, box,
  ovalCyl, sphere, Assembly, animatedPart, exhaustOutlets, nearestOn, axisOf, surface, scaledClones, refinish, optName
} from './bolt-on-core.js?v=20261227k';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Querrichtung für ovale Töpfe: lokale X des Topfes zeigt zur Seite
const LAT = new THREE.Vector3(0, 1, 0);

// Topf (Schalldämpfer) entlang +X von x0 bis x1, Querschnitt ry (quer) × rz (hoch)
function can(asm, x0, x1, y, z, ry, rz, mat, capMat = mat) {
  const len = x1 - x0;
  if (len <= 0.01) return;
  const g = ovalCyl(ry, rz, len, 32);
  asm.add(g, mat, frame(V(x0, y, z), X, LAT));
  // Bördelränder an beiden Enden
  for (const x of [x0 + 0.004, x1 - 0.004]) {
    const ring = new THREE.TorusGeometry(1, 0.06, 8, 32).rotateX(Math.PI / 2).scale(ry * 1.01, 1, rz * 1.01);
    asm.add(ring, capMat, frame(V(x, y, z), X, LAT));
  }
}

// Endrohr: kurzes Rohr mit gebördelter Mündung
function tip(asm, at, dir, r, mat, len = 0.06, outlets = null) {
  const d = dir.clone().normalize();
  asm.add(lathe([[r, 0], [r, len * 0.8], [r * 1.12, len], [r * 0.98, len], [r * 0.88, len * 0.8], [r * 0.88, 0]], 28), mat, frame(at, d));
  if (outlets) outlets.push({ p: at.clone().addScaledVector(d, len).toArray(), dir: d.toArray(), r, priority: 3 });
}

// Gerader Abschnitt einer Abgasstrecke entlang +X
function run(asm, x0, x1, y, z, r, mat) {
  if (x1 - x0 > 0.002) asm.rod(V(x0, y, z), V(x1, y, z), r, mat, 20);
}

function exhaustSystem(model, opt) {
  const fr = engineFrame(model);
  const k = fr.k;
  const midOpt = opt.moto ? null : opt.midpipe || null;
  const mufOpt = opt.muffler || 'muf_stock';
  const mid = new Assembly(model, 'exhaust_mid', optName('midpipe', midOpt || 'mid_stock', 'Mittelschalldämpfer'), 'exhaust', 'Abgas', V(0.05, 0, -0.08), false);
  const muf = new Assembly(model, 'muffler', optName('muffler', mufOpt, 'Endschalldämpfer'), 'exhaust', 'Abgas', V(0.12, 0, -0.06), false);
  const pipeAsm = midOpt ? mid : muf;
  const tipOutlets = [];

  // Motorrad (Einzelkrümmer ohne Downpipe): Endtopf direkt am Krümmer
  const moto = opt.moto || (!has(model, /^(downpipe|turbine_outlet_pipe)(_\d+)?$/) && !has(model, /^test_pipe/) && has(model, /^exhaust_manifold$/) && fr.size.x < 0.4);

  let outs = exhaustOutlets(model);
  if (!outs.length) {
    outs = [{ p: V(fr.core.max.x * 0.4, fr.crankY + sizeOf(fr.core).y * 0.45, fr.bottom), r: 0.024 * k, dir: V(0, 0, -1) }];
  }
  const r = THREE.MathUtils.clamp(outs.reduce((s, o) => s + o.r, 0) / outs.length, 0.018, 0.04) * 0.95;

  // Motorrad: Endtopf schräg nach oben hinter dem Motor, ohne Mittelteil
  if (moto) {
    const o = outs[outs.length - 1];
    const start = V(fr.rear + 0.03, o.p.y, o.p.z + 0.04);
    const axis = V(1, 0, 0.2).normalize();
    muf.tube([o.p, o.p.clone().addScaledVector(o.dir, 0.04), o.p.clone().lerp(start, 0.6).add(V(0, 0, -0.01)), start], r, 'abgas');
    const L = 0.26 * k;
    const R = { muf_akra: 2.3, muf_titanium: 1.0, muf_sport: 2.4 }[mufOpt] || 2.5;
    if (mufOpt === 'muf_titanium') {
      muf.rod(start, start.clone().addScaledVector(axis, L), r, 'titan');
      tip(muf, start.clone().addScaledVector(axis, L), axis, r, 'titan', 0.06, tipOutlets);
    } else {
      const mat = mufOpt === 'muf_akra' ? 'titan' : mufOpt === 'muf_sport' ? 'edelstahl' : 'abgas';
      muf.add(lathe([[r, 0], [r * R * 0.8, L * 0.1], [r * R, L * 0.18], [r * R, L * 0.9], [r * R * 0.85, L], [r, L]], 32), mat, frame(start, axis));
      muf.add(cyl(r * R * 0.86, r * R * 0.8, L * 0.12, 32), mufOpt === 'muf_akra' ? 'carbon' : 'dunkel', frame(start.clone().addScaledVector(axis, L * 0.88), axis));
      tip(muf, start.clone().addScaledVector(axis, L), axis, r * 0.75, 'titan', 0.04, tipOutlets);
      muf.add(torus(r * R * 1.02, 0.004), 'dunkel', frame(start.clone().addScaledVector(axis, L * 0.35), axis));
    }
    const mufMeshes = muf.meshes();
    if (mufMeshes.length && tipOutlets.length) mufMeshes[0].userData.exhaustOutlets = tipOutlets;
    return { meshes: [...mid.meshes(), ...mufMeshes] };
  }

  // Bodenhöhe der Anlage: knapp unter den Downpipe-Enden bzw. der Ölwanne
  const zf = Math.min(...outs.map((o) => o.p.z - o.r * 0.6), fr.bottom - 0.01) - r;
  const lateral = Math.max(0.12 * k, sizeOf(fr.core).y * 0.42);
  const laneY = (y, fallbackSign) => {
    const d = y - fr.crankY;
    if (Math.abs(d) >= lateral) return y;
    const sgn = Math.sign(d) || fallbackSign;
    return fr.crankY + sgn * lateral;
  };

  // Spuren: bis zu zwei Rohrstränge (V-, Boxer- und W-Motoren mit zwei Bänken)
  const left = outs.filter((o) => o.p.y < fr.crankY);
  const right = outs.filter((o) => o.p.y >= fr.crankY);
  let lanes = [];
  if (left.length && right.length) lanes = [{ outs: left, y: 0 }, { outs: right, y: 0 }];
  else lanes = [{ outs, y: 0 }];
  lanes.forEach((lane, i) => {
    const mean = lane.outs.reduce((s, o) => s + o.p.y, 0) / lane.outs.length;
    lane.y = laneY(mean, lanes.length === 2 ? (i === 0 ? -1 : 1) : 1);
  });

  const kl = Math.min(k, 1.15); // Längen der Anlage nicht beliebig mit dem Motor wachsen lassen
  const xs = Math.max(...outs.map((o) => o.p.x)) + 0.07 * kl;
  const hood = mufOpt === 'muf_hoodstack';

  // Anschluss jeder Downpipe an ihren Strang
  for (const lane of lanes) {
    for (const o of lane.outs) {
      const bendX = Math.max(o.p.x + 0.02 * kl, xs - 0.03 * kl);
      const bend = V(bendX, lane.y, zf);
      pipeAsm.tube([o.p, o.p.clone().addScaledVector(o.dir, 0.035), V((o.p.x + bend.x) / 2, (o.p.y + lane.y) / 2, Math.min(o.p.z - 0.03, zf + 0.04)), bend, V(xs + 0.006, lane.y, zf)], r, 'abgas', 16);
    }
  }

  // Ein Strang, aber Doppelanlage gewünscht: Y-Stück teilt auf zwei Rohre
  const needTwo = ['mid_hpipe', 'mid_xpipe'].includes(midOpt) || mufOpt === 'muf_dual_stacks';
  const yMat = ['mid_hpipe', 'mid_xpipe', 'mid_straight'].includes(midOpt) ? 'edelstahl' : 'abgas';
  let x0 = xs;
  if (lanes.length === 1 && needTwo) {
    const y0 = lanes[0].y;
    const d = 0.07 * kl;
    const yLen = 0.1 * kl;
    pipeAsm.add(sphere(r * 1.25, 20), yMat, new THREE.Matrix4().makeTranslation(xs, y0, zf));
    lanes = [{ y: y0 - d }, { y: y0 + d }];
    x0 = xs + yLen;
    for (const l of lanes) {
      pipeAsm.tube([
        V(xs, y0, zf),
        V(xs + yLen * 0.28, y0 + (l.y - y0) * 0.12, zf),
        V(xs + yLen * 0.72, y0 + (l.y - y0) * 0.88, zf),
        V(x0, l.y, zf),
        V(x0 + 0.008, l.y, zf)
      ], r, yMat, 16);
    }
  }

  const minSpan = needTwo ? (hood ? 0.12 : 0.2) * kl : 0.12 * kl;
  const midEnd = Math.max(hood ? xs + 0.2 * kl : Math.max(fr.rear + 0.05 * kl, xs + 0.26 * kl), x0 + minSpan);

  // ---------- Mittelteil ----------
  const span = midEnd - x0;
  const midMat = 'abgas';
  if (!midOpt || midOpt === 'mid_straight') {
    for (const l of lanes) run(pipeAsm, x0, midEnd, l.y, zf, r, midOpt === 'mid_straight' ? 'edelstahl' : midMat);
  } else if (midOpt === 'mid_stock' || midOpt === 'mid_sport') {
    for (const l of lanes) {
      run(mid, x0, midEnd, l.y, zf, r, midMat);
      const a = x0 + span * 0.28;
      const b = x0 + span * 0.72;
      if (midOpt === 'mid_stock') can(mid, a, b, l.y, zf, r * 2.6, r * 1.6, 'abgas');
      else {
        const len = b - a;
        mid.add(lathe([[r, 0], [r * 2.0, len * 0.14], [r * 2.0, len * 0.86], [r, len]], 32), 'edelstahl', frame(V(a, l.y, zf), X));
      }
    }
  } else if (midOpt === 'mid_hpipe') {
    for (const l of lanes) run(mid, x0, midEnd, l.y, zf, r, 'edelstahl');
    if (lanes.length === 2) {
      const xb = x0 + span * 0.35;
      mid.rod(V(xb, lanes[0].y, zf), V(xb, lanes[1].y, zf), r * 0.9, 'edelstahl');
      for (const l of lanes) mid.add(sphere(r * 1.12, 18), 'edelstahl', new THREE.Matrix4().makeTranslation(xb, l.y, zf));
    }
  } else if (midOpt === 'mid_xpipe') {
    if (lanes.length === 2) {
      const ym = (lanes[0].y + lanes[1].y) / 2;
      const xc = x0 + span * 0.5;
      for (const l of lanes) {
        mid.tube([V(x0 - 0.004, l.y, zf), V(x0 + span * 0.18, l.y, zf), V(xc - span * 0.06, (l.y + ym) / 2 + (l.y - ym) * 0.12, zf), V(xc, ym + (l.y - ym) * 0.18, zf), V(xc + span * 0.06, (l.y + ym) / 2 + (l.y - ym) * 0.12, zf), V(midEnd - span * 0.18, l.y, zf), V(midEnd + 0.004, l.y, zf)], r, 'edelstahl', 16);
      }
      mid.add(new THREE.SphereGeometry(1, 24, 12).scale(span * 0.12, Math.abs(lanes[1].y - lanes[0].y) * 0.22 + r, r * 1.15), 'edelstahl', new THREE.Matrix4().makeTranslation(xc, ym, zf));
    } else {
      for (const l of lanes) run(mid, x0, midEnd, l.y, zf, r, 'edelstahl');
    }
  }

  // ---------- Endschalldämpfer ----------
  const L = 0.26 * kl;
  const m0 = midEnd + 0.015;
  const m1 = m0 + L;
  const extraMeshes = [];
  for (const [i, l] of lanes.entries()) {
    const out = Math.sign(l.y - fr.crankY) || (i ? 1 : -1);
    switch (mufOpt) {
      case 'muf_touring':
        run(muf, midEnd, m0 + 0.01, l.y, zf, r, 'abgas');
        can(muf, m0, m1, l.y, zf, r * 2.8, r * 1.8, 'edelstahl');
        for (const s of [-1, 1]) tip(muf, V(m1, l.y + s * r * 1.3, zf), X, r * 0.8, 'chrom', 0.06, tipOutlets);
        break;
      case 'muf_twinloop':
        run(muf, midEnd, m0 + 0.01, l.y, zf, r, 'abgas');
        muf.add(lathe([[r, 0], [r * 2.4, L * 0.12], [r * 2.4, L * 0.92], [0, L]], 32), 'edelstahl', frame(V(m0, l.y, zf), X));
        for (const s of [-1, 1]) {
          const a = V(m1, l.y, zf + s * r * 0.9);
          const b = V(m1 + 0.05 * k, l.y + out * r * 0.8, zf + s * r * 1.4);
          muf.tube([a.clone().add(V(-0.01, 0, 0)), a, b], r * 0.62, 'titan');
          tip(muf, b, b.clone().sub(a).normalize(), r * 0.62, 'titan', 0.03, tipOutlets);
        }
        break;
      case 'muf_sport':
        run(muf, midEnd, m0 + 0.01, l.y, zf, r, 'abgas');
        muf.add(lathe([[r, 0], [r * 2.3, L * 0.1], [r * 2.3, L], [r * 1.05, L]], 32), 'edelstahl', frame(V(m0, l.y, zf), X));
        muf.add(cyl(r * 2.36, r * 2.36, L * 0.16, 32), 'carbon', frame(V(m1 - L * 0.16, l.y, zf), X));
        tip(muf, V(m1, l.y, zf), X, r * 1.05, 'titan', 0.06, tipOutlets);
        break;
      case 'muf_valve_open': {
        run(muf, midEnd, m0 + 0.01, l.y, zf, r, 'abgas');
        muf.add(lathe([[r, 0], [r * 2.4, L * 0.1], [r * 2.4, L * 0.9], [r, L]], 32), 'dunkel', frame(V(m0, l.y, zf), X));
        const end = V(m1, l.y, zf);
        tip(muf, end, X, r * 1.05, 'chrom', 0.08, tipOutlets);
        // Klappe aktiv animiert: Scheibe quer im Endrohr, Stellmotor obendrauf
        extraMeshes.push(...animatedPart(model, {
          partId: `exhaust_valve_flap_${i + 1}`,
          label: 'Aktive Abgasklappe (animiert)',
          workshopGroup: 'exhaust',
          dims: 'Abgas',
          explode: V(0.12, 0, -0.06),
          pos: end.clone().add(V(0.03, 0, 0)),
          k: { t: 'exv', ax: [0, 0, 1] },
          hot: false
        }, (fAsm) => {
          fAsm.add(cyl(r * 0.94, r * 0.94, 0.0025, 24), 'stahl', new THREE.Matrix4().makeRotationZ(Math.PI / 2));
        }));
        muf.add(box(0.03, 0.022, 0.026), 'kunststoff', frame(end.clone().add(V(0.03, 0, r + 0.014)), UP));
        muf.add(cyl(0.012, 0.012, 0.018), 'dunkel', frame(end.clone().add(V(0.03, 0, r + 0.027)), UP));
        break;
      }
      case 'muf_titanium': {
        const end = V(m1 - L * 0.3, l.y, zf);
        run(muf, midEnd, end.x, l.y, zf, r, 'titan');
        tip(muf, end, X, r * 1.15, 'titan', 0.07, tipOutlets);
        break;
      }
      case 'muf_tdi_owl': {
        const a = V(m1 - L * 0.35, l.y, zf);
        const b = a.clone().add(V(0.07 * k, 0, -0.035 * k));
        run(muf, midEnd, a.x, l.y, zf, r * 1.12, 'abgas');
        muf.tube([a.clone().add(V(-0.02, 0, 0)), a, b], r * 1.12, 'abgas');
        tip(muf, b, b.clone().sub(a).normalize(), r * 1.12, 'edelstahl', 0.05, tipOutlets);
        break;
      }
      case 'muf_sidepipes': {
        const ys = fr.crankY + out * (Math.max(Math.abs(fr.all.max.y - fr.crankY), Math.abs(fr.all.min.y - fr.crankY)) + 0.05 * k);
        const s0 = midEnd + 0.06 * k;
        muf.tube([
          V(midEnd - 0.004, l.y, zf),
          V(midEnd + 0.018 * kl, l.y + (ys - l.y) * 0.12, zf),
          V(s0 - 0.018 * kl, l.y + (ys - l.y) * 0.88, zf),
          V(s0 + 0.006, ys, zf)
        ], r, 'abgas', 16);
        const sl = L * 1.2;
        muf.add(lathe([[r, 0], [r * 1.9, sl * 0.1], [r * 1.9, sl * 0.94], [r * 1.2, sl]], 32), 'chrom', frame(V(s0, ys, zf), X));
        // Hitzeschild mit Langlöchern
        muf.add(ovalCyl(r * 2.15, r * 2.15, sl * 0.7, 32), 'edelstahl', frame(V(s0 + sl * 0.15, ys, zf), X));
        for (let j = 0; j < 6; j++) muf.add(box(sl * 0.08, r * 0.6, 0.002), 'dunkel', frame(V(s0 + sl * (0.2 + j * 0.1), ys + out * r * 2.16, zf), UP));
        tip(muf, V(s0 + sl, ys, zf), X, r, 'chrom', 0.04, tipOutlets);
        break;
      }
      case 'muf_dual_stacks': {
        const xv = midEnd + 0.08 * k;
        const zt = fr.top + 0.14 * k;
        muf.tube([V(midEnd, l.y, zf), V(xv - 0.03 * k, l.y, zf), V(xv, l.y, zf + 0.05 * k)], r, 'abgas', 16);
        muf.add(lathe([[r, 0], [r * 1.45, 0.024], [r * 1.45, zt - zf - 0.05 * k]], 32), 'chrom', frame(V(xv, l.y, zf + 0.05 * k), UP));
        // Schräg abgeschnittene Mündung und animierte Regenklappe am Scharnier
        muf.add(torus(r * 1.5, 0.003), 'chrom', frame(V(xv, l.y, zt), V(0.35, 0, 1).normalize()));
        tipOutlets.push({ p: [xv, l.y, zt], dir: V(0.25, 0, 1).normalize().toArray(), r: r * 1.25, priority: 3 });
        extraMeshes.push(...animatedPart(model, {
          partId: `stack_rain_flap_${i + 1}`,
          label: 'Diesel-Stack Regenklappe (animiert)',
          workshopGroup: 'exhaust',
          dims: 'Abgas',
          explode: V(0.12, 0, -0.06),
          pos: V(xv - r * 1.45, l.y, zt),
          k: { t: 'flap', ax: [0, -1, 0] }
        }, (rAsm) => {
          rAsm.add(cyl(r * 1.45, r * 1.45, 0.003, 24), 'chrom', frame(V(r * 1.45, 0, 0.003), UP));
        }));
        for (const t of [0.35, 0.7]) muf.add(torus(r * 1.52, 0.004), 'dunkel', frame(V(xv, l.y, zf + (zt - zf) * t), UP));
        break;
      }
      case 'muf_hoodstack': {
        const zt = fr.top + 0.05 * k;
        const xv = midEnd + 0.04 * k;
        muf.tube([V(midEnd, l.y, zf), V(xv, l.y, zf + 0.03 * k), V(xv + 0.01, l.y + (l.y - fr.crankY) * 0.1, (zf + zt) / 2), V(xv + 0.03 * k, l.y, zt)], r * 1.05, 'abgas', 16);
        tip(muf, V(xv + 0.03 * k, l.y, zt), V(0.25, 0, 1).normalize(), r * 1.05, 'abgas', 0.03, tipOutlets);
        break;
      }
      case 'muf_akra':
        run(muf, midEnd, m0 + 0.01, l.y, zf, r, 'titan');
        muf.add(lathe([[r, 0], [r * 2.2, L * 0.1], [r * 2.2, L * 0.88], [r * 1.9, L]], 32), 'titan', frame(V(m0, l.y, zf), X));
        muf.add(cyl(r * 2.0, r * 1.5, L * 0.12, 32), 'carbon', frame(V(m1 - L * 0.02, l.y, zf), X));
        tip(muf, V(m1 + L * 0.1, l.y, zf), X, r * 0.8, 'titan', 0.03, tipOutlets);
        break;
      case 'muf_stock':
      default:
        run(muf, midEnd, m0 + 0.01, l.y, zf, r, 'abgas');
        can(muf, m0, m1, l.y, zf, r * 3.0, r * 1.9, 'abgas');
        tip(muf, V(m1, l.y + out * r * 0.9, zf - r * 0.4), X, r * 1.05, 'chrom', 0.06, tipOutlets);
        run(muf, m1 - 0.01, m1 + 0.002, l.y + out * r * 0.9, zf - r * 0.4, r * 0.98, 'abgas');
        break;
    }
    // Aufhängegummis am Topf
    if (!['muf_titanium', 'muf_tdi_owl', 'muf_hoodstack', 'muf_dual_stacks', 'muf_sidepipes'].includes(mufOpt)) {
      muf.add(cyl(0.006, 0.006, 0.03), 'gummi', frame(V(m0 + L * 0.5, l.y, zf + r * 1.8), UP));
    }
  }
  const mufMeshes = muf.meshes();
  if (mufMeshes.length && tipOutlets.length) mufMeshes[0].userData.exhaustOutlets = tipOutlets;
  return { meshes: [...mid.meshes(), ...mufMeshes, ...extraMeshes] };
}

// ---------- Zweitakt-Resonanzauspuff und Endschalldämpfer ----------

const PIPE = {
  pipe_stock: { s: 1.0, color: 0x2b2f35, metal: 0.45, rough: 0.6 },
  pipe_touring: { s: 0.96, color: 0x9aa3ad, metal: 0.85, rough: 0.35 },
  pipe_hydro: { s: 1.05, color: 0xdfe3e8, metal: 1, rough: 0.12 },
  pipe_gp_cone: { s: 1.09, color: 0x8b7fb4, metal: 0.95, rough: 0.28 }
};
const SILENCER = {
  '2t_esd_stock': { r: 1.0, l: 1.0, mat: 'dunkel', cap: 'dunkel' },
  '2t_esd_alu': { r: 1.05, l: 0.95, mat: 'alu', cap: 'aluguss' },
  '2t_esd_carbon': { r: 1.0, l: 0.82, mat: 'carbon', cap: 'alu' },
  '2t_esd_shorty': { r: 0.92, l: 0.55, mat: 'titan', cap: 'titan' }
};

function twoStrokeExhaust(model, opt) {
  const chambers = bySuffix(model.parts, 'expansion_chamber');
  const silencers = bySuffix(model.parts, 'silencer');
  if (!chambers.length && !silencers.length) return null;
  const pipe = PIPE[opt.pipe] || PIPE.pipe_stock;
  const pipeScale = pipe.s / (PIPE[opt.stockPipe] || PIPE.pipe_stock).s;
  const sil = SILENCER[opt.silencer] || SILENCER['2t_esd_stock'];
  const meshes = [];
  const hide = [];
  const pipeName = optName('twoStrokePipe', opt.pipe, 'Resonanzauspuff');
  const silName = optName('twoStrokeSilencer', opt.silencer, 'Endschalldämpfer');
  const moved = new Map(); // Schalldämpfer-Suffix -> Verschiebung durch die neue Birne
  if (opt.pipeChanged) {
    for (const [suffix, parts] of chambers) {
      const cylParts = find(model, new RegExp(`^cylinder${suffix || '(_\\d+)?'}$`));
      const cc = cylParts.length ? centerOf(boxOf(cylParts)) : engineFrame(model).center;
      const inlet = nearestOn(parts, cc);
      const silParts = (silencers.find(([s]) => s === suffix) || silencers[0] || [null, []])[1];
      const sc = silParts.length ? centerOf(boxOf(silParts)) : null;
      const outlet = sc ? nearestOn(parts, sc) : null;
      if (!inlet) continue;
      const clones = scaledClones(parts, inlet.p, pipeScale, { suffix: '_tune' });
      refinish(clones, null, pipe.color, pipe.metal, pipe.rough);
      for (const o of clones) o.userData.label = pipeName;
      meshes.push(...clones);
      if (outlet) {
        const shifted = inlet.p.clone().add(outlet.p.clone().sub(inlet.p).multiplyScalar(pipeScale));
        moved.set(silencers.find(([s]) => s === suffix) ? suffix : (silencers[0] || [''])[0], { delta: shifted.clone().sub(outlet.p), outlet: shifted });
      }
    }
    hide.push(/^expansion_chamber(_\d+)?$/);
  }
  if (opt.silChanged || opt.pipeChanged) {
    for (const [suffix, parts] of silencers) {
      const b = boxOf(parts);
      const axis = axisOf(b, false);
      const pts = parts.flatMap((p) => surface(p).map((s) => s.p));
      const along = pts.map((p) => p.dot(axis));
      const lo = Math.min(...along);
      const hi = Math.max(...along);
      const L = hi - lo;
      const sz = sizeOf(b).toArray().sort((a, c) => a - c);
      const R = Math.max(0.012, (sz[0] + sz[1]) / 4);
      const c = centerOf(b);
      const base = c.clone().addScaledVector(axis, -c.dot(axis));
      const endLo = base.clone().addScaledVector(axis, lo);
      const endHi = base.clone().addScaledVector(axis, hi);
      // Einlass: Ende näher an der Birne
      const ch = chambers.find(([s]) => s === suffix) || chambers[0];
      const chC = ch ? centerOf(boxOf(ch[1])) : c;
      const inletEnd = endLo.distanceTo(chC) < endHi.distanceTo(chC) ? endLo : endHi;
      const tailEnd = inletEnd === endLo ? endHi : endLo;
      const dir = tailEnd.clone().sub(inletEnd).normalize();
      const shift = moved.get(suffix);
      const start = inletEnd.clone().add(shift ? shift.delta : new THREE.Vector3());
      const style = sil;
      const asm = new Assembly(model, `silencer_tune${suffix}`, silName, 'exhaust', 'Abgas', dir.clone().multiplyScalar(0.08), false);
      // Maße relativ zum Serien-Schalldämpfer des Modells
      const ref = SILENCER[opt.stockSilencer] || SILENCER['2t_esd_stock'];
      const len = L * (style.l / ref.l);
      const rr = R * (style.r / ref.r);
      const stinger = Math.min(rr * 0.42, 0.012);
      asm.add(lathe([[stinger, 0], [rr * 0.8, len * 0.08], [rr, len * 0.14], [rr, len * 0.88], [rr * 0.82, len], [stinger, len]], 32), style.mat, frame(start, dir));
      asm.add(torus(rr * 1.01, 0.0025), style.cap, frame(start.clone().addScaledVector(dir, len * 0.14), dir));
      asm.add(torus(rr * 1.01, 0.0025), style.cap, frame(start.clone().addScaledVector(dir, len * 0.88), dir));
      asm.add(lathe([[stinger, 0], [stinger, 0.035], [stinger * 1.15, 0.04], [stinger * 0.85, 0.04], [stinger * 0.85, 0]], 20), 'titan', frame(start.clone().addScaledVector(dir, len), dir));
      // Verbindung zur Birne (Stinger)
      if (shift) asm.rod(shift.outlet, start.clone().addScaledVector(dir, len * 0.02), stinger, 'abgas');
      const sm = asm.meshes();
      if (sm.length) sm[0].userData.exhaustOutlets = [{ p: start.clone().addScaledVector(dir, len + 0.04).toArray(), dir: dir.toArray(), r: stinger, priority: 3 }];
      meshes.push(...sm);
    }
    hide.push(/^silencer(_\d+)?$/);
  }
  return { meshes, hide: (id) => hide.some((re) => re.test(id)) };
}

// ---------- Offene Auspuffstutzen am Sternmotor ----------

function radialStubs(model, option) {
  if (option !== 'hdr_stubs') return null;
  const fr = engineFrame(model);
  const heads = bySuffix(model.parts, 'cylinder_head');
  if (!heads.length) return null;
  const asm = new Assembly(model, 'exhaust_stubs', optName('header', option, 'Offene Auspuffstutzen'), 'exhaust', 'Abgas', V(0.1, 0, 0), true);
  const stubOutlets = [];
  const k = fr.k;
  for (const [suffix, parts] of heads) {
    const hb = boxOf(parts);
    const hc = centerOf(hb);
    const u = V(0, hc.y - fr.crankY, hc.z - fr.crankZ).normalize();
    const ev = find(model, new RegExp(`^exhaust_valve${suffix}(_\\d+)?$`));
    let t = new THREE.Vector3();
    if (ev.length) {
      t = centerOf(boxOf(ev)).sub(hc);
      t.addScaledVector(u, -t.dot(u));
      t.x = 0;
    }
    if (t.lengthSq() < 1e-6) t = new THREE.Vector3().crossVectors(X, u);
    t.normalize();
    const half = Math.max(sizeOf(hb).y, sizeOf(hb).z) * 0.45;
    const r = 0.02 * k;
    const start = hc.clone().addScaledVector(t, half * 0.8).addScaledVector(u, -half * 0.15);
    const a = start.clone().addScaledVector(t, 0.03 * k).add(V(0.025 * k, 0, 0));
    const b = start.clone().addScaledVector(t, 0.05 * k).addScaledVector(u, 0.02 * k).add(V(0.11 * k, 0, 0));
    asm.tube([start, a, b], r, 'abgas');
    const stubDir = b.clone().sub(a).normalize();
    asm.add(lathe([[r, 0], [r * 1.35, 0.025]], 24), 'abgas', frame(b, stubDir));
    stubOutlets.push({ p: b.clone().addScaledVector(stubDir, 0.025).toArray(), dir: stubDir.toArray(), r, priority: 3 });
    asm.add(cyl(r * 1.5, r * 1.5, 0.006, 24), 'stahl', frame(start.clone().addScaledVector(t, -0.003), t));
  }
  const stubMeshes = asm.meshes();
  if (stubMeshes.length && stubOutlets.length) stubMeshes[0].userData.exhaustOutlets = stubOutlets;
  return { meshes: stubMeshes, hide: /^exhaust_(collector_ring|tailpipe|tailpipe_rim)$/ };
}

export const EXHAUST_BUILDERS = {
  exhaustSystem,
  twoStrokeExhaust,
  header: radialStubs
};
