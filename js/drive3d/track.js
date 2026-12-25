// Teststrecke: Beschleunigungsgerade und Handling-Kurs als geschlossene Mittellinie
export const QUARTER_MILE_M = 402.336;

const STEP = 2;

// [Länge, Winkel in Grad] – positiv dreht nach links; Winkel 0 ist eine Gerade.
// Die beiden freien Geraden (null) schließen den Kurs.
const LAYOUT = [
  [1250, 0],
  [220, 180],
  [null, 0],
  [90, 60],
  [150, -120],
  [150, 120],
  [90, -60],
  [120, 0],
  [80, -50],
  [160, 100],
  [80, -50],
  [null, 0],
  [220, 180]
];

function lay(freeA, freeB) {
  const points = [];
  let x = 0;
  let z = 0;
  let heading = 0;
  let free = 0;
  for (const [len, deg] of LAYOUT) {
    const length = len === null ? [freeA, freeB][free++] : len;
    const total = (deg * Math.PI) / 180;
    const n = Math.max(1, Math.round(length / STEP));
    const h = length / n;
    for (let i = 0; i < n; i++) {
      // Krümmung steigt und fällt sinusförmig, sonst springt die Querkraft am Kurveneingang
      const share = (Math.PI / 2) * Math.sin((Math.PI * (i + 0.5)) / n);
      const curvature = (total / length) * share;
      points.push({ x, z, heading, curvature });
      const mid = heading + (curvature * h) / 2;
      x -= Math.cos(mid) * h;
      z += Math.sin(mid) * h;
      heading += curvature * h;
    }
  }
  return { points, x, z };
}

export class Track {
  constructor() {
    this.halfWidth = 7;
    this.curbWidth = 0.9;
    this.barrier = 15; // Abstand der Leitplanken von der Mitte
    // Freie Geraden so wählen, dass das Ende auf dem Start liegt
    const base = lay(400, 400);
    const rest = Math.max(STEP, 400 - base.x / 2);
    const { points, x, z } = lay(400 + (rest - 400), 400 + (rest - 400));
    // kleine Restabweichung gleichmäßig verteilen, die Startgerade bleibt unberührt
    const fixed = Math.round(LAYOUT[0][0] / STEP);
    points.forEach((p, i) => {
      const f = Math.max(0, i - fixed) / (points.length - fixed);
      p.x -= x * f;
      p.z -= z * f;
    });
    for (let i = fixed; i < points.length; i++) {
      const prev = points[i - 1];
      const next = points[(i + 1) % points.length];
      points[i].heading = Math.atan2(next.z - prev.z, -(next.x - prev.x));
    }
    this.points = points;
    let s = 0;
    points.forEach((p, i) => {
      const next = points[(i + 1) % points.length];
      p.s = s;
      p.len = Math.hypot(next.x - p.x, next.z - p.z);
      s += p.len;
    });
    this.length = s;
    this.last = 0;
  }

  at(s) {
    const pos = ((s % this.length) + this.length) % this.length;
    let lo = 0;
    let hi = this.points.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.points[mid].s <= pos) lo = mid;
      else hi = mid - 1;
    }
    const a = this.points[lo];
    const b = this.points[(lo + 1) % this.points.length];
    const f = (pos - a.s) / a.len;
    return {
      s: pos,
      x: a.x + (b.x - a.x) * f,
      z: a.z + (b.z - a.z) * f,
      heading: a.heading + a.curvature * a.len * f,
      curvature: a.curvature
    };
  }

  // Nächster Punkt der Mittellinie; offset positiv = links der Mitte
  locate(x, z) {
    const n = this.points.length;
    const near = (i) => {
      const p = this.points[((i % n) + n) % n];
      return (p.x - x) ** 2 + (p.z - z) ** 2;
    };
    let best = this.last;
    let dist = near(best);
    for (let i = this.last - 40; i <= this.last + 40; i++) if (near(i) < dist) [best, dist] = [i, near(i)];
    // Nach einem Sprung (Zurücksetzen) die ganze Strecke absuchen
    if (dist > (this.barrier + 6) ** 2) for (let i = 0; i < n; i++) if (near(i) < dist) [best, dist] = [i, near(i)];
    this.last = ((best % n) + n) % n;
    const p = this.points[this.last];
    const dx = x - p.x;
    const dz = z - p.z;
    const fx = -Math.cos(p.heading);
    const fz = Math.sin(p.heading);
    return { s: (p.s + dx * fx + dz * fz + this.length) % this.length, offset: dx * Math.sin(p.heading) + dz * Math.cos(p.heading), heading: p.heading };
  }

  surface(offset) {
    const d = Math.abs(offset);
    if (d <= this.halfWidth) return 'asphalt';
    return d <= this.halfWidth + this.curbWidth ? 'curb' : 'grass';
  }

  // Leitplanke: Auto zurücksetzen, Tempo abbauen und an der Planke entlang ausrichten. Liefert die Aufprallstärke.
  constrain(car, physics) {
    const at = this.locate(car.x, car.z);
    const over = Math.abs(at.offset) - this.barrier;
    if (over <= 0) return 0;
    const side = Math.sign(at.offset);
    car.x -= side * over * Math.sin(at.heading);
    car.z -= side * over * Math.cos(at.heading);
    let angle = car.heading - at.heading;
    angle = Math.atan2(Math.sin(angle), Math.cos(angle));
    const along = Math.cos(angle) >= 0 ? 0 : Math.PI * Math.sign(angle || 1);
    const impact = Math.abs(Math.sin(angle)) + 0.02;
    car.heading += (along - angle) * 0.35;
    car.yawRate = 0;
    car.lateralSpeed = 0;
    physics.vehicleSpeedMs *= 1 - Math.min(0.6, impact * 0.55);
    physics.vehicleSpeedKmh = physics.vehicleSpeedMs * 3.6;
    return impact * physics.vehicleSpeedMs;
  }
}
