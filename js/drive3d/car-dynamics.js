// Quer- und Aufbaudynamik der Testfahrt. Die Längsdynamik (Geschwindigkeit) rechnet EnginePhysics,
// hier kommen Lenkung, Reifenhaftung, Achslastverlagerung, Schräglauf, Handbremse, ESP sowie Nicken und Wanken dazu.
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
    this.frontSmoke = 0;
    this.rearSmoke = 0;
    this.slip = 0; // Kraftüberschuss an den Antriebsrädern, 0 = Haftung
    this.reversing = false;
    this.distance = 0; // im letzten Schritt gefahrener Weg
    this.lastSpeed = null;
    this.longAccel = 0;
  }

  // physics: EnginePhysics nach step(dt). grip: Haftwert des Untergrunds relativ zu Asphalt
  update(
    dt,
    physics,
    {
      steer = 0,
      handbrake = false,
      reverse = false,
      grip = 1,
      bump = 0,
      wheelbase = WHEELBASE,
      wheelRadius: wheelRadiusOverride,
      massKg: massOverride,
      esp = false
    } = {}
  ) {
    const simDt = Math.min(dt, 0.05) * (physics.timeScale || 1);
    const veh = physics.vehicle || { massKg: 1420, wheelRadius: 0.32, tireMu: 1.02 };
    const massKg = massOverride > 0 ? massOverride : veh.massKg;
    const wheelRadius = wheelRadiusOverride > 0 ? wheelRadiusOverride : veh.wheelRadius;
    const tireMu = veh.tireMu || 1.02;
    const wb = wheelbase > 0.5 ? wheelbase : WHEELBASE;
    const mu = tireMu * grip;
    let speed = physics.vehicleSpeedMs;

    const running = physics.ignitionOn && physics.rpm > 150 && !physics.engineSeized;
    const braked = handbrake || physics.brakePedal > 0.1;
    this.reversing = Boolean(reverse) && speed < 0.3 && physics.gear === 0 && running && !braked;
    if (this.reversing) speed = -REVERSE_MS;

    const rawAccel = this.lastSpeed === null || simDt <= 0 || this.reversing ? 0 : (speed - this.lastSpeed) / simDt;
    this.lastSpeed = this.reversing ? null : speed;
    this.longAccel += (clamp(rawAccel, -16, 16) - this.longAccel) * Math.min(1, simDt * 18);

    const massSynced = !(massOverride > 0) || (veh.massKg > 0 && Math.abs(veh.massKg - massKg) < 1e-3);
    const refTractionN = massSynced && physics.maxTractionN > 0 ? physics.maxTractionN : massKg * G * tireMu;

    this._steer(simDt, steer, Math.abs(speed), mu, wb);
    const drag = this._move(simDt, speed, mu, grip, massKg, wheelRadius, handbrake && !this.reversing, physics, wb, esp, refTractionN);
    const rawExtraDragN = this.reversing ? 0 : drag + (1 - grip) * massKg * 2.2;
    physics.extraDragN = rawExtraDragN;
    physics.driveGripScale = grip;
    const latFrac = clamp(Math.abs(this.lateralAccel) / Math.max(1, mu * G), 0, 1);
    physics.tcLateralScale = clamp(1 - 0.36 * latFrac * latFrac, 0.6, 1.0);

    this._body(simDt, rawAccel, bump);

    // Schlupf nur bei echtem Kraftüberschuss über die verfügbare Reifenhaftung (mit kleinem Toleranzband gegen Jitter)
    const baseLimit = refTractionN * grip;
    const rawSlip = baseLimit > 0 ? clamp(((physics.rawWheelForceN || 0) - baseLimit * 1.03) / baseLimit, 0, 1) : 0;
    this.slip += (rawSlip - this.slip) * Math.min(1, simDt * 14);
    if (this.slip < 0.005) this.slip = 0;

    // Reifenqualm getrennt nach Vorder- und Hinterachse (Antriebskonzept, Drift, Handbremse, Bremsblockieren)
    const slide = Math.abs(speed) > 4 ? clamp((Math.abs(this.slipAngle) - 0.15) * 3.8, 0, 1) : 0;
    const wheelSmoke = this.slip > 0.04 ? clamp(0.2 + 0.8 * this.slip, 0, 1) : 0;
    const locked = handbrake && speed > 4 ? 0.7 : 0;
    const frontLock = (physics.brakePedal || 0) > 0.9 && Math.abs(speed) > 8 && Math.abs(this.lateralAccel) > 7 ? 0.55 : 0;
    const launch = physics.launchCutActive && (physics.clutchPedal || 0) < 0.5 && physics.gear !== 0 ? 0.35 : 0;
    const dtMode = physics.vehicleDrivetrain || 'rwd';
    const frontDriven = dtMode === 'fwd' || dtMode === 'awd';
    const rearDriven = dtMode === 'rwd' || dtMode === 'awd';
    const frontTarget = grip < 0.9 ? 0 : Math.max(frontLock, frontDriven ? Math.max(wheelSmoke, launch) : 0);
    const rearTarget = grip < 0.9 ? 0 : Math.max(slide, locked, rearDriven ? Math.max(wheelSmoke, launch) : 0);
    const smokeRate = Math.min(1, simDt * 10);
    this.frontSmoke += (frontTarget - this.frontSmoke) * smokeRate;
    if (this.frontSmoke < 0.01) this.frontSmoke = 0;
    this.rearSmoke += (rearTarget - this.rearSmoke) * smokeRate;
    if (this.rearSmoke < 0.01) this.rearSmoke = 0;
    this.tireSmoke = Math.max(this.frontSmoke, this.rearSmoke);

    // Bremsleistung verteilt sich auf vier Scheiben (rund 2,4 kg heiße Reibringe je Rad), Kühlung mit dem Fahrtwind
    const brakeDecel = 0.92 * Math.max(0.85, tireMu) * G * grip;
    const power = (physics.brakePedal || 0) * massKg * brakeDecel * Math.abs(speed);
    this.brakeTemp += ((power * 0.9) / (4 * 2.4 * 480)) * simDt;
    this.brakeTemp -= (this.brakeTemp - 20) * (0.03 + Math.abs(speed) * 0.0012) * simDt;
  }

  // Lenkeinschlag: geschwindigkeitsabhängige Progression und Ackermann-Fenster verhindern Überreißen bei hohem Tempo
  _steer(dt, input, speed, mu, wb = WHEELBASE) {
    const clampedInput = clamp(input, -1, 1);
    const turningIn = Math.abs(clampedInput) > Math.abs(this.steer) && clampedInput * this.steer >= 0;
    const turnRate = clamp(3.8 / (1 + speed * 0.014), 1.6, 3.8);
    const rate = turningIn ? turnRate : 6.5;
    this.steer += clamp(clampedInput - this.steer, -rate * dt, rate * dt);

    const ackermann = Math.atan((wb * mu * G) / Math.max(1, speed * speed));
    const slipMargin = clamp(0.115 / (1 + speed * 0.008), 0.078, 0.115);
    const useful = ackermann + slipMargin;
    this.steerAngle = this.steer * Math.min(MAX_STEER, useful);
  }

  _move(dt, speed, mu, grip, mass, wheelRadius, handbrake, physics, wb = WHEELBASE, esp = false, refTractionN = 0) {
    const frontDist = wb * (FRONT / WHEELBASE);
    const rearDist = wb - frontDist;
    const baseFront = (mass * G * rearDist) / wb;
    const baseRear = (mass * G * frontDist) / wb;
    // Dynamische Achslastverlagerung (niedriger Schwerpunkt: stützt das Heck beim Beschleunigen ohne Einlenkverlust)
    const cgHeight = wb * 0.13;
    const loadTransfer = clamp((mass * this.longAccel * cgHeight) / wb, -baseRear * 0.08, baseFront * 0.1);
    const weightFront = baseFront - loadTransfer;
    const weightRear = baseRear + loadTransfer;

    const inertia = mass * 1.55 * clamp((wb / WHEELBASE) ** 2, 0.25, 4.0);
    const fwd = Math.abs(speed);

    // Natürliche, leicht untersteuernde Fahrwerksbalance (Vorderachse sättigt knapp vor der Hinterachse → sattes Einlenken ohne Ausbrechen)
    const maxTr = Math.max(1, (refTractionN > 0 ? refTractionN : (physics.maxTractionN || mass * G * (mu / Math.max(0.1, grip)))) * grip);
    const driveLoad = clamp((physics.rawWheelForceN || 0) / maxTr, 0, 1.8);
    const excessSpin = Math.max(0, driveLoad - 0.98);
    const layout = physics.vehicleDrivetrain || 'rwd';

    const frontBase = 0.985;
    const rearBase = 1.075;
    let frontGrip = frontBase;
    let rearGrip = rearBase;
    if (handbrake) {
      rearGrip = 0.4;
    } else if (layout === 'fwd') {
      frontGrip = frontBase * Math.sqrt(Math.max(0.72, 1 - 0.1 * Math.min(1, driveLoad) ** 2 - 0.22 * Math.min(0.8, excessSpin)));
    } else if (layout === 'awd') {
      frontGrip = frontBase * Math.sqrt(Math.max(0.84, 1 - 0.05 * Math.min(1, driveLoad) ** 2 - 0.12 * Math.min(0.8, excessSpin)));
      rearGrip = rearBase * Math.sqrt(Math.max(0.82, 1 - 0.07 * Math.min(1, driveLoad) ** 2 - 0.2 * Math.min(0.8, excessSpin)));
    } else {
      // RWD: stabil bei sauberem Herausbeschleunigen, progressives Leistungsübersteuern erst bei echtem Schlupf
      rearGrip = rearBase * Math.sqrt(Math.max(0.62, 1 - 0.08 * Math.min(1, driveLoad) ** 2 - 0.36 * Math.min(0.85, excessSpin)));
    }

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
        const tire = (alpha, load, share, stiffness) => -mu * load * share * Math.tanh(alpha * stiffness);
        const alphaF = Math.atan2(this.lateralSpeed + frontDist * this.yawRate, speed) - this.steerAngle;
        const alphaR = Math.atan2(this.lateralSpeed - rearDist * this.yawRate, speed);
        const front = tire(alphaF, weightFront, frontGrip, 15.0);
        const rear = tire(alphaR, weightRear, rearGrip, 18.5);

        const latAccRaw = (front * Math.cos(this.steerAngle) + rear) / mass;
        const maxLatAcc = mu * G;
        this.lateralAccel = clamp(latAccRaw, -maxLatAcc, maxLatAcc);

        // Transiente Gierdämpfung (dämpft nur Pendeln relativ zur stationären Kurvenfahrt, ohne Einlenk-Grip zu rauben)
        const rSteady = this.lateralAccel / Math.max(5, fwd);
        let yawMoment = front * frontDist - rear * rearDist - (this.yawRate - rSteady) * inertia * 1.8;
        if (esp && !handbrake) {
          const beta = Math.atan2(this.lateralSpeed, fwd);
          const excessBeta = Math.abs(beta) - 0.105;
          if (excessBeta > 0) {
            // Gegen-Giermoment stabilisiert das Heck zurück auf Kurs (wie selektiver Bremseingriff am kurvenäußeren Vorderrad)
            yawMoment += Math.sign(beta) * excessBeta * inertia * (4.5 + 0.12 * fwd);
            drag += (excessBeta * mass * G * 0.45) / steps;
          }
        }

        this.lateralSpeed += (this.lateralAccel - speed * this.yawRate) * h;
        this.yawRate += (yawMoment / inertia) * h;
        this.lateralSpeed = clamp(this.lateralSpeed, -speed * 0.85, speed * 0.85);
        drag += (Math.abs(front * Math.sin(this.steerAngle)) * 0.75 + Math.abs(rear * Math.sin(this.slipAngle)) * 0.75) / steps;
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
