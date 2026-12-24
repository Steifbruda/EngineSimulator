// Zeitmessung aus dem Stand: 0–100, 100–200 km/h und ¼-Meile
import { QUARTER_MILE_M } from './track.js?v=20261224ab';

const KMH_100 = 100 / 3.6;
const KMH_200 = 200 / 3.6;
const empty = () => ({ t100: null, t100to200: null, quarter: null, quarterKmh: null });

export class RunTimer {
  constructor() {
    this.best = empty();
    this.reset();
  }

  // Bereit steht die Messung erst, wenn das Auto einmal gestanden hat
  reset() {
    this.state = 'ready'; // ready | running | idle
    this.result = empty();
    this.time = 0;
    this.distance = 0;
    this.speed = 0;
    this.t200 = null;
  }

  update(dt, speed, distance) {
    const before = this.speed;
    this.speed = speed;
    if (speed < 0.1) {
      if (this.state !== 'ready') {
        this.state = 'ready';
        this.time = 0;
        this.distance = 0;
      }
      return;
    }
    if (this.state === 'ready') {
      if (speed > 8) {
        this.state = 'idle'; // fliegend übernommen, kein Start aus dem Stand
        return;
      }
      this.state = 'running';
      this.result = empty();
      this.time = 0;
      this.distance = 0;
    }
    if (this.state !== 'running') return;

    // Zeitpunkt innerhalb des Bildes, damit das Ergebnis nicht von der Bildrate abhängt
    const at = (from, to, mark) => this.time + dt * Math.max(0, Math.min(1, (mark - from) / Math.max(1e-9, to - from)));
    const r = this.result;
    if (r.t100 === null && speed >= KMH_100) this._set('t100', at(before, speed, KMH_100));
    if (r.t100to200 === null && speed >= KMH_200) this._set('t100to200', at(before, speed, KMH_200) - r.t100);
    const traveled = this.distance + distance;
    if (r.quarter === null && traveled >= QUARTER_MILE_M) {
      this._set('quarter', at(this.distance, traveled, QUARTER_MILE_M));
      r.quarterKmh = speed * 3.6;
      if (this.best.quarter === r.quarter) this.best.quarterKmh = r.quarterKmh;
    }
    this.time += dt;
    this.distance = traveled;
  }

  _set(name, value) {
    this.result[name] = value;
    if (this.best[name] === null || value < this.best[name]) this.best[name] = value;
  }
}
