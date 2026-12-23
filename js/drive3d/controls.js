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
const ACTION_KEYS = { KeyV: 'camera', KeyH: 'hood', KeyT: 'auto', Backspace: 'reset' };

export class DriveControls {
  constructor(onAction = () => {}, isEnabled = () => true) {
    this.onAction = onAction;
    this.isEnabled = isEnabled;
    this.held = new Map(); // Funktion -> Quellen, die sie gerade halten
    this.keyDown = this.keyDown.bind(this);
    this.keyUp = this.keyUp.bind(this);
    this.releaseAll = this.releaseAll.bind(this);
  }

  // Vor den Kurzbefehlen des Cockpits, die dieselben Tasten belegen
  attach(target) {
    this.target = target;
    target.addEventListener('keydown', this.keyDown, true);
    target.addEventListener('keyup', this.keyUp, true);
    target.addEventListener('blur', this.releaseAll);
  }

  detach() {
    this.releaseAll();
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
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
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
