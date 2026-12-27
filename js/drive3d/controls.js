// Eingaben der Testfahrt: Tasten, Finger und Maus wirken unabhängig voneinander
const HOLD_KEYS = {
  KeyW: 'throttle',
  ArrowUp: 'throttle',
  KeyS: 'brake',
  ArrowDown: 'brake',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  KeyC: 'clutch',
  Space: 'handbrake',
  KeyL: 'launch',
  KeyX: 'reverse'
};
const ACTION_KEYS = { KeyV: 'camera', KeyH: 'hood', KeyT: 'auto', KeyF: 'esp', Backspace: 'reset' };

export class DriveControls {
  constructor(onAction = () => {}, isEnabled = () => true) {
    this.onAction = onAction;
    this.isEnabled = isEnabled;
    this.held = new Map(); // Funktion -> Quellen, die sie gerade halten
    this.keyDown = this.keyDown.bind(this);
    this.keyUp = this.keyUp.bind(this);
    this.releaseAll = this.releaseAll.bind(this);
    this._onVisChange = () => {
      if (typeof document !== 'undefined' && document.hidden) this.releaseAll();
    };
  }

  // Vor den Kurzbefehlen des Cockpits, die dieselben Tasten belegen
  attach(target) {
    this.target = target;
    target.addEventListener('keydown', this.keyDown, true);
    target.addEventListener('keyup', this.keyUp, true);
    target.addEventListener('blur', this.releaseAll);
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', this._onVisChange);
    }
  }

  detach() {
    this.releaseAll();
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', this._onVisChange);
    }
    if (!this.target) return;
    this.target.removeEventListener('keydown', this.keyDown, true);
    this.target.removeEventListener('keyup', this.keyUp, true);
    this.target.removeEventListener('blur', this.releaseAll);
    this.target = null;
  }

  press(name, source) {
    if (!this.held.has(name)) this.held.set(name, new Set());
    this.held.get(name).add(source);
  }

  release(name, source) {
    if (this.held.has(name)) this.held.get(name).delete(source);
  }

  releaseAll() {
    this.held.clear();
  }

  isHeld(name) {
    return this.held.has(name) && this.held.get(name).size > 0;
  }

  get state() {
    const on = (name) => (this.isHeld(name) ? 1 : 0);
    return {
      throttle: Math.max(on('throttle'), on('launch')),
      brake: on('brake'),
      steer: on('left') - on('right'),
      clutch: on('clutch'),
      handbrake: this.isHeld('handbrake'),
      launch: this.isHeld('launch'),
      reverse: this.isHeld('reverse')
    };
  }

  keyDown(e) {
    if (!this.isEnabled() || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target && e.target.tagName;
    const range = tag === 'INPUT' && e.target.type === 'range';
    if ((tag === 'INPUT' && !range) || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'Space' && (tag === 'BUTTON' || tag === 'A')) return;
    if (range && e.code.startsWith('Arrow')) return; // verstellt den Regler
    const hold = HOLD_KEYS[e.code];
    const action = ACTION_KEYS[e.code];
    if (!hold && !action) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (hold) this.press(hold, e.code);
    else if (!e.repeat) this.onAction(action);
  }

  keyUp(e) {
    const hold = HOLD_KEYS[e.code];
    if (!hold || !this.isHeld(hold)) return;
    e.stopImmediatePropagation();
    this.release(hold, e.code);
  }
}

// Überträgt Pedale, Launch Control und Fahrstufenwahl auf die Simulation; liefert die Gaspedalstellung
export function applyDriveInput(physics, s) {
  const standing = physics.vehicleSpeedMs < 1;
  physics.brakePedal = s.brake;
  // Launch Control hält das Auto mit getretener Kupplung, beim Loslassen fährt es an
  physics.clutchPedal = s.launch && standing ? 1 : s.clutch;
  physics.ecu.launchControl.activeHold = s.launch;
  if (s.reverse) {
    // Rückwärts rollt das Auto nur aus dem Leerlauf an
    if (standing && physics.gear !== 0) physics.requestShift(0);
  } else if (physics.autoShift && standing) {
    // Automatik: im Stand der erste Gang, aus dem Leerlauf erst beim Gasgeben
    const start = physics.gear === 0 && s.throttle > 0 && physics.ignitionOn && physics.rpm > 400;
    if (!physics.shiftState.active && (physics.gear > 1 || start)) physics.requestShift(1);
  }
  return s.throttle;
}
