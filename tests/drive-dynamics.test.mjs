import test from 'node:test';
import assert from 'node:assert/strict';
import { EngineSim, preset } from './helpers.mjs';
import { CarDynamics } from '../js/drive3d/car-dynamics.js';

const DT = 1 / 60;

function start(id, change = {}) {
  const physics = new EngineSim.EnginePhysics(preset(id));
  physics.damageEnabled = false;
  for (const [slot, option] of Object.entries(change)) physics.equipPart(slot, option);
  physics.driveMode = true;
  physics.setIgnition(true);
  physics.rpm = physics.preset.idleRpm;
  physics.omega = (physics.rpm * Math.PI) / 30;
  physics.autoShift = true;
  return physics;
}

function drive(physics, seconds, { throttle = 1, brake = 0, steer = 0, handbrake = false, car = new CarDynamics(), onStep } = {}) {
  for (let t = 0; t < seconds; t += DT) {
    physics.throttleInput = throttle;
    physics.brakePedal = brake;
    physics.step(DT);
    car.update(DT, physics, { steer, handbrake });
    if (onStep) onStep(car, physics);
  }
  return car;
}

test('Fahrzeugdaten der Simulation sind nach außen sichtbar', () => {
  const physics = start('i4-sport');
  physics.step(DT);
  assert.deepEqual({ ...physics.vehicle }, { massKg: 1420, wheelRadius: 0.32, aeroCdA: 0.42, tireMu: 1.02 });
  assert.ok(Math.abs(physics.maxTractionN - 1420 * 9.81 * 1.02) < 1);
});

test('Auto fährt geradeaus, Weg und Raddrehung passen zur Geschwindigkeit', () => {
  const physics = start('i4-sport');
  physics.requestShift(1);
  let path = 0;
  let angle = 0;
  const car = drive(physics, 8, {
    onStep: () => {
      path += physics.vehicleSpeedMs * DT;
      angle += (physics.vehicleSpeedMs / 0.32) * DT;
    }
  });
  assert.ok(physics.vehicleSpeedKmh > 50, `${physics.vehicleSpeedKmh} km/h`);
  assert.ok(Math.abs(Math.hypot(car.x, car.z) - path) < 0.01);
  assert.ok(Math.abs(car.wheelAngle - angle) < 1e-6);
  assert.equal(car.heading, 0);
});

test('jeder Motor bringt das Auto in Fahrt', () => {
  for (const { id } of EngineSim.PRESETS) {
    const physics = start(id);
    physics.requestShift(1);
    drive(physics, 12);
    assert.ok(physics.vehicleSpeedKmh > 25, `${id}: ${physics.vehicleSpeedKmh.toFixed(1)} km/h`);
  }
});

test('außerhalb der Testfahrt treibt der Sternmotor weiterhin nur den Propeller', () => {
  const physics = start('radial-5');
  physics.driveMode = false;
  physics.requestShift(1);
  drive(physics, 3);
  assert.equal(physics.vehicleSpeedMs, 0);
});

test('Lenken: links dreht nach links, rechts spiegelbildlich', () => {
  const turn = (steer) => {
    const physics = start('i4-sport');
    physics.vehicleSpeedMs = 12;
    return drive(physics, 1.5, { throttle: 0, steer });
  };
  const left = turn(1);
  const right = turn(-1);
  assert.ok(left.heading > 0.3, `${left.heading}`);
  assert.ok(Math.abs(left.heading + right.heading) < 1e-9);
  assert.ok(left.steerAngle > 0 && right.steerAngle < 0);
});

test('im Stand dreht sich das Auto beim Lenken nicht, die Räder schlagen ein', () => {
  const car = drive(start('i4-sport'), 1, { throttle: 0, steer: 1 });
  assert.equal(car.heading, 0);
  assert.ok(car.steerAngle > 0.4);
});

test('Querbeschleunigung bleibt innerhalb der Reifenhaftung', () => {
  for (const speed of [15, 30, 60, 90]) {
    const physics = start('v8-crossplane');
    physics.vehicleSpeedMs = speed;
    let peak = 0;
    const car = drive(physics, 3, { throttle: 0, steer: 1, onStep: (c) => { peak = Math.max(peak, Math.abs(c.lateralAccel)); } });
    assert.ok(peak <= physics.vehicle.tireMu * 9.81 * 1.02, `${speed} m/s: ${peak}`);
    assert.ok([car.x, car.z, car.heading, car.yawRate].every(Number.isFinite));
  }
});

test('Bremsen nickt nach vorn, Beschleunigen nach hinten, Kurve wankt nach außen', () => {
  const braking = start('i4-sport');
  braking.vehicleSpeedMs = 30;
  assert.ok(drive(braking, 0.6, { throttle: 0, brake: 1 }).pitch < -0.01);

  const launch = start('v8-62-supercharged');
  launch.requestShift(1);
  let nose = 0;
  drive(launch, 2, { onStep: (c) => { nose = Math.max(nose, c.pitch); } });
  assert.ok(nose > 0.005, `${nose}`);

  const corner = start('i4-sport');
  corner.vehicleSpeedMs = 20;
  // Linkskurve: Aufbau neigt sich nach rechts
  assert.ok(drive(corner, 1, { throttle: 0, steer: 0.6 }).roll > 0.01);
});

test('Handbremse verzögert und lässt das Heck in der Kurve ausbrechen', () => {
  const slide = (handbrake) => {
    const physics = start('i4-sport');
    physics.vehicleSpeedMs = 18;
    let drift = 0;
    drive(physics, 1, { throttle: 0, steer: 0.7, handbrake, onStep: (c) => { drift = Math.max(drift, Math.abs(c.slipAngle)); } });
    return { v: physics.vehicleSpeedMs, drift };
  };
  const free = slide(false);
  const pulled = slide(true);
  assert.ok(pulled.v < free.v - 2);
  assert.ok(pulled.drift > free.drift * 1.5, `${pulled.drift} / ${free.drift}`);
});

test('Reifenschlupf entsteht bei Kraftüberschuss, nicht bei Schleichfahrt', () => {
  const strong = start('w16-80-quad');
  strong.requestShift(1);
  let peak = 0;
  drive(strong, 4, { onStep: (c) => { peak = Math.max(peak, c.tireSmoke); } });
  assert.ok(peak > 0.2, `${peak}`);

  const weak = start('2t-50-moped');
  weak.requestShift(1);
  peak = 0;
  drive(weak, 4, { throttle: 0.3, onStep: (c) => { peak = Math.max(peak, c.tireSmoke); } });
  assert.equal(peak, 0);
});

test('Bremsscheiben heizen sich beim Bremsen auf und kühlen wieder ab', () => {
  const physics = start('v8-crossplane');
  physics.vehicleSpeedMs = 65;
  const car = drive(physics, 3, { throttle: 0, brake: 1 });
  const hot = car.brakeTemp;
  assert.ok(hot > 250, `${hot}`);
  drive(physics, 20, { throttle: 0, car });
  assert.ok(car.brakeTemp < hot * 0.7);
});

test('Rückwärts rangieren nur aus dem Stand und im Leerlauf', () => {
  const physics = start('i4-sport');
  const car = new CarDynamics();
  const back = (seconds) => {
    for (let t = 0; t < seconds; t += DT) {
      physics.throttleInput = 0;
      physics.step(DT);
      car.update(DT, physics, { steer: 0, reverse: true });
    }
  };
  back(2);
  assert.ok(car.x > 1, 'fährt entgegen der Blickrichtung (-X)');
  assert.ok(car.reversing);
  assert.ok(car.wheelAngle < 0);
  physics.vehicleSpeedMs = 10;
  back(0.1);
  assert.ok(!car.reversing);
});

test('Zeitlupe bremst auch die Fahrt', () => {
  const run = (scale) => {
    const physics = start('i4-sport');
    physics.timeScale = scale;
    physics.vehicleSpeedMs = 20;
    return Math.hypot(drive(physics, 0.5, { throttle: 0 }).x, 0);
  };
  assert.ok(run(0.1) < run(1) * 0.2);
});

test('rückwärts nur mit laufendem Motor und gelösten Bremsen', () => {
  const moves = (change, input = {}) => {
    const physics = start('i4-sport');
    drive(physics, 0.5, { throttle: 0 });
    Object.assign(physics, { gear: 0, brakePedal: 0 }, change);
    const car = new CarDynamics();
    car.update(DT, physics, { reverse: true, ...input });
    return car.reversing;
  };
  assert.ok(moves({}));
  assert.ok(!moves({ ignitionOn: false }));
  assert.ok(!moves({ rpm: 0 }));
  assert.ok(!moves({ engineSeized: true }));
  assert.ok(!moves({ brakePedal: 1 }));
  assert.ok(!moves({}, { handbrake: true }));
});

test('Automatik schaltet auch bei Schritttempo zurück', () => {
  const physics = start('i4-sport');
  physics.gear = 4;
  physics.vehicleSpeedMs = 1.4;
  physics.throttleInput = 0.3;
  for (let i = 0; i < 90; i++) {
    physics.step(DT);
    physics.vehicleSpeedMs = 1.4;
  }
  assert.ok(physics.gear < 4, `Gang ${physics.gear}`);
});
