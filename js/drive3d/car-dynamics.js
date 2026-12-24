// Quer- und Aufbaudynamik der Testfahrt. Die Längsdynamik (Geschwindigkeit) rechnet EnginePhysics,
// hier kommen Lenkung, Reifenhaftung, Schräglauf, Handbremse sowie Nicken und Wanken dazu.
// Weltkoordinaten: X/Z Boden, Y oben. Blickrichtung bei heading 0 ist -X, positive Winkel drehen nach links.
const G = 9.81;
const STEP = 1 / 240;

// Aufteilung des Fahrzeugmodells (m)
const WHEELBASE = 2.6;
const FRONT = 1.22; // Vorderachse bis Schwerpunkt
const REAR = WHEELBASE - FRONT;
const MAX_STEER = 0.58;
export const REVERSE_MS = 2.8;

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class CarDynamics {
  constructor() {
    this.reset();
  }

  reset({ x = 0, z = 0, heading = 0 } = {}) {
    this.x = x;
    this.z = z;
    this.heading = heading;
    this.steer = 0; // geglättete Lenkeingabe -1..1
    this.steerAngle = 0;
    this.yawRate = 0;
    this.lateralSpeed = 0;
    this.lateralAccel = 0;
    this.slipAngle = 0; // Schwimmwinkel des Aufbaus
    this.wheelAngle = 0;
    this.pitch = 0; // positiv: Bug hebt sich
    this.roll = 0; // positiv: Neigung nach rechts
    this.heave = 0;
    this.pitchRate = 0;
    this.rollRate = 0;
    this.heaveRate = 0;
    this.brakeTemp = 20;
    this.tireSmoke = 0; // 0..1
    this.slip = 0; // Kraftüberschuss an den Antriebsrädern, 0 = Haftung
    this.reversing = false;
    this.distance = 0; // im letzten Schritt gefahrener Weg
    this.lastSpeed = null;
  }

  // physics: EnginePhysics nach step(dt). grip: Haftwert des Untergrunds relativ zu Asphalt
  update(dt, physics, { steer = 0, handbrake = false, reverse = false, grip = 1, bump = 0, wheelbase = WHEELBASE, wheelRadius: wheelRadiusOverride, massKg: massOverride } = {}) {
    const simDt = Math.min(dt, 0.05) * (physics.timeScale || 1);
    const veh = physics.vehicle || { massKg: 1420, wheelRadius: 0.32, tireMu: 1.02 };
    const massKg = massOverride > 0 ? massOverride : veh.massKg;
    const wheelRadius = wheelRadiusOverride > 0 ? wheelRadiusOverride : veh.wheelRadius;
    const tireMu = veh.tireMu;
    const wb = wheelbase > 0.5 ? wheelbase : WHEELBASE;
    const mu = tireMu * grip;
    let speed = physics.vehicleSpeedMs;

    const running = physics.ignitionOn && physics.rpm > 150 && !physics.engineSeized;
    const braked = handbrake || physics.brakePedal > 0.1;
    this.reversing = Boolean(reverse) && speed < 0.3 && physics.gear === 0 && running && !braked;
    if (this.reversing) speed = -REVERSE_MS;

    this._steer(simDt, steer, Math.abs(speed), mu, wb);
    const drag = this._move(simDt, speed, mu, massKg, wheelRadius, handbrake && !this.reversing, physics, wb);
    physics.extraDragN = this.reversing ? 0 : drag + (1 - grip) * massKg * 2.2;

    const accel = this.lastSpeed === null || simDt <= 0 || this.reversing ? 0 : (speed - this.lastSpeed) / simDt;
    this.lastSpeed = this.reversing ? null : speed;
    this._body(simDt, accel, bump);

    // Schlupf nur, wenn die Simulation mehr Kraft auf die Räder gibt, als die Reifen übertragen
    const limit = (massOverride > 0 ? massKg * G * tireMu : (physics.maxTractionN || 0)) * grip;
    this.slip = limit > 0 ? clamp(((physics.rawWheelForceN || 0) - limit) / limit, 0, 1) : 0;
    const slide = Math.abs(speed) > 4 ? clamp((Math.abs(this.slipAngle) - 0.12) * 4, 0, 1) : 0;
    const locked = handbrake && speed > 4 ? 0.7 : 0;
    const launch = physics.launchCutActive ? 0.35 : 0;
    const smoke = grip < 0.9 ? 0 : Math.max(this.slip > 0.03 ? 0.25 + 0.75 * this.slip : 0, slide, locked, launch);
    this.tireSmoke += (smoke - this.tireSmoke) * Math.min(1, simDt * 10);
    if (this.tireSmoke < 0.01) this.tireSmoke = 0;

    // Bremsleistung verteilt sich auf vier Scheiben (rund 2,4 kg heiße Reibringe je Rad), Kühlung mit dem Fahrtwind
    const power = (physics.brakePedal || 0) * massKg * 6.7 * Math.abs(speed);
    this.brakeTemp += ((power * 0.9) / (4 * 2.4 * 480)) * simDt;
    this.brakeTemp -= (this.brakeTemp - 20) * (0.03 + Math.abs(speed) * 0.0012) * simDt;
  }

  // Lenkeinschlag: bei Tempo auf das begrenzt, was die Vorderreifen gerade noch umsetzen
  _steer(dt, input, speed, mu, wb = WHEELBASE) {
    const rate = Math.abs(input) > Math.abs(this.steer) || input * this.steer < 0 ? 3.6 : 5.5;
    this.steer += clamp(clamp(input, -1, 1) - this.steer, -rate * dt, rate * dt);
    const useful = Math.atan((wb * mu * G) / Math.max(1, speed * speed)) + 0.09;
    this.steerAngle = this.steer * Math.min(MAX_STEER, useful);
  }

  _move(dt, speed, mu, mass, wheelRadius, handbrake, physics, wb = WHEELBASE) {
    const frontDist = wb * (FRONT / WHEELBASE);
    const rearDist = wb - frontDist;
    const weightFront = (mass * G * rearDist) / wb;
    const weightRear = (mass * G * frontDist) / wb;
    const inertia = mass * 1.55 * clamp((wb / WHEELBASE) ** 2, 0.25, 4.0);
    const fwd = Math.abs(speed);
    // Antriebskraft verbraucht einen Teil der Haftung der Hinterräder
    const drive = clamp(Math.abs(physics.rawWheelForceN || 0) / Math.max(1, mu * mass * G), 0, 1);
    const rearGrip = handbrake ? 0.42 : Math.sqrt(1 - 0.55 * drive * drive);
    const steps = Math.max(1, Math.ceil(dt / STEP));
    const h = dt / steps;
    let drag = 0;
    for (let i = 0; i < steps; i++) {
      const rolling = (speed / wb) * Math.tan(this.steerAngle);
      if (speed < 5) {
        // Schritttempo: die Räder rollen auf ihrer Spur
        this.yawRate = clamp(rolling, -(mu * G) / Math.max(0.1, fwd), (mu * G) / Math.max(0.1, fwd));
        this.lateralSpeed = 0;
        this.lateralAccel = this.yawRate * speed;
      } else {
        const tire = (alpha, load, share) => -mu * load * share * Math.tanh(alpha * 11);
        const front = tire(Math.atan2(this.lateralSpeed + frontDist * this.yawRate, speed) - this.steerAngle, weightFront, 1);
        const rear = tire(Math.atan2(this.lateralSpeed - rearDist * this.yawRate, speed), weightRear, rearGrip);
        this.lateralAccel = (front * Math.cos(this.steerAngle) + rear) / mass;
        this.lateralSpeed += (this.lateralAccel - speed * this.yawRate) * h;
        this.yawRate += ((front * frontDist - rear * rearDist) / inertia) * h;
        this.lateralSpeed = clamp(this.lateralSpeed, -speed * 0.9, speed * 0.9);
        drag += (Math.abs(front * Math.sin(this.steerAngle)) + Math.abs(rear * Math.sin(this.slipAngle))) / steps;
      }
      this.heading += this.yawRate * h;
      this.slipAngle = fwd > 1 ? Math.atan2(this.lateralSpeed, fwd) : 0;
      const c = Math.cos(this.heading);
      const s = Math.sin(this.heading);
      // vorwärts (-c, s), links (s, c)
      this.x += (-c * speed + s * this.lateralSpeed) * h;
      this.z += (s * speed + c * this.lateralSpeed) * h;
    }
    this.distance = speed * dt;
    this.wheelAngle += (speed / wheelRadius) * dt;
    if (handbrake && speed > 0.2) drag += mu * weightRear * 0.85;
    return drag;
  }

  // Aufbau als gedämpfte Feder um Quer- und Hochachse
  _body(dt, accel, bump) {
    const spring = (value, rate, target, omega, damping) => {
      const steps = Math.max(1, Math.ceil(dt / STEP));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        rate += ((target - value) * omega * omega - 2 * damping * omega * rate) * h;
        value += rate * h;
      }
      return [value, rate];
    };
    [this.pitch, this.pitchRate] = spring(this.pitch, this.pitchRate, clamp(accel * 0.0045, -0.05, 0.045), 9, 0.5);
    [this.roll, this.rollRate] = spring(this.roll, this.rollRate, clamp(this.lateralAccel * 0.0062, -0.075, 0.075), 9, 0.55);
    [this.heave, this.heaveRate] = spring(this.heave, this.heaveRate, bump, 14, 0.35);
  }
}
