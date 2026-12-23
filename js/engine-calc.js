(function (global) {
  'use strict';

  const EngineSim = (global.EngineSim = global.EngineSim || {});

  const KW_PER_PS = 0.73549875;
  const STD_G = 9.80665;
  const AIR_DENSITY = 1.184; // kg/m^3 at 25°C, 1013 hPa
  const FUEL_DENSITY_GAS = 0.745; // kg/L
  const FUEL_DENSITY_DIESEL = 0.835; // kg/L
  const AMBIENT_BAR = 1.013;

  /**
   * Sinusoidal valve-lift approximation over the 4-stroke cycle (0..720 deg),
   * ported from EngineCalculator-1.0.18 ValveLiftModel.
   */
  function valveLiftAt(crankDeg, overlapLiftMm, maxLiftMm) {
    const cycle = ((crankDeg % 720) + 720) % 720;
    const phi = Math.abs(cycle - 360);
    if (phi > 180) return 0;
    return overlapLiftMm + (maxLiftMm - overlapLiftMm) * Math.sin((Math.PI * phi) / 180);
  }

  /**
   * Pure slider-crank position, velocity (dx/dtheta), and acceleration (d2x/dtheta2)
   * from ParametricPiston.
   */
  function pistonAxialPos(theta, r, l) {
    const sin = Math.sin(theta);
    return r * Math.cos(theta) + Math.sqrt(Math.max(1e-6, l * l - r * r * sin * sin));
  }

  function pistonVelPerRad(theta, r, l) {
    const sin = Math.sin(theta);
    const cos = Math.cos(theta);
    const root = Math.sqrt(Math.max(1e-6, l * l - r * r * sin * sin));
    return -r * sin - (r * r * sin * cos) / root;
  }

  function pistonAccelPerRad2(theta, r, l) {
    const sin = Math.sin(theta);
    const cos = Math.cos(theta);
    const r2 = r * r;
    const l2 = l * l;
    const root = Math.sqrt(Math.max(1e-6, l2 - r2 * sin * sin));
    const cos2t = cos * cos - sin * sin;
    const sin2t = 2 * sin * cos;
    return -r * cos - (r2 * cos2t) / root - (r2 * r2 * sin2t * sin2t) / (4 * root * root * root);
  }

  /**
   * Full engineering calculation for any EngineSim preset + active tuning/hardware state.
   * Ported & adapted from EngineCalculator-1.0.18 (EngineModel/EngineCalculator.cs).
   */
  EngineSim.computeEngineAnalysis = function (preset, opts = {}) {
    const isRotary = preset.type === 'rotary';
    const isTwoStroke = Boolean(preset.isTwoStroke);
    const isDiesel = preset.fuelType === 'diesel';

    const boreMm = Math.max(10, Number(preset.boreMm) || 86);
    const strokeMm = Math.max(10, Number(preset.strokeMm) || 86);
    const rodLenMm = Math.max(strokeMm * 0.65, Number(preset.rodLengthMm) || strokeMm * 1.65);
    const cyls = Math.max(1, Number(preset.cylinders) || 4);
    const cr = Math.max(4, Number(preset.compressionRatio) || 10);
    const ratedRpm = Math.max(500, Number(opts.ratedRpm || preset.redlineRpm) || 6500);
    const ve = Math.max(0.4, Math.min(1.35, Number(opts.ve) || (isTwoStroke ? 0.85 : isDiesel ? 0.92 : 0.94)));
    const camOverlap = Math.max(0, Math.min(1.0, Number(opts.camOverlap !== undefined ? opts.camOverlap : preset.camOverlap) || 0.25));
    const boostBar = Math.max(0, Number(opts.boostBar !== undefined ? opts.boostBar : preset.maxBoostBar) || 0);
    const currentPowerPs = Math.max(0, Number(opts.powerPs) || 0);
    const currentPowerKw = currentPowerPs * KW_PER_PS;
    const currentTorqueNm = Math.max(0, Number(opts.torqueNm) || 0);

    // Displacement
    const boreAreaMm2 = (Math.PI / 4) * boreMm * boreMm;
    const singleCc = isRotary
      ? (preset.customRotaryLiters ? (preset.customRotaryLiters * 1000) / cyls : 654)
      : (boreAreaMm2 * strokeMm) / 1000;
    const totalCc = singleCc * cyls;
    const dispL = totalCc / 1000;

    // Static clearance volume inferred from CR
    const vcCc = cr > 1.05 ? singleCc / (cr - 1) : singleCc;

    // Geometry ratios
    const boreStroke = boreMm / strokeMm;
    const boreStrokeClass = isRotary
      ? 'Wankel'
      : boreStroke > 1.02
      ? 'Kurzhubig'
      : boreStroke < 0.98
      ? 'Langhubig'
      : 'Quadratisch';
    const rodRatio = rodLenMm / strokeMm;
    const rodRatioClass = isRotary
      ? 'Exzenter'
      : rodRatio < 1.5
      ? 'Kurz'
      : rodRatio > 1.75
      ? 'Lang'
      : 'Ausgewogen';

    // Slider-crank dynamics
    const r = strokeMm * 0.5;
    const l = Math.max(r + 0.5, rodLenMm);
    const lambda = r / l;
    const omega = (ratedRpm * 2 * Math.PI) / 60;
    const meanPistonSpeed = (2 * (strokeMm / 1000) * ratedRpm) / 60;

    let maxPistonSpeed = 0;
    let maxSpeedAngleDeg = 76;
    if (!isRotary) {
      for (let deg = 0; deg < 180; deg += 1.0) {
        const theta = (deg * Math.PI) / 180;
        const speed = Math.abs(omega * pistonVelPerRad(theta, r, l)) / 1000;
        if (speed > maxPistonSpeed) {
          maxPistonSpeed = speed;
          maxSpeedAngleDeg = deg;
        }
      }
    } else {
      maxPistonSpeed = meanPistonSpeed * 1.15;
    }

    const maxAccelMps2 = isRotary ? omega * omega * (r / 1000) * 0.45 : omega * omega * (r / 1000) * (1 + lambda);
    const maxAccelG = maxAccelMps2 / STD_G;
    const maxRodAngleRad = isRotary ? 0 : Math.asin(Math.min(0.99, lambda));
    const maxRodAngleDeg = (maxRodAngleRad * 180) / Math.PI;
    const sideThrustIndex = Math.tan(maxRodAngleRad);

    // Dynamic (trapped) compression ratio (DCR)
    // Estimated intake-valve-close ABDC (4-stroke) or exhaust-port-close ABDC (2-stroke)
    const closeAbdcDeg = isTwoStroke ? 72 + camOverlap * 24 : 38 + camOverlap * 48;
    let dynamicCr = cr;
    if (!isRotary && vcCc > 0) {
      const thetaClose = ((180 + closeAbdcDeg) * Math.PI) / 180;
      const xClose = pistonAxialPos(thetaClose, r, l);
      const effStrokeMm = (l + r) - xClose;
      const effVolCc = (boreAreaMm2 * Math.max(0, effStrokeMm)) / 1000;
      dynamicCr = (effVolCc + vcCc) / vcCc;
    } else if (isRotary) {
      dynamicCr = Math.max(5.5, cr * (1 - camOverlap * 0.22));
    }

    // Airflow, fuel flow & recommended injector sizing
    const intakeEventsPerMin = isTwoStroke || isRotary ? ratedRpm : ratedRpm / 2;
    const airflowM3Min = (dispL * intakeEventsPerMin * ve * (1 + boostBar * 0.82)) / 1000;
    const airflowKgH = airflowM3Min * AIR_DENSITY * 60;

    const cycleDiv = isTwoStroke || isRotary ? 600 : 1200;
    const naBmepFactor = isTwoStroke ? 9.0 : isDiesel ? 8.8 : 12.2;
    const naPowerKw = (ve * naBmepFactor * dispL * ratedRpm) / cycleDiv;
    const naPowerPs = naPowerKw / KW_PER_PS;
    const reqBoostBar =
      currentPowerKw > naPowerKw && naPowerKw > 0
        ? (currentPowerKw / naPowerKw - 1) * AMBIENT_BAR
        : 0;

    const fuelDensity = isDiesel ? FUEL_DENSITY_DIESEL : FUEL_DENSITY_GAS;
    const bsfcGPerKwh = isDiesel ? 225 : isTwoStroke ? 390 : boostBar > 0.2 ? 315 : 275;
    const refPowerKw = Math.max(currentPowerKw, naPowerKw * (1 + boostBar * 0.82));
    const fuelKgH = (refPowerKw * bsfcGPerKwh) / 1000;
    const fuelLH = fuelKgH / fuelDensity;
    const perInjCcMin = ((fuelKgH * 1000) / 60 / cyls / 0.85) / fuelDensity;

    // Valve-to-piston clearance scan (4-stroke reciprocating engines only)
    let minValveClearanceMm = null;
    let crashAngleDeg = 0;
    let isInterference = false;
    if (!isTwoStroke && !isRotary) {
      const deckPlusGasketMm = 1.15;
      const pocketDepthMm = cr > 11.5 ? 2.4 : 1.6;
      const overlapLiftMm = 0.8 + camOverlap * 3.8;
      const maxLiftMm = 8.2 + camOverlap * 4.6;
      const tdc = l + r;
      let minC = Infinity;
      let minA = 0;
      for (let ang = 0; ang <= 720; ang += 2) {
        const theta = (ang * Math.PI) / 180;
        const pDrop = tdc - pistonAxialPos(theta, r, l);
        const lift = valveLiftAt(ang, overlapLiftMm, maxLiftMm);
        const c = deckPlusGasketMm + pocketDepthMm + pDrop - lift;
        if (c < minC) {
          minC = c;
          minA = ang;
        }
      }
      minValveClearanceMm = minC;
      crashAngleDeg = minA;
      isInterference = minC < 0;
    }

    // Specific performance values
    const psPerL = dispL > 0 ? currentPowerPs / dispL : 0;
    const kwPerL = dispL > 0 ? currentPowerKw / dispL : 0;
    const nmPerL = dispL > 0 ? currentTorqueNm / dispL : 0;

    // Severity-ordered engineering warnings (Kritisch > Warnung > Info)
    const warnings = [];
    if (isInterference && minValveClearanceMm !== null) {
      warnings.push({
        severity: 'Kritisch',
        text: `Ventil-/Kolben-Kollision (~${Math.abs(minValveClearanceMm).toFixed(2)} mm bei ${crashAngleDeg}° KW)`
      });
    } else if (minValveClearanceMm !== null && minValveClearanceMm < 1.0) {
      warnings.push({
        severity: 'Warnung',
        text: `Knapper Ventil-Freigang (${minValveClearanceMm.toFixed(2)} mm bei ${crashAngleDeg}° KW)`
      });
    }
    if (!isRotary && rodRatio < 1.4) {
      warnings.push({
        severity: 'Kritisch',
        text: `Pleuelverhältnis sehr niedrig (${rodRatio.toFixed(2)}) – hohe Seitenkräfte!`
      });
    } else if (!isRotary && rodRatio < 1.5) {
      warnings.push({
        severity: 'Warnung',
        text: `Pleuelverhältnis kurz (${rodRatio.toFixed(2)}) – ideal ~1,55–1,75`
      });
    }
    if (!isRotary && meanPistonSpeed > 25.0) {
      warnings.push({
        severity: 'Kritisch',
        text: `Mittl. Kolbengeschw. ${meanPistonSpeed.toFixed(1)} m/s über Dauerhaltbarkeitsgrenze (>25 m/s)`
      });
    } else if (!isRotary && meanPistonSpeed > 20.0) {
      warnings.push({
        severity: 'Warnung',
        text: `Mittl. Kolbengeschw. ${meanPistonSpeed.toFixed(1)} m/s im Rennbereich (>20 m/s)`
      });
    }
    if (!isRotary && maxAccelMps2 > 30000) {
      warnings.push({
        severity: 'Warnung',
        text: `Hohe Kolbenbeschleunigung (${Math.round(maxAccelG)} g) – große Massenkräfte`
      });
    }
    if (cr > 13.5 && !isDiesel) {
      warnings.push({
        severity: 'Info',
        text: `Hohe Verdichtung (ε ${cr.toFixed(1)}:1) – hohe Klopfgefahr auf Pump-Benzin`
      });
    }

    const sevRank = { Kritisch: 3, Warnung: 2, Info: 1 };
    warnings.sort((a, b) => (sevRank[b.severity] || 0) - (sevRank[a.severity] || 0));

    return {
      singleCc,
      totalCc,
      dispL,
      boreStroke,
      boreStrokeClass,
      rodRatio,
      rodRatioClass,
      meanPistonSpeed,
      maxPistonSpeed,
      maxSpeedAngleDeg,
      maxAccelMps2,
      maxAccelG,
      maxRodAngleDeg,
      sideThrustIndex,
      dynamicCr,
      closeAbdcDeg,
      airflowM3Min,
      airflowKgH,
      naPowerPs,
      reqBoostBar,
      fuelKgH,
      fuelLH,
      perInjCcMin,
      minValveClearanceMm,
      crashAngleDeg,
      isInterference,
      psPerL,
      kwPerL,
      nmPerL,
      warnings
    };
  };

  /**
   * Samples piston travel (mm), velocity (m/s), and acceleration (m/s^2)
   * over one full cycle (720° 4-stroke, 360° 2-stroke/rotary).
   */
  EngineSim.samplePistonKinematics = function (preset, rpm, stepDeg = 6) {
    const strokeMm = Math.max(10, Number(preset.strokeMm) || 86);
    const r = strokeMm * 0.5;
    const l = Math.max(r + 0.5, Number(preset.rodLengthMm) || strokeMm * 1.65);
    const omega = (Math.max(100, rpm) * 2 * Math.PI) / 60;
    const tdc = l + r;
    const cycleEnd = preset.isTwoStroke || preset.type === 'rotary' ? 360 : 720;

    const samples = [];
    for (let deg = 0; deg <= cycleEnd; deg += stepDeg) {
      const theta = (deg * Math.PI) / 180;
      samples.push({
        angleDeg: deg,
        posMm: tdc - pistonAxialPos(theta, r, l),
        velMps: (-omega * pistonVelPerRad(theta, r, l)) / 1000,
        accMps2: (-omega * omega * pistonAccelPerRad2(theta, r, l)) / 1000
      });
    }
    return samples;
  };
})(window);
