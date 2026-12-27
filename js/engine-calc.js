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
   * Physically smooth dual-lobe (exhaust + intake) raised-cosine valve-lift curve
   * over the 4-stroke cycle (0..720 deg), centered at ELC = 250° and ILC = 470° (LSA = 110°).
   * Eliminates the artificial V-kink at 360° overlap TDC and step discontinuities at 180°/540°.
   */
  function valveLiftAt(crankDeg, overlapLiftMm, maxLiftMm) {
    if (maxLiftMm <= 0) return 0;
    const cycle = ((crankDeg % 720) + 720) % 720;
    const lsaDeg = 110;
    const clampedOverlap = Math.max(0, Math.min(maxLiftMm * 0.95, overlapLiftMm));
    const halfDur =
      clampedOverlap > 1e-4
        ? Math.min(168, (Math.PI * lsaDeg) / (2 * Math.acos(Math.sqrt(clampedOverlap / maxLiftMm))))
        : lsaDeg;

    let lift = 0;
    const exhaustDist = Math.abs(cycle - (360 - lsaDeg));
    if (exhaustDist < halfDur) {
      const c = Math.cos((Math.PI * exhaustDist) / (2 * halfDur));
      lift = Math.max(lift, maxLiftMm * c * c);
    }
    const intakeDist = Math.abs(cycle - (360 + lsaDeg));
    if (intakeDist < halfDur) {
      const c = Math.cos((Math.PI * intakeDist) / (2 * halfDur));
      lift = Math.max(lift, maxLiftMm * c * c);
    }
    return lift;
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
    const cr = Math.max(4, Number(opts.compressionRatio ?? preset.compressionRatio) || 10);
    const ratedRpm = Math.max(500, Number(opts.ratedRpm || preset.redlineRpm) || 6500);
    const ve = Math.max(0.4, Math.min(1.35, Number(opts.ve) || (isTwoStroke ? 0.85 : isDiesel ? 0.92 : 0.94)));
    const rawOverlap = Number(opts.camOverlap !== undefined ? opts.camOverlap : preset.camOverlap);
    const camOverlap = Math.max(0, Math.min(1.0, Number.isFinite(rawOverlap) ? rawOverlap : 0.25));
    const boostBar = Math.max(0, Number(opts.boostBar !== undefined ? opts.boostBar : preset.maxBoostBar) || 0);
    const currentPowerPs = Math.max(0, Number(opts.powerPs) || 0);
    const currentPowerKw = currentPowerPs * KW_PER_PS;
    const currentTorqueNm = Math.max(0, Number(opts.torqueNm) || 0);

    // Displacement
    const boreAreaMm2 = (Math.PI / 4) * boreMm * boreMm;
    const singleCc = isRotary
      ? preset.customRotaryLiters
        ? (preset.customRotaryLiters * 1000) / cyls
        : 654 * Math.pow(boreMm / 105, 2) * (strokeMm / 60)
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

    const fuelType = (opts && opts.fuelType) || p.fuelType || 'gasoline';
    const isE85 = fuelType === 'e85';
    const isMeth = fuelType === 'methanol';
    const stoichRef = (opts && opts.stoichAfr) || (isDiesel ? 14.5 : isMeth ? 6.4 : isE85 ? 9.8 : 14.7);
    const fuelScale = isDiesel ? 1.0 : Math.max(1.0, 14.7 / Math.max(4.0, stoichRef));
    const fuelDensity = isDiesel ? FUEL_DENSITY_DIESEL : isMeth ? 0.792 : isE85 ? 0.785 : FUEL_DENSITY_GAS;
    let bsfcGPerKwh;
    if (isDiesel) {
      bsfcGPerKwh = 228 - (cr - 16.5) * 4.5 + Math.max(0, boostBar - 1.5) * 8;
      bsfcGPerKwh = Math.max(195, Math.min(290, bsfcGPerKwh));
    } else if (isTwoStroke) {
      bsfcGPerKwh = 395 - (cr - 10) * 6 + boostBar * 18;
      bsfcGPerKwh = Math.max(310, Math.min(480, bsfcGPerKwh));
    } else if (isRotary) {
      bsfcGPerKwh = 345 - (cr - 9) * 8 + boostBar * 24 + camOverlap * 30;
      bsfcGPerKwh = Math.max(295, Math.min(450, bsfcGPerKwh));
    } else {
      bsfcGPerKwh = 272 - (cr - 10) * 6.5 + (boostBar > 0.15 ? 26 + boostBar * 14 : 0) + Math.max(0, camOverlap - 0.35) * 45;
      bsfcGPerKwh = Math.max(220, Math.min(410, bsfcGPerKwh));
    }
    bsfcGPerKwh = Math.round(bsfcGPerKwh * fuelScale);

    // Thermal efficiency eta = 360000 / (BSFC [g/kWh] * LHV [MJ/kg])
    const lhvMjPerKg = isDiesel ? 42.8 : isMeth ? 19.9 : isE85 ? 29.2 : 43.5;
    const thermalEffPct = Math.max(12, Math.min(52, 360000 / (bsfcGPerKwh * lhvMjPerKg)));

    // Rough road-load consumption estimate (L/100km) with smooth monotonic interpolation across dispL
    const lerpClamped = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
    let cruiseSpeedKmh;
    let cruiseKw;
    if (dispL <= 0.25) {
      const t = (dispL - 0.05) / 0.20;
      cruiseSpeedKmh = lerpClamped(50, 70, t);
      cruiseKw = lerpClamped(2.0, 5.6, t);
    } else if (dispL <= 1.0) {
      const t = (dispL - 0.25) / 0.75;
      cruiseSpeedKmh = lerpClamped(70, 100, t);
      cruiseKw = lerpClamped(5.6, 14.8, t);
    } else {
      cruiseSpeedKmh = 100;
      cruiseKw = 11 + dispL * 3.8;
    }
    if (isDiesel) {
      cruiseKw = Math.max(1.5, cruiseKw - 1.5 * Math.min(1.0, dispL));
    }
    const partLoadFactor = isRotary ? 1.35 : isTwoStroke ? 1.28 : 1.18;
    const cruiseFuelLH = (cruiseKw * bsfcGPerKwh * partLoadFactor) / (fuelDensity * 1000);
    const estLPer100km = Math.max(1.5, Math.min(95, (cruiseFuelLH * 100) / cruiseSpeedKmh));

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
      const crCrownPenaltyMm = Math.max(-0.5, (cr - 10.0) * 0.12);
      const pocketDepthMm = 2.2 - crCrownPenaltyMm;
      const overlapLiftMm = 0.45 + camOverlap * 3.0;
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

    // Automation-inspired engineering scores: Smoothness, Reliability, Noise (dB)
    const layoutType = String(preset.type || 'inline').toLowerCase();
    let smoothnessBase = 68;
    if (isRotary) {
      smoothnessBase = cyls >= 4 ? 98 : cyls === 3 ? 96 : 92;
    } else if (layoutType === 'inline') {
      if (cyls === 1) smoothnessBase = 32;
      else if (cyls === 2) smoothnessBase = 48;
      else if (cyls === 3) smoothnessBase = 60;
      else if (cyls === 4) smoothnessBase = 68;
      else if (cyls === 5) smoothnessBase = 76;
      else smoothnessBase = 92; // I6+
    } else if (layoutType === 'boxer') {
      smoothnessBase = cyls >= 6 ? 94 : cyls >= 4 ? 86 : 62;
    } else if (layoutType === 'w' || preset.isWEngine || preset.category === 'W-Motor' || preset._uiArch === 'w') {
      smoothnessBase = cyls >= 16 ? 98 : 94;
    } else if (layoutType === 'v') {
      if (cyls <= 2) smoothnessBase = 42;
      else if (cyls <= 4) smoothnessBase = 64;
      else if (cyls === 6) smoothnessBase = Number(preset.bankAngleDeg) <= 20 ? 74 : 78;
      else if (cyls === 8) {
        const isFlatPlane = Array.isArray(preset.crankThrowsDeg) && preset.crankThrowsDeg.every((a) => a % 180 === 0);
        smoothnessBase = isFlatPlane ? 74 : 85;
      } else if (cyls === 10) smoothnessBase = 84;
      else smoothnessBase = 96; // V12+
    } else if (layoutType === 'radial') {
      smoothnessBase = cyls >= 9 ? 76 : cyls >= 7 ? 70 : 62;
    }
    const rodBonus = isRotary ? 0 : Math.max(-8, Math.min(6, (rodRatio - 1.55) * 14));
    const smoothPenalty =
      (isTwoStroke ? 12 : 0) +
      (isDiesel ? 10 : 0) +
      Math.max(0, camOverlap - 0.30) * 18;
    const smoothnessScore = Math.round(Math.max(15, Math.min(99, smoothnessBase + rodBonus - smoothPenalty)));

    let rel = 96;
    if (!isRotary) {
      if (meanPistonSpeed > 16) rel -= (meanPistonSpeed - 16) * 2.8;
      if (meanPistonSpeed > 22) rel -= (meanPistonSpeed - 22) * 2.2;
      if (maxAccelG > 2200) rel -= (maxAccelG - 2200) / 160;
      if (rodRatio < 1.5) rel -= (1.5 - rodRatio) * 35;
    } else {
      rel -= 12; // apex seal wear
    }
    if (isTwoStroke) rel -= 10;
    if (boostBar > 1.0) rel -= (boostBar - 1.0) * 12;
    if (!isDiesel && cr > 11.5) rel -= (cr - 11.5) * 3.2;
    if (isDiesel && cr > 20.5) rel -= (cr - 20.5) * 4.0;
    if (isInterference) rel -= 25;
    else if (minValveClearanceMm !== null && minValveClearanceMm < 1.0) rel -= 8;
    const reliabilityScore = Math.round(Math.max(10, Math.min(99, rel)));

    const exhaustOpenness = Math.max(
      0.15,
      Math.min(
        1.0,
        Number(
          opts.exhaustOpenness !== undefined
            ? opts.exhaustOpenness
            : preset.soundProfile && preset.soundProfile.exhaustOpenness
        ) || 0.72
      )
    );
    const rawDb =
      76 +
      exhaustOpenness * 28 +
      Math.log10(Math.max(0.05, dispL) * 4) * 5.5 +
      Math.log10(Math.max(1000, ratedRpm) / 1000) * 6.5 +
      (isRotary ? 6 : 0) +
      (isTwoStroke ? 5 : 0) +
      (isDiesel ? -2 : 0) -
      Math.min(8, boostBar * 4.2);
    const estimatedDb = Math.max(68, Math.min(138, rawDb));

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
      bsfcGPerKwh,
      thermalEffPct,
      estLPer100km,
      smoothnessScore,
      reliabilityScore,
      estimatedDb,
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
