// Hochdetaillierte prozedurale 3D-Motormodelle in Blender-GLB-Qualität für Motorenbauer-Entwürfe und eigene Motoren.
// Folgt exakt der Konvention, Materialpalette & Geometrie-Qualität der 63 GLB-Detailmodelle:
//   - root.rotation.x = -Math.PI / 2 (Modellraum: -X vorne, +X Schwungrad, +Z oben, -Y Ansaugseite bei Reihe, +Y Abgasseite)
//   - identische partId-Namen & Materialnamen, damit OPTION_TINTS, bolt-ons*.js und EngineModel.pose() nahtlos greifen.
import * as THREE from '../vendor/three/three.module.min.js';
import {
  RAD, TAU, AXIS_X, AXIS_Y, AXIS_Z,
  merge, makeMats, addPart, sliderCrank, extrudeYZ, makeRoundedRectShape, makeHollowCylinderGeo,
  makeSpokedSprocketGeo, makeRollerChainGeo, makeHelicalSpringGeo, makePistonGeo, makeConrodParts,
  makeCrankWebGeo, makeValveGeo, makeCamshaftGeo, makeCamCapGeo, makePleatedFilterParts,
  addAccessoryDrive, addFlywheelClutchStarter, addForcedInduction, makeImpellerGeo,
  makeClosedPipeGeo, addVerticalDownpipeCat, makeFlangedExhaustHeaderGeo
} from './custom-engine-parts.js?v=20270102e';

// Gemeinsames Zündkerzen- & COP-Zündspulen-Set (Otto) oder Diesel-Injektor
function addIgnitionOrInjector(root, M, { idx, pos, quat, explode, k, isDiesel, isTwoStroke = false, coverTopZ = null }) {
  if (isDiesel) {
    const bodyH = coverTopZ !== null ? Math.max(0.055 * k, coverTopZ + 0.012 * k) : 0.068 * k;
    const body = new THREE.CylinderGeometry(0.0085 * k, 0.0068 * k, bodyH, 12).rotateX(Math.PI / 2);
    body.translate(0, 0, bodyH * 0.5);
    const nut = new THREE.CylinderGeometry(0.011 * k, 0.011 * k, 0.012 * k, 6).rotateX(Math.PI / 2);
    nut.translate(0, 0, 0.020 * k);
    const top = new THREE.CylinderGeometry(0.0095 * k, 0.0085 * k, 0.022 * k, 12).rotateX(Math.PI / 2);
    top.translate(0, 0, bodyH + 0.008 * k);
    addPart(root, merge([body, nut, top]), M.stahl_dunkel, {
      partId: `fuel_injector_${idx}`,
      label: `Diesel-Injektor ${idx}`,
      group: 'Kraftstoff',
      workshopGroup: 'fuel',
      pos,
      quat,
      explode
    });
    return;
  }

  // Zündkerze (Sechskant-Stahl + weißer gerippter Keramik-Isolator)
  const hex = new THREE.CylinderGeometry(0.009 * k, 0.009 * k, 0.012 * k, 6).rotateX(Math.PI / 2);
  hex.translate(0, 0, 0.008 * k);
  const thr = new THREE.CylinderGeometry(0.0068 * k, 0.0068 * k, 0.012 * k, 12).rotateX(Math.PI / 2);
  thr.translate(0, 0, 0.001 * k);
  addPart(root, merge([hex, thr]), M.stahl, {
    partId: `spark_plug_body_${idx}`,
    label: `Zündkerze ${idx}`,
    group: 'Zündung',
    workshopGroup: 'ignition',
    pos,
    quat,
    explode
  });
  const insParts = [];
  insParts.push(new THREE.CylinderGeometry(0.0052 * k, 0.0060 * k, 0.028 * k, 12).rotateX(Math.PI / 2));
  for (let r = 0; r < 3; r++) {
    const rib = new THREE.TorusGeometry(0.0056 * k, 0.0009 * k, 6, 12);
    rib.translate(0, 0, -0.004 * k + r * 0.0055 * k);
    insParts.push(rib);
  }
  const insGeo = merge(insParts);
  insGeo.translate(0, 0, 0.026 * k);
  addPart(root, insGeo, M.keramik, {
    partId: `spark_plug_insulator_${idx}`,
    label: `Zündkerzen-Isolator ${idx}`,
    group: 'Zündung',
    workshopGroup: 'ignition',
    pos,
    quat,
    explode
  });

  if (isTwoStroke) {
    // Gewinkelter schwarzer Kerzenstecker (2-Takt)
    const capStem = new THREE.CylinderGeometry(0.0072 * k, 0.0068 * k, 0.022 * k, 12).rotateX(Math.PI / 2);
    capStem.translate(0, 0, 0.044 * k);
    const capElbow = new THREE.CylinderGeometry(0.0060 * k, 0.0060 * k, 0.020 * k, 10);
    capElbow.translate(0, -0.009 * k, 0.052 * k);
    addPart(root, merge([capStem, capElbow]), M.gummi, {
      partId: `spark_plug_cap_${idx}`,
      label: `Kerzenstecker ${idx}`,
      group: 'Zündung',
      workshopGroup: 'ignition',
      pos,
      quat,
      explode
    });
  } else {
    // Flache schwarze Quadrat-COP-Einzelzündspule bündig auf dem Ventildeckel!
    const topZ = coverTopZ !== null ? coverTopZ : 0.106 * k;
    const shaftBot = 0.030 * k;
    const shaftLen = Math.max(0.024 * k, topZ - shaftBot);
    const shaft = new THREE.CylinderGeometry(0.0090 * k, 0.0076 * k, shaftLen, 14).rotateX(Math.PI / 2);
    shaft.translate(0, 0, shaftBot + shaftLen * 0.5);
    const cap = new THREE.BoxGeometry(0.032 * k, 0.032 * k, 0.015 * k);
    cap.translate(0, 0, topZ + 0.005 * k);
    const plug = new THREE.BoxGeometry(0.016 * k, 0.020 * k, 0.011 * k);
    plug.translate(0, 0.022 * k, topZ + 0.005 * k);
    addPart(root, merge([shaft, cap, plug]), M.kunststoff, {
      partId: `ignition_coil_${idx}`,
      label: `Einzelzündspule ${idx}`,
      group: 'Zündung',
      workshopGroup: 'ignition',
      pos,
      quat,
      explode
    });
  }
}

// Skulptierter 4-Takt-Motorblock (Inline / V / W / Boxer) im exakten i4-sport.glb-YZ-Profil
function buildBlockShape(isBoxer, isMultiBank, halfBankRad, deckDist, boreR, rM, k) {
  const s = new THREE.Shape();
  const skirtBot = -rM * 1.40;
  const skirtW = Math.max(boreR * 2.18, rM * 2.28);

  if (isBoxer) {
    const halfH = boreR * 2.20;
    const halfW = deckDist;
    s.moveTo(-halfW, -halfH);
    s.lineTo(halfW, -halfH);
    s.lineTo(halfW, halfH);
    s.lineTo(-halfW, halfH);
    s.closePath();
    return s;
  }

  if (isMultiBank) {
    // Echtes V-Profil entlang ±halfBankRad: breiter Ölwannen-Flansch, schmale Bank-Decks, klares V-Tal
    const bankW = boreR * 1.53;
    const sinB = Math.sin(halfBankRad);
    const cosB = Math.cos(halfBankRad);
    const topOutL = [-sinB * deckDist - cosB * bankW, cosB * deckDist - sinB * bankW];
    const topInL = [-sinB * deckDist + cosB * bankW, cosB * deckDist + sinB * bankW];
    const topInR = [sinB * deckDist - cosB * bankW, cosB * deckDist + sinB * bankW];
    const topOutR = [sinB * deckDist + cosB * bankW, cosB * deckDist - sinB * bankW];
    const valleyZ = Math.max(rM * 1.35, deckDist * cosB * 0.42);

    s.moveTo(-skirtW, skirtBot);
    s.lineTo(skirtW, skirtBot);
    s.lineTo(skirtW * 1.03, skirtBot + 0.016 * k);
    s.lineTo(skirtW * 0.96, rM * 0.56);
    s.lineTo(topOutR[0], topOutR[1]);
    if (topInL[0] < 0 && topInR[0] > 0) {
      s.lineTo(topInR[0], topInR[1]);
      s.lineTo(0, valleyZ);
      s.lineTo(topInL[0], topInL[1]);
    }
    s.lineTo(topOutL[0], topOutL[1]);
    s.lineTo(-skirtW * 0.96, rM * 0.56);
    s.lineTo(-skirtW * 1.03, skirtBot + 0.016 * k);
    s.closePath();
    return s;
  }

  // Exaktes i4-sport.glb-Profil:
  //   z=-0.060..+0.031: breites Kurbelgehäuse (±0.098m)
  //   z=+0.031..+0.080: weicher Einzug auf schmalen Wassermantel (±0.066m)
  //   z=+0.080..+0.218: senkrechte taillierte Zylinderwand (±0.066m)
  const deckW = boreR * 1.53;
  const waistW = boreR * 1.46;
  const skirtTopZ = rM * 0.72;
  const jacketBotZ = Math.max(skirtTopZ + 0.025 * k, deckDist * 0.36);
  s.moveTo(-skirtW, skirtBot);
  s.lineTo(skirtW, skirtBot);
  s.lineTo(skirtW, skirtTopZ);
  s.quadraticCurveTo(skirtW * 0.95, jacketBotZ * 0.85, deckW, jacketBotZ);
  s.lineTo(waistW, deckDist * 0.62);
  s.lineTo(deckW, deckDist - 0.010 * k);
  s.lineTo(deckW, deckDist);
  s.lineTo(-deckW, deckDist);
  s.lineTo(-deckW, deckDist - 0.010 * k);
  s.lineTo(-waistW, deckDist * 0.62);
  s.lineTo(-deckW, jacketBotZ);
  s.quadraticCurveTo(-skirtW * 0.95, jacketBotZ * 0.85, -skirtW, skirtTopZ);
  s.closePath();
  return s;
}

// Zweistufige 4-Takt-Ölwanne exakt nach i4-sport.glb (flacher Oberteil + tiefer hinterer Ölsumpf)
function buildOilPanGeo(blockLen, width, panH, topZ, k) {
  const upperH = Math.min(panH * 0.44, 0.040 * k);
  const sumpH = Math.max(0.022 * k, panH - upperH);
  const upperS = new THREE.Shape();
  const hw = width * 0.5;
  const upperBotW = hw * 0.86;
  upperS.moveTo(-hw, 0);
  upperS.lineTo(hw, 0);
  upperS.lineTo(hw, -upperH * 0.38);
  upperS.lineTo(upperBotW, -upperH);
  upperS.lineTo(-upperBotW, -upperH);
  upperS.lineTo(-hw, -upperH * 0.38);
  upperS.closePath();
  const upper = extrudeYZ(upperS, blockLen * 0.99, 0, 0.0018 * k, 1, 6);
  upper.translate(0, 0, topZ);

  const sumpW = width * 0.78;
  const sumpL = blockLen * 0.46;
  const sumpS = new THREE.Shape();
  const shw = sumpW * 0.5;
  sumpS.moveTo(-shw, 0);
  sumpS.lineTo(shw, 0);
  sumpS.lineTo(shw * 0.90, -sumpH * 0.86);
  sumpS.quadraticCurveTo(shw * 0.86, -sumpH, shw * 0.68, -sumpH);
  sumpS.lineTo(-shw * 0.68, -sumpH);
  sumpS.quadraticCurveTo(-shw * 0.86, -sumpH, -shw * 0.90, -sumpH * 0.86);
  sumpS.closePath();
  const sump = extrudeYZ(sumpS, sumpL, blockLen * 0.24, 0.0018 * k, 1, 6);
  sump.translate(0, 0, topZ - upperH + 0.002 * k);

  const drainPlug = new THREE.CylinderGeometry(0.009 * k, 0.009 * k, 0.010 * k, 6).rotateZ(Math.PI / 2);
  drainPlug.translate(blockLen * 0.47 + 0.003 * k, 0, topZ - upperH - sumpH * 0.65);

  const geos = [upper, sump, drainPlug];
  for (let ri = -1; ri <= 1; ri++) {
    const rib = new THREE.BoxGeometry(sumpL * 0.86, 0.006 * k, 0.005 * k);
    rib.translate(blockLen * 0.24, ri * shw * 0.48, topZ - upperH - sumpH - 0.0015 * k);
    geos.push(rib);
  }
  return merge(geos);
}

// Skulptierter Doppel-Nockenwellen-Ventildeckel exakt nach i4-sport.glb:
// zwei ausgeprägte gerundete Nockenwellendome über ±camOffY + vertieftes mittleres Zündkerzental
function buildValveCoverGeo(headLen, headW, coverH, k, camOffY = null) {
  const hw = headW * 0.5;
  const domeY = camOffY !== null ? Math.min(hw * 0.68, camOffY) : hw * 0.58;
  const valleyHalf = hw * 0.28;
  const valleyFloor = coverH * 0.55;
  const flangeH = coverH * 0.28;
  const s = new THREE.Shape();
  s.moveTo(-hw, 0);
  s.lineTo(hw, 0);
  s.lineTo(hw, flangeH);
  s.quadraticCurveTo(hw * 0.96, coverH, domeY, coverH);
  s.quadraticCurveTo(valleyHalf + (domeY - valleyHalf) * 0.35, coverH, valleyHalf, valleyFloor + (coverH - valleyFloor) * 0.45);
  s.lineTo(valleyHalf * 0.82, valleyFloor);
  s.lineTo(-valleyHalf * 0.82, valleyFloor);
  s.lineTo(-valleyHalf, valleyFloor + (coverH - valleyFloor) * 0.45);
  s.quadraticCurveTo(-(valleyHalf + (domeY - valleyHalf) * 0.35), coverH, -domeY, coverH);
  s.quadraticCurveTo(-hw * 0.96, coverH, -hw, flangeH);
  s.closePath();
  return extrudeYZ(s, headLen * 0.99, 0, 0.002 * k, 2, 10);
}

// =========================================================================
// REIHEN-, V-, W- UND BOXER-MOTOREN (2-Takt & 4-Takt, Otto & Diesel)
// =========================================================================
function buildReciprocatingCustom(root, M, preset, parts) {
  const isTwoStroke = Boolean(preset.isTwoStroke);
  const isDiesel = preset.fuelType === 'diesel';
  const isW = Boolean(preset.isWEngine || preset.category === 'W-Motor' || preset._uiArch === 'w');
  const isV = preset.type === 'v';
  const isBoxer = preset.type === 'boxer';
  const isMultiBank = isV || isBoxer || isW;
  const cylCount = Math.max(1, Math.min(24, Math.round(preset.cylinders || 4)));
  const boreMm = Math.max(10, Number(preset.boreMm) || 86);
  const strokeMm = Math.max(5, Number(preset.strokeMm) || 86);
  const rMm = strokeMm * 0.5;
  const rodMm = Math.max(rMm * 1.4, Number(preset.rodLengthMm) || 144);
  const boreR = boreMm * 0.0005;
  const rM = rMm * 0.001;
  const rodM = rodMm * 0.001;
  const compH = Math.max(0.010, boreR * 0.58);
  const skirtH = Math.max(0.014, boreR * 0.72);
  const deckDist = rM + rodM + compH + 0.006;
  const cycle = isTwoStroke ? 360 : 720;
  const bankAngleDeg = isBoxer ? 180 : Math.max(12, Math.min(180, preset.bankAngleDeg || 90));
  const halfBankRad = (bankAngleDeg * 0.5) * RAD;
  const spacing = isTwoStroke ? boreR * 2.58 : boreR * 2.19;
  const k = THREE.MathUtils.clamp((boreR * 2) / 0.086, 0.52, 1.65);

  const isTurbo = (parts && parts.turboCharger !== undefined)
    ? parts.turboCharger !== 'tc_none'
    : preset.aspiration === 'turbo';
  const isSuper = (parts && parts.superCharger !== undefined)
    ? parts.superCharger !== 'sc_none'
    : preset.aspiration === 'supercharger';
  const isTwin = (isMultiBank && isTurbo) || Boolean(parts && /twin|quad|compound|triple/.test(parts.turboCharger || ''));
  const isQuad = Boolean(parts && /quad/.test(parts.turboCharger || '')) || (preset.aspiration === 'turbo' && /quad/i.test(preset.id || preset.name || ''));

  const bankOf = [];
  const perBank = isMultiBank ? Math.ceil(cylCount / 2) : cylCount;
  for (let i = 0; i < cylCount; i++) {
    if (!isMultiBank) bankOf.push(0);
    else if (Array.isArray(preset.bankIndices) && preset.bankIndices[i] !== undefined) bankOf.push(preset.bankIndices[i] ? 1 : 0);
    else bankOf.push(i < perBank ? 0 : 1);
  }
  const bankPosCounter = [0, 0];
  const cylCoords = [];
  const metaCyl = [];
  let minX = Infinity, maxX = -Infinity;

  for (let i = 0; i < cylCount; i++) {
    const bankIdx = bankOf[i];
    const bankPosIdx = isMultiBank ? bankPosCounter[bankIdx]++ : i;
    const bankMax = isMultiBank ? Math.max(bankOf.filter((b) => b === 0).length, bankOf.filter((b) => b === 1).length, 1) : cylCount;
    const totalLen = (bankMax - 1) * spacing;
    const x = bankPosIdx * spacing - totalLen * 0.5 + (isMultiBank && bankIdx === 1 ? spacing * 0.14 : 0);
    let b = 0;
    let y0Mm = 0;
    if (isW) {
      const sub = bankPosIdx % 2 === 0 ? -0.14 : 0.14;
      b = (bankIdx === 0 ? -halfBankRad : halfBankRad) + sub;
      y0Mm = 0;
    } else if (isV || isBoxer) {
      b = bankIdx === 0 ? -halfBankRad : halfBankRad;
    }
    const fire = Array.isArray(preset.firingOffsetsDeg) && preset.firingOffsetsDeg[i] !== undefined
      ? preset.firingOffsetsDeg[i]
      : (i * cycle) / cylCount;
    const T = ((-fire * RAD) % TAU + TAU) % TAU;
    const c = { T, b, y0: y0Mm, r: rMm, L: rodMm, fire };
    metaCyl.push(c);
    cylCoords.push({ i, x, b, bankIdx, bankPosIdx, c });
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
  }

  root.userData.meta = { cycle, cyl: metaCyl };

  const frontX = minX - boreR * 1.48;
  const rearX = maxX + boreR * 1.48;
  const blockLen = (maxX - minX) + boreR * 2.74;
  const blockCenterX = (minX + maxX) * 0.5;
  const mainR = Math.max(0.011, boreR * 0.50);

  // 1. Skulptierte Kurbelwelle mit abgefasten Tropfen-Gegengewichten + Hauptlagerdeckel
  const accX4T = frontX - (isMultiBank ? 0.064 : 0.052) * k;
  const crankFrontX = isTwoStroke ? (frontX - 0.01 * k) : (isSuper ? (accX4T - 0.022 * k) : (accX4T - 0.008 * k));
  const crankRearX = rearX + 0.01 * k;
  const crankGeos = [];
  const crankBar = new THREE.CylinderGeometry(mainR * 0.72, mainR * 0.72, (crankRearX - crankFrontX), 18).rotateZ(Math.PI / 2);
  crankBar.translate((crankFrontX + crankRearX) * 0.5, 0, 0);
  crankGeos.push(crankBar);

  for (const { x, b, c } of cylCoords) {
    const pinAng = c.T + b;
    const pinY = Math.sin(pinAng) * rM;
    const pinZ = Math.cos(pinAng) * rM;
    const pin = new THREE.CylinderGeometry(mainR * 0.66, mainR * 0.66, boreR * 0.44, 16).rotateZ(Math.PI / 2);
    pin.translate(x, pinY, pinZ);
    crankGeos.push(pin);

    for (const sgn of [-1, 1]) {
      const web = makeCrankWebGeo(rM, mainR * 0.78, Math.max(0.008, boreR * 0.21));
      web.rotateX(-pinAng);
      web.translate(x + sgn * boreR * 0.30, 0, 0);
      crankGeos.push(web);
    }
  }
  addPart(root, merge(crankGeos), M.stahl, {
    partId: 'crankshaft',
    label: 'Kurbelwelle & Gegengewichte',
    group: 'Kurbeltrieb',
    explode: [0, 0, -0.09],
    k: { t: 'rot', r: 1 }
  });

  // 2. Motorblock & Ölwanne (bzw. konturiertes, lückenlos abgedichtetes 2T-Kurbelgehäuse)
  let blockBottomZ = -rM * 1.48 - Math.max(0.055, rM * 1.45);
  let blockWidth = boreR * 2.75;
  const twoStrokeCaseR = Math.max(rM * 1.48 + 0.018 * k, boreR * 1.24);

  if (isTwoStroke) {
    const caseR = twoStrokeCaseR;
    const caseShape = new THREE.Shape();
    if (!isMultiBank) {
      // Skulptiertes Reihen-2-Takt-Kurbelgehäuse: runde Kurbelkammer, seitliche Trennflansche & breites Zylinderdeck
      const deckHW = Math.max(caseR * 0.94, boreR * 1.22);
      const flangeY = caseR + 0.010 * k;
      caseShape.moveTo(-deckHW, caseR * 0.96);
      caseShape.lineTo(deckHW, caseR * 0.96);
      caseShape.lineTo(caseR * 0.98, caseR * 0.20);
      caseShape.lineTo(flangeY, caseR * 0.14);
      caseShape.lineTo(flangeY, -caseR * 0.14);
      caseShape.lineTo(caseR * 0.98, -caseR * 0.20);
      caseShape.absarc(0, 0, caseR, -0.20, -Math.PI + 0.20, true);
      caseShape.lineTo(-flangeY, -caseR * 0.14);
      caseShape.lineTo(-flangeY, caseR * 0.14);
      caseShape.lineTo(-caseR * 0.98, caseR * 0.20);
      caseShape.closePath();
    } else {
      // Multi-Bank 2T (V & Boxer): volles rundes Kurbelgehäuse für lückenlose Zylinderaufnahmen
      caseShape.absarc(0, 0, caseR, 0, TAU, false);
    }
    const caseHalfL = blockLen * 0.5;
    const buildCaseHalf = (xMid) => {
      const base = extrudeYZ(caseShape, caseHalfL, xMid, 0.0025 * k, 2, 20);
      const geos = [base];
      if (!isMultiBank) {
        // Untere Befestigungsstege + Trennflansch-Schraubenaugen
        for (const sgn of [-1, 1]) {
          const lug = new THREE.BoxGeometry(caseHalfL * 0.94, 0.009 * k, 0.012 * k);
          lug.translate(xMid, sgn * (caseR + 0.006 * k), 0);
          geos.push(lug);
          for (let bi = -1; bi <= 1; bi += 2) {
            const bolt = new THREE.CylinderGeometry(0.0038 * k, 0.0038 * k, 0.012 * k, 6).rotateX(Math.PI / 2);
            bolt.translate(xMid + bi * caseHalfL * 0.28, sgn * (caseR + 0.008 * k), 0.008 * k);
            geos.push(bolt);
          }
        }
      } else {
        // Plane, gefräste Zylinder-Aufnahmeplattformen je Bank (±halfBankRad)
        for (const bAng of [-halfBankRad, halfBankRad]) {
          const qB = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -bAng);
          const boss = new THREE.BoxGeometry(caseHalfL * 0.98, boreR * 2.42, caseR * 0.34);
          boss.applyQuaternion(qB);
          boss.translate(xMid, Math.sin(bAng) * caseR * 0.88, Math.cos(bAng) * caseR * 0.88);
          geos.push(boss);
        }
      }
      return merge(geos);
    };
    addPart(root, buildCaseHalf(blockCenterX - caseHalfL * 0.5), M.alu_guss, {
      partId: 'crankcase_left',
      label: 'Kurbelgehäuse vorn (2-Takt)',
      group: 'Block',
      housing: true,
      explode: [-0.05, 0, -0.04]
    });
    addPart(root, buildCaseHalf(blockCenterX + caseHalfL * 0.5), M.alu_guss, {
      partId: 'crankcase_right',
      label: 'Kurbelgehäuse hinten (2-Takt)',
      group: 'Block',
      housing: true,
      explode: [0.05, 0, -0.04]
    });
    blockBottomZ = -caseR;
    blockWidth = caseR * 2.0;

    // Kugellager links & rechts im Kurbelgehäuse
    for (const [idx, bx] of [[1, minX - boreR * 1.05], [2, maxX + boreR * 1.05]]) {
      addPart(root, new THREE.TorusGeometry(mainR * 1.25, mainR * 0.24, 8, 22).rotateY(Math.PI / 2), M.stahl, {
        partId: `main_bearing_outer_${idx}`,
        label: `Kurbelwellenlager ${idx}`,
        group: 'Block',
        pos: [bx, 0, 0],
        explode: [idx === 1 ? -0.06 : 0.06, 0, -0.04]
      });
    }
  } else {
    const blkShape = buildBlockShape(isBoxer, isMultiBank, halfBankRad, deckDist, boreR, rM, k);
    const blkBase = extrudeYZ(blkShape, blockLen, blockCenterX, 0.002 * k, 1, 8);
    const blkGeos = [blkBase];
    blockWidth = isBoxer
      ? deckDist * 2.0
      : Math.max(boreR * 2.18, rM * 2.28) * 2.0;

    // Gussstruktur am Block (damit auch Solid / Transparent=AUS plastisch aussieht!):
    if (!isBoxer) {
      const sideYBase = Math.max(boreR * 2.18, rM * 2.28);
      // 1. Ölwannen-Montageflansch mit Schraubenaugen
      for (const sgn of [-1, 1]) {
        const flange = new THREE.BoxGeometry(blockLen * 1.01, 0.011 * k, 0.010 * k);
        flange.translate(blockCenterX, sgn * (sideYBase + 0.001 * k), -rM * 1.36);
        blkGeos.push(flange);
      }
      // 2. Vertikale Versteifungsrippen zwischen allen Zylindern + runde Froststopfen
      const wallXList = cylCoords.filter((cc) => !isMultiBank || cc.bankIdx === 0);
      wallXList.forEach((cc, cIdx) => {
        for (const sgn of [-1, 1]) {
          // Froststopfen (Core Plug) auf Höhe Wassermantel (sauber an der schmalen Wand ±1.53*boreR!)
          if (!isMultiBank) {
            const plug = new THREE.CylinderGeometry(boreR * 0.34, boreR * 0.34, 0.010 * k, 14);
            plug.translate(cc.x, sgn * (boreR * 1.50), deckDist * 0.68);
            blkGeos.push(plug);
          }
          // Vertikale Gussrippe am unteren Block zwischen den Zylindern
          if (cIdx < wallXList.length - 1) {
            const nextX = wallXList[cIdx + 1].x;
            const rib = new THREE.BoxGeometry(0.010 * k, 0.012 * k, Math.max(0.045, rM * 1.5));
            rib.translate((cc.x + nextX) * 0.5, sgn * (sideYBase * 0.96), -rM * 0.35);
            blkGeos.push(rib);
          }
        }
      });
    }

    addPart(root, merge(blkGeos), isDiesel ? M.grauguss : M.alu_guss, {
      partId: 'engine_block',
      label: 'Motorblock',
      group: 'Block',
      housing: true,
      explode: [0, 0, -0.03]
    });
    const panH = isBoxer ? Math.max(0.056, rM * 1.42) : Math.max(0.096, rM * 2.25);
    const panTopZ = isBoxer ? -boreR * 2.20 : -rM * 1.40;
    addPart(root, buildOilPanGeo(blockLen, blockWidth, panH, panTopZ, k), M.stahl_dunkel, {
      partId: 'oil_pan',
      label: 'Ölwanne',
      group: 'Schmierung',
      workshopGroup: 'coolingOil',
      housing: true,
      pos: [blockCenterX, 0, 0],
      explode: [0, 0, -0.18]
    });
    blockBottomZ = panTopZ - panH;

    // Hauptlagerdeckel & Lagerschalen sichtbar durch den transparenten Block!
    const mainXs = isMultiBank
      ? Array.from({ length: Math.ceil(cylCount / 2) + 1 }, (_, idx) => minX - boreR * 1.05 + idx * spacing)
      : Array.from({ length: cylCount + 1 }, (_, idx) => minX - boreR * 1.05 + idx * spacing);
    mainXs.forEach((mx, idx) => {
      const cap = new THREE.BoxGeometry(boreR * 0.28, boreR * 1.95, mainR * 1.85);
      cap.translate(mx, 0, -mainR * 0.92);
      addPart(root, cap, M.grauguss, {
        partId: `main_bearing_cap_${idx + 1}`,
        label: `Hauptlagerdeckel ${idx + 1}`,
        group: 'Block',
        explode: [0, 0, -0.12]
      });
      const brg = makeHollowCylinderGeo(mainR * 0.88, mainR * 0.72, boreR * 0.26, 16);
      brg.rotateY(Math.PI / 2);
      brg.translate(mx, 0, 0);
      addPart(root, brg, M.messing, {
        partId: `main_bearing_${idx + 1}`,
        label: `Hauptlagerschale ${idx + 1}`,
        group: 'Block',
        explode: [0, 0, -0.10]
      });
    });

    // Ölpumpe & roter Ölfilter
    addPart(root, new THREE.BoxGeometry(0.055 * k, 0.064 * k, 0.042 * k), M.alu_guss, {
      partId: 'oil_pump',
      label: 'Ölpumpe',
      group: 'Schmierung',
      workshopGroup: 'coolingOil',
      pos: [blockCenterX + blockLen * 0.28, 0, panTopZ - panH * 0.25],
      explode: [0, 0, -0.16]
    });
    addPart(root, new THREE.CylinderGeometry(0.032 * k, 0.032 * k, 0.072 * k, 18).rotateX(Math.PI / 2), M.rot, {
      partId: 'oil_filter',
      label: 'Ölfilter',
      group: 'Schmierung',
      workshopGroup: 'coolingOil',
      pos: isBoxer
        ? [blockCenterX + blockLen * 0.22, 0, panTopZ - panH - 0.028 * k]
        : [blockCenterX + blockLen * 0.26, -blockWidth * 0.56, panTopZ - panH * 0.15],
      explode: isBoxer ? [0, 0, -0.14] : [0, -0.10, -0.06]
    });
  }

  // 3. Laufbuchsen/2T-Zylinder, Kolben, H-Pleuel, Ventile, Federn, Tassenstößel, Kerzen/Injektoren
  const maxHeadW = isBoxer
    ? boreR * 3.95
    : isMultiBank
      ? Math.max(boreR * 2.2, (deckDist * Math.sin(halfBankRad) * 2 - 0.016 * k) / Math.max(0.25, Math.cos(halfBankRad)))
      : boreR * 3.95;
  const headW4T = isMultiBank ? Math.min(boreR * (isW ? 4.45 : 3.95), maxHeadW + (isW ? deckDist * Math.sin(0.14) * 1.4 : 0)) : boreR * 3.95;
  const headH4T = boreR * 2.86;
  const camZ4T = deckDist + headH4T;
  const camOffY4T = Math.min(headW4T * 0.30, boreR * 1.19);
  const sprR4T = Math.min(camOffY4T * 0.94, boreR * 1.12);
  const coverH4T = boreR * 1.05;
  const coverTopOffset = (camZ4T + coverH4T * 0.78) - (deckDist + boreR * 0.25);

  const pistonGeoShared = makePistonGeo(boreR, compH, skirtH, isDiesel);
  const valveInGeo = makeValveGeo(boreR * 0.27, headH4T * 0.72);
  const valveExGeo = makeValveGeo(boreR * 0.23, headH4T * 0.72);
  const springGeo = makeHelicalSpringGeo(boreR * 0.17, headH4T * 0.38, 4.5, Math.max(0.0014, boreR * 0.038), 30, 1);
  const retainerGeo = new THREE.CylinderGeometry(boreR * 0.20, boreR * 0.17, boreR * 0.08, 14).rotateX(Math.PI / 2);
  const tappetGeo = new THREE.CylinderGeometry(boreR * 0.21, boreR * 0.21, boreR * 0.28, 14).rotateX(Math.PI / 2);
  const ringGeo = new THREE.TorusGeometry(boreR * 0.96, Math.max(0.0013, boreR * 0.028), 6, 26);

  const finW = Math.min(spacing * 0.86, boreR * 2.38);
  const finD = boreR * 2.36;

  for (const { i, x, b, bankPosIdx, c } of cylCoords) {
    const idx = i + 1;
    const [h0, ph0] = sliderCrank(c, 0);
    const pinY = Math.sin(b) * h0 * 0.001;
    const pinZ = Math.cos(b) * h0 * 0.001;
    const qBank = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -b);
    const qRod = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -b + ph0);
    const exBank = [0, Math.sin(b) * 0.08, Math.cos(b) * 0.08];

    const linerH = rM * 2.08 + compH + skirtH * 0.45;
    const linerZ = deckDist - linerH * 0.5;
    const cylBotDist2T = Math.min(deckDist - linerH, twoStrokeCaseR * 0.70);
    const barrelH2T = Math.max(linerH, deckDist - cylBotDist2T);
    const barrelMidDist2T = (deckDist + cylBotDist2T) * 0.5;
    if (isTwoStroke) {
      // Lückenlos ins Kurbelgehäuse eingelassener, nicht-überlappender Kühlrippen-Zylinder (finW < spacing!)
      const barrel = makeHollowCylinderGeo(boreR * 1.20, boreR * 1.005, barrelH2T, 24);
      const cylGeos = [barrel];

      // Gefräster Zylinderfußflansch bündig auf dem Kurbelgehäuse + 4 Stehbolzen-Muttern
      const baseZLocal = twoStrokeCaseR * 0.95 - barrelMidDist2T;
      const flangeShape = makeRoundedRectShape(finD * 0.96, finW * 0.96, boreR * 0.24);
      const flangeHole = new THREE.Path();
      flangeHole.absarc(0, 0, boreR * 1.02, 0, TAU, true);
      flangeShape.holes.push(flangeHole);
      const baseFlange = new THREE.ExtrudeGeometry(flangeShape, { depth: 0.009 * k, bevelEnabled: true, bevelThickness: 0.0008 * k, bevelSize: 0.0008 * k, bevelSegments: 1, curveSegments: 8 });
      baseFlange.translate(0, 0, baseZLocal - 0.003 * k);
      cylGeos.push(baseFlange);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const nut = new THREE.CylinderGeometry(0.0042 * k, 0.0042 * k, 0.007 * k, 6).rotateX(Math.PI / 2);
          nut.translate(sx * finW * 0.34, sy * finD * 0.34, baseZLocal + 0.009 * k);
          cylGeos.push(nut);
        }
      }

      // Überströmkanal-Gusswülste seitlich am unteren Zylinder (X-Abstand < spacing/2!)
      const bulgeH = Math.max(0.018 * k, (deckDist - twoStrokeCaseR * 0.98) * 0.44);
      for (const sgn of [-1, 1]) {
        const bulge = new THREE.BoxGeometry(Math.min(finW * 0.44, boreR * 0.48), boreR * 0.56, bulgeH);
        bulge.translate(sgn * (boreR * 0.92), 0, baseZLocal + bulgeH * 0.5);
        cylGeos.push(bulge);
      }

      // Kühlrippen gleichmäßig über die gesamte sichtbare Zylinderhöhe verteilt
      const zFinBot = twoStrokeCaseR * 1.05 - barrelMidDist2T;
      const zFinTop = (deckDist - 0.008 * k) - barrelMidDist2T;
      const finSpan = Math.max(0.02, zFinTop - zFinBot);
      const nFins = Math.max(7, Math.min(11, Math.round((deckDist - twoStrokeCaseR * 1.04) / (0.014 * k))));
      for (let f = 0; f < nFins; f++) {
        const t = nFins > 1 ? f / (nFins - 1) : 0.5;
        const fz = zFinBot + t * finSpan;
        const scale = 0.88 + 0.12 * Math.sin(t * Math.PI * 0.85 + 0.15);
        const fShape = makeRoundedRectShape(finD * scale, finW * scale, boreR * 0.36);
        const fHole = new THREE.Path();
        fHole.absarc(0, 0, boreR * 1.02, 0, TAU, true);
        fShape.holes.push(fHole);
        const fg = new THREE.ExtrudeGeometry(fShape, { depth: 0.0032 * k, bevelEnabled: true, bevelThickness: 0.0005 * k, bevelSize: 0.0005 * k, bevelSegments: 1, curveSegments: 8 });
        fg.translate(0, 0, fz);
        cylGeos.push(fg);
      }
      addPart(root, merge(cylGeos), M.stahl_dunkel, {
        partId: `cylinder_${idx}`,
        label: `Zylinder ${idx} (2-Takt verrippt)`,
        group: 'Block',
        housing: true,
        pos: [x, Math.sin(b) * barrelMidDist2T, Math.cos(b) * barrelMidDist2T],
        quat: qBank,
        explode: exBank
      });
    } else {
      // Solide metallische Laufbuchse (FrontSide-wasserdicht, scharf sichtbar im transparenten Block!)
      addPart(root, makeHollowCylinderGeo(boreR * 1.09, boreR * 1.005, linerH, 28), M.stahl, {
        partId: `cylinder_liner_${idx}`,
        label: `Zylinderlaufbuchse ${idx}`,
        group: 'Block',
        pos: [x, Math.sin(b) * linerZ, Math.cos(b) * linerZ],
        quat: qBank,
        explode: exBank
      });
    }

    // Kolben + Bolzen + 3 Kolbenringe
    addPart(root, pistonGeoShared.clone(), M.kolben, {
      partId: `piston_${idx}`,
      label: `${isDiesel ? 'Diesel-Muldenkolben' : 'Kolben'} ${idx}`,
      group: 'Kurbeltrieb',
      pos: [x, pinY, pinZ],
      quat: qBank,
      explode: [0, Math.sin(b) * 0.06, Math.cos(b) * 0.06],
      k: { t: 'pis', c: i }
    });
    addPart(root, new THREE.CylinderGeometry(boreR * 0.21, boreR * 0.21, boreR * 1.56, 14).rotateZ(Math.PI / 2), M.stahl, {
      partId: `piston_pin_${idx}`,
      label: `Kolbenbolzen ${idx}`,
      group: 'Kurbeltrieb',
      pos: [x, pinY, pinZ],
      quat: qBank,
      explode: [0, Math.sin(b) * 0.06, Math.cos(b) * 0.06],
      k: { t: 'pis', c: i }
    });
    for (let rIdx = 0; rIdx < 3; rIdx++) {
      const rz = compH - compH * (0.22 + rIdx * 0.20);
      addPart(root, ringGeo.clone(), M.stahl_dunkel, {
        partId: `piston_ring_${rIdx + 1}_${idx}`,
        label: `Kolbenring ${rIdx + 1} (Zyl. ${idx})`,
        group: 'Kurbeltrieb',
        pos: [x, pinY + Math.sin(b) * rz, pinZ + Math.cos(b) * rz],
        quat: qBank,
        explode: [0, Math.sin(b) * 0.07, Math.cos(b) * 0.07],
        k: { t: 'pis', c: i }
      });
    }

    // H-Schaft-Pleuel + Lagerdeckel + Schrauben + Lagerschale
    makeConrodParts(root, M, {
      idx,
      pos: [x, pinY, pinZ],
      quat: qRod,
      rodM,
      boreR,
      explode: [0, Math.sin(b) * 0.03, Math.cos(b) * 0.03],
      cylIdx: i
    });

    const headPt = (dist, offY = 0, offX = 0) => [
      x + offX,
      Math.sin(b) * dist + Math.cos(b) * offY,
      Math.cos(b) * dist - Math.sin(b) * offY
    ];

    if (isTwoStroke) {
      // Gestufter Alu-Rippenkopf (strictly non-overlapping!)
      const hBaseZ = deckDist + 0.002 * k;
      const hGeos = [new THREE.CylinderGeometry(boreR * 1.10, boreR * 1.18, boreR * 0.56, 22).rotateX(Math.PI / 2)];
      for (let f = 0; f < 4; f++) {
        const fs = 1.0 - f * 0.08;
        const fShape = makeRoundedRectShape(finD * fs, finW * fs, boreR * 0.34);
        const fg = new THREE.ExtrudeGeometry(fShape, { depth: 0.003 * k, bevelEnabled: true, bevelThickness: 0.0005 * k, bevelSize: 0.0005 * k, bevelSegments: 1, curveSegments: 8 });
        fg.translate(0, 0, -boreR * 0.22 + f * boreR * 0.16);
        hGeos.push(fg);
      }
      addPart(root, merge(hGeos), M.alu_guss, {
        partId: `cylinder_head_${idx}`,
        label: `Zylinderkopf ${idx}`,
        group: 'Zylinderkopf',
        housing: true,
        pos: headPt(hBaseZ + boreR * 0.28),
        quat: qBank,
        explode: [0, Math.sin(b) * 0.16, Math.cos(b) * 0.16]
      });

      // Echte Sechskant-Zündkerze + gerippter Isolator + abgewinkelter Stecker
      addIgnitionOrInjector(root, M, {
        idx,
        pos: headPt(hBaseZ + boreR * 0.56),
        quat: qBank,
        explode: [0, Math.sin(b) * 0.22, Math.cos(b) * 0.22],
        k,
        isDiesel,
        isTwoStroke: true
      });

      // Membranblock (Reed-Cage) bündig an der unteren Zylinderwand verankert (niemals schwebend!)
      const inSide = isMultiBank ? (bankOf[i] === 0 ? 1 : -1) : -1;
      const inDist = Math.min(deckDist - 0.022 * k, Math.max(twoStrokeCaseR * 1.18, deckDist - barrelH2T * 0.48));
      const inY = inSide * (boreR * 1.22);
      addPart(root, new THREE.BoxGeometry(boreR * 0.92, boreR * 0.58, boreR * 0.68), M.alu_guss, {
        partId: `reed_cage_${idx}`,
        label: `Membranblock ${idx}`,
        group: 'Ansaugung',
        workshopGroup: 'intake',
        pos: headPt(inDist, inY),
        quat: qBank,
        explode: [0, inSide * 0.08, 0.04]
      });
      addPart(root, new THREE.BoxGeometry(boreR * 0.72, boreR * 0.06, boreR * 0.52), M.kunststoff, {
        partId: `reed_petals_${idx}`,
        label: `Membranplättchen ${idx}`,
        group: 'Ansaugung',
        workshopGroup: 'intake',
        pos: headPt(inDist, inY - inSide * boreR * 0.04),
        quat: qBank,
        explode: [0, inSide * 0.10, 0.04]
      });

      // Nur beim 2-Takt SAUGER einzelne Vergaser, Faltenfilter & Reso-Birnen!
      // Bei Turbo/Kompressor gibt es stattdessen ein geschlossenes Druckplenum + Sammelkrümmer (mechanisch korrekt!).
      if (!isTurbo && !isSuper) {
        const isVOrW = isMultiBank && !isBoxer;
        const bankIdx = bankOf[i];
        const bankSign = bankIdx === 0 ? -1 : 1;
        const reedPos = new THREE.Vector3(...headPt(inDist, inY));
        const carbPos = new THREE.Vector3(...headPt(inDist, inY * 1.44));
        if (isVOrW) {
          const minCarbY = boreR * 0.56;
          if (bankSign * carbPos.y < minCarbY) carbPos.y = bankSign * minCarbY;
          carbPos.z = Math.max(carbPos.z, reedPos.z + boreR * 0.12);
          const neckGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
            reedPos,
            reedPos.clone().lerp(carbPos, 0.5).add(new THREE.Vector3(0, bankSign * boreR * 0.04, boreR * 0.04)),
            carbPos
          ]), 12, boreR * 0.34, 12, false);
          addPart(root, neckGeo, M.gummi, {
            partId: `intake_rubber_${idx}`,
            label: `Ansauggummi ${idx}`,
            group: 'Ansaugung',
            workshopGroup: 'intake',
            explode: [0, bankSign * 0.12, 0.06]
          });
        } else {
          addPart(root, new THREE.CylinderGeometry(boreR * 0.36, boreR * 0.38, boreR * 0.42, 16), M.gummi, {
            partId: `intake_rubber_${idx}`,
            label: `Ansauggummi ${idx}`,
            group: 'Ansaugung',
            workshopGroup: 'intake',
            pos: headPt(inDist, inY * 1.32),
            quat: qBank,
            explode: [0, inSide * 0.12, 0.04]
          });
        }
        const carbQuat = isVOrW ? new THREE.Quaternion().setFromAxisAngle(AXIS_X, bankSign * 0.16) : qBank;
        const carbArr = isVOrW ? [carbPos.x, carbPos.y, carbPos.z] : headPt(inDist, inY * 1.44);
        const springArr = isVOrW
          ? [carbPos.x, carbPos.y + Math.sin(bankSign * 0.16) * boreR * 0.34, carbPos.z + Math.cos(bankSign * 0.16) * boreR * 0.34]
          : headPt(inDist + boreR * 0.34, inY * 1.44);
        // Detaillierter Rundschieber-Vergaser (Zinkguss) mit Schwimmerkammer & Deckel
        const cbBody = new THREE.CylinderGeometry(boreR * 0.36, boreR * 0.36, boreR * 0.74, 16).rotateX(Math.PI / 2);
        const cbBowl = new THREE.BoxGeometry(boreR * 0.56, boreR * 0.56, boreR * 0.42);
        cbBowl.translate(0, 0, -boreR * 0.46);
        const cbCap = new THREE.CylinderGeometry(boreR * 0.38, boreR * 0.38, boreR * 0.12, 16).rotateX(Math.PI / 2);
        cbCap.translate(0, 0, boreR * 0.40);
        const cbThroat = new THREE.CylinderGeometry(boreR * 0.34, boreR * 0.34, boreR * 0.62, 16);
        addPart(root, merge([cbBody, cbBowl, cbCap, cbThroat]), M.zinkguss, {
          partId: `carb_body_${idx}`,
          label: `Rundschieber-Vergaser ${idx}`,
          group: 'Kraftstoff',
          workshopGroup: 'fuel',
          housing: true,
          pos: carbArr,
          quat: carbQuat,
          explode: [0, (isVOrW ? bankSign : inSide) * 0.15, 0.04]
        });
        addPart(root, new THREE.CylinderGeometry(boreR * 0.24, boreR * 0.24, boreR * 0.42, 14).rotateX(Math.PI / 2), M.messing, {
          partId: `carb_throttle_slide_${idx}`,
          label: `Gasschieber ${idx}`,
          group: 'Kraftstoff',
          workshopGroup: 'fuel',
          pos: carbArr,
          quat: carbQuat,
          explode: [0, (isVOrW ? bankSign : inSide) * 0.15, 0.09],
          k: { t: 'sl', l: boreR * 0.34 }
        });
        // Feder sitzt SAUBER IM Vergaserdom (nie frei in der Luft!)
        const spr2T = makeHelicalSpringGeo(boreR * 0.16, boreR * 0.28, 4.0, Math.max(0.0010, boreR * 0.025), 24, -1);
        addPart(root, spr2T, M.stahl, {
          partId: `carb_slide_spring_${idx}`,
          label: `Schieberfeder ${idx} (animiert)`,
          group: 'Kraftstoff',
          workshopGroup: 'fuel',
          pos: springArr,
          quat: carbQuat,
          explode: [0, (isVOrW ? bankSign : inSide) * 0.15, 0.12],
          k: { t: 'spr_sl', l: 0.42 }
        });
        // Gefalteter roter Kegelfilter: bei V/W oben-außen aus dem V-Tal, sonst seitlich am Vergaser
        const filterOrigin = isVOrW
          ? carbPos.clone().add(new THREE.Vector3(0, bankSign * boreR * 0.08, boreR * 0.36))
          : new THREE.Vector3(...headPt(inDist, inY * 1.66));
        const filterDir = isVOrW
          ? new THREE.Vector3(0, bankSign * 0.24, 0.97).normalize()
          : new THREE.Vector3(0, Math.cos(b) * inSide, -Math.sin(b) * inSide).normalize();
        const maxFiltR = isVOrW
          ? Math.min(spacing * 0.34, boreR * 0.44, Math.max(0.013, Math.abs(filterOrigin.y) * 0.78))
          : Math.min(spacing * 0.38, boreR * 0.56);
        const filtLen = isVOrW ? Math.min(boreR * 0.64, maxFiltR * 1.55) : boreR * 0.78;
        makePleatedFilterParts(root, M, {
          suffix: `_${idx}`,
          origin: filterOrigin,
          dir: filterDir,
          neckR: boreR * 0.30,
          baseR: maxFiltR,
          topR: maxFiltR * 0.78,
          len: filtLen,
          pleats: 22,
          explode: [0, (isVOrW ? bankSign : inSide) * 0.20, isVOrW ? 0.14 : 0.04],
          label: `Sport-Luftfilter ${idx}`
        });

        // Kompakt & kollisionsfrei gestaffelte Resonanzbirnen (von hinten nach vorne nach außen => 0 Krümmer-durch-Birne!)
        const exDir = -inSide;
        const exStart = new THREE.Vector3(...headPt(deckDist * 0.58, exDir * boreR * 1.15));
        const bankCount = isMultiBank ? bankPosCounter[bankIdx] : cylCount;
        const rearRank = bankCount - 1 - (isMultiBank ? bankPosIdx : i);
        const bellyR = boreR * (bankCount >= 4 ? 0.58 : 0.72);
        const hdrR = boreR * 0.28;
        const stingerR = boreR * 0.23;
        const silR = boreR * 0.35;
        const pipeL = 0.22 * k;
        const stingerL = 0.022 * k;
        const silL = 0.11 * k;
        const bendDx = Math.min(spacing * 0.52, 0.052 * k);
        const exSide = isMultiBank ? bankSign : 1;
        let exMidY;
        let exMidZ;
        if (isBoxer) {
          const stepY = bellyR * 2.2 + 0.008 * k;
          const baseY = Math.abs(exStart.y) + 0.03 * k;
          exMidY = bankSign * (baseY + rearRank * stepY * 0.72);
          exMidZ = exStart.z - (0.045 * k + bellyR + (rearRank % 2) * (bellyR * 2.2 + 0.008 * k));
        } else {
          const stepY = bellyR * 2.25 + 0.008 * k;
          const stepZ = bellyR * 2.25 + 0.008 * k;
          const baseY = Math.abs(exStart.y) + 0.042 * k + bellyR;
          const baseZ = Math.min(exStart.z - 0.022 * k, 0.015 * k);
          if (bankCount >= 4) {
            const col = Math.floor(rearRank / 2);
            const row = rearRank % 2;
            exMidY = exSide * (baseY + col * stepY);
            exMidZ = baseZ - row * stepZ;
          } else {
            exMidY = exSide * (baseY + rearRank * stepY);
            exMidZ = baseZ - rearRank * bellyR * 0.55;
          }
        }
        const exMid = new THREE.Vector3(x + bendDx, exMidY, exMidZ);
        const p1 = exStart.clone().add(new THREE.Vector3(0, isBoxer ? 0 : exSide * 0.026 * k, -0.012 * k));
        const p2 = new THREE.Vector3(x + bendDx * 0.25, exStart.y * 0.25 + exMidY * 0.75, exStart.z * 0.25 + exMidZ * 0.75);
        const p3 = new THREE.Vector3(x + bendDx * 0.74, exMidY, exMidZ);
        const p4 = new THREE.Vector3(exMid.x + 0.006, exMidY, exMidZ);
        const hdr = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([exStart, p1, p2, p3, p4]), 20, hdrR, 14, false);
        const reso = new THREE.LatheGeometry([
          new THREE.Vector2(hdrR, 0),
          new THREE.Vector2(bellyR * 0.88, pipeL * 0.34),
          new THREE.Vector2(bellyR, pipeL * 0.52),
          new THREE.Vector2(stingerR, pipeL),
          new THREE.Vector2(stingerR, pipeL + stingerL)
        ], 22);
        reso.rotateZ(-Math.PI / 2);
        reso.translate(exMid.x, exMid.y, exMid.z);
        addPart(root, merge([hdr, reso]), M.abgas, {
          partId: `expansion_chamber_${idx}`,
          label: `Resonanzauspuff ${idx}`,
          group: 'Abgas',
          workshopGroup: 'exhaust',
          explode: [0.06, exSide * 0.16, -0.06]
        });
        addPart(root, new THREE.CylinderGeometry(silR, silR, silL, 18).rotateZ(Math.PI / 2), M.alu_glatt, {
          partId: `silencer_${idx}`,
          label: `Endschalldämpfer ${idx}`,
          group: 'Abgas',
          workshopGroup: 'exhaust',
          pos: [exMid.x + pipeL + stingerL + silL * 0.5, exMid.y, exMid.z],
          explode: [0.12, exSide * 0.16, -0.06]
        });
      }
    } else {
      // 4-Takt Pent-Roof: 2 Einlass- + 2 Auslassventile um ±15° geneigt + Federn + Teller + Tassenstößel
      const inSide = isMultiBank ? (bankOf[i] === 0 ? 1 : -1) : -1;
      for (let vIdx = 0; vIdx < 2; vIdx++) {
        const vx = (vIdx === 0 ? -1 : 1) * boreR * 0.34;
        const vLift = boreR * 0.21;
        for (const [isIn, sgn] of [[true, inSide], [false, -inSide]]) {
          const tilt = sgn * 0.24; // ~14° Pent-Roof!
          const qV = qBank.clone().multiply(new THREE.Quaternion().setFromAxisAngle(AXIS_X, -tilt));
          const pName = isIn ? 'intake' : 'exhaust';
          const vBaseOffY = sgn * boreR * 0.36;
          const vBaseDist = deckDist + 0.002;
          const alongStem = (z) => {
            const o = new THREE.Vector3(0, 0, z).applyAxisAngle(AXIS_X, -tilt);
            return headPt(vBaseDist + o.z, vBaseOffY + o.y, vx);
          };
          const sprBotZ = headH4T * 0.44;
          const sprTopZ = sprBotZ + headH4T * 0.38;
          addPart(root, (isIn ? valveInGeo : valveExGeo).clone(), isIn ? M.stahl : M.abgas, {
            partId: `${pName}_valve_${idx}_${vIdx + 1}`,
            label: `${isIn ? 'Einlass' : 'Auslass'}ventil ${idx}.${vIdx + 1}`,
            group: 'Ventiltrieb',
            pos: alongStem(0),
            quat: qV,
            explode: [0, Math.sin(b) * 0.17, Math.cos(b) * 0.17],
            k: { t: 'val', c: i, p: isIn ? 470 : 245, d: 150, l: vLift }
          });
          addPart(root, springGeo.clone(), M.stahl, {
            partId: `${pName}_valve_spring_${idx}_${vIdx + 1}`,
            label: `Ventilfeder ${isIn ? 'Einlass' : 'Auslass'} ${idx}.${vIdx + 1}`,
            group: 'Ventiltrieb',
            pos: alongStem(sprBotZ),
            quat: qV,
            explode: [0, Math.sin(b) * 0.19, Math.cos(b) * 0.19],
            k: { t: 'spr', c: i, p: isIn ? 470 : 245, d: 150, l: 0.20 }
          });
          addPart(root, retainerGeo.clone(), M.alu_glatt, {
            partId: `${pName}_spring_retainer_${idx}_${vIdx + 1}`,
            label: 'Federteller',
            group: 'Ventiltrieb',
            pos: alongStem(sprTopZ),
            quat: qV,
            explode: [0, Math.sin(b) * 0.20, Math.cos(b) * 0.20],
            k: { t: 'val', c: i, p: isIn ? 470 : 245, d: 150, l: vLift }
          });
          addPart(root, tappetGeo.clone(), M.stahl_dunkel, {
            partId: `${pName}_tappet_${idx}_${vIdx + 1}`,
            label: 'Tassenstößel',
            group: 'Ventiltrieb',
            pos: alongStem(sprTopZ - boreR * 0.06),
            quat: qV,
            explode: [0, Math.sin(b) * 0.20, Math.cos(b) * 0.20],
            k: { t: 'val', c: i, p: isIn ? 470 : 245, d: 150, l: vLift }
          });
        }
      }

      // Zündkerze + COP-Einzelzündspule (bündig auf Ventildeckel) bzw. Diesel-Injektor + Hochdruckleitung
      addIgnitionOrInjector(root, M, {
        idx,
        pos: headPt(deckDist + boreR * 0.25),
        quat: qBank,
        explode: [0, Math.sin(b) * 0.25, Math.cos(b) * 0.25],
        k,
        isDiesel,
        coverTopZ: coverTopOffset
      });

      if (isDiesel) {
        const injTopDist = deckDist + boreR * 0.25 + Math.max(0.055 * k, coverTopOffset + 0.012 * k) + 0.008 * k;
        const railDist = deckDist + headH4T * 0.80;
        const railOffY = inSide * (headW4T * 0.50 + 0.067 * k);
        const pInj = new THREE.Vector3(...headPt(injTopDist));
        const pMid = new THREE.Vector3(...headPt(injTopDist + 0.014 * k, inSide * headW4T * 0.34));
        const pRail = new THREE.Vector3(...headPt(railDist, railOffY));
        addPart(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([pInj, pMid, pRail]), 12, 0.0032 * k, 8, false), M.stahl, {
          partId: `fuel_line_${idx}`,
          label: `Hochdruckleitung ${idx}`,
          group: 'Kraftstoff',
          workshopGroup: 'fuel',
          explode: [0, inSide * 0.14, 0.20]
        });
      } else {
        addPart(root, new THREE.CylinderGeometry(0.0075 * k, 0.006 * k, 0.050 * k, 10).rotateX(Math.PI / 2), M.kunststoff, {
          partId: `fuel_injector_${idx}`,
          label: `Einspritzdüse ${idx}`,
          group: 'Kraftstoff',
          workshopGroup: 'fuel',
          pos: headPt(deckDist + headH4T * 0.54, inSide * (headW4T * 0.50 + 0.048 * k)),
          quat: qBank.clone().multiply(new THREE.Quaternion().setFromAxisAngle(AXIS_X, inSide * 0.52)),
          explode: [0, inSide * 0.14, 0.12]
        });
      }
    }
  }

  // Geteilte Template-Geometrien freigeben (0 Leaks)
  pistonGeoShared.dispose();
  valveInGeo.dispose();
  valveExGeo.dispose();
  springGeo.dispose();
  retainerGeo.dispose();
  tappetGeo.dispose();
  ringGeo.dispose();

  // 4. 4-Takt Zylinderköpfe, Nockenwellen, Lagerbrücken, gelochte Kettenräder, Rollenkette, rubinroter Ventildeckel
  let intakePt = new THREE.Vector3(frontX + 0.04, -0.20 * k, deckDist * 0.9);
  const exhaustPts = [];
  const turboMounts = [];

  if (!isTwoStroke) {
    const bankAngles = isMultiBank ? [-halfBankRad, halfBankRad] : [0];
    const headLen = blockLen * 0.99;
    const headW = headW4T;
    const headH = headH4T;
    const camZ = camZ4T;
    const sprocketX = frontX - 0.012 * k;

    bankAngles.forEach((bAng, bIdx) => {
      const sf = bankAngles.length > 1 ? `_${bIdx + 1}` : '';
      const bankXOff = bIdx * (-0.014 * k);
      const bSprX = sprocketX + bankXOff;
      const qB = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -bAng);
      const exB = [0, Math.sin(bAng) * 0.16, Math.cos(bAng) * 0.16];
      const bankPts = (dist, offY = 0, offX = 0) => [
        blockCenterX + offX,
        Math.sin(bAng) * dist + Math.cos(bAng) * offY,
        Math.cos(bAng) * dist - Math.sin(bAng) * offY
      ];
      const inSide = isMultiBank ? (bIdx === 0 ? 1 : -1) : -1;
      const bankCyls = cylCoords.filter((cc) => (!isMultiBank || cc.bankIdx === bIdx));

      // Kopfdichtung mit echten gestanzten Zylinderbohrungen!
      const gasketShape = makeRoundedRectShape(headLen * 0.99, isW ? boreR * 3.85 : boreR * 3.06, 0.006 * k);
      for (const cc of bankCyls) {
        const hole = new THREE.Path();
        const yOff = isW ? deckDist * Math.sin(cc.b - bAng) : 0;
        hole.absarc(cc.x - blockCenterX, yOff, boreR * 1.04, 0, TAU, true);
        gasketShape.holes.push(hole);
      }
      const gasketGeo = new THREE.ExtrudeGeometry(gasketShape, { depth: 0.003 * k, bevelEnabled: false, curveSegments: 14 });
      gasketGeo.translate(0, 0, -0.0015 * k);
      addPart(root, gasketGeo, M.dichtung, {
        partId: `head_gasket${sf}`,
        label: 'Zylinderkopfdichtung',
        group: 'Zylinderkopf',
        pos: bankPts(deckDist + 0.0015 * k),
        quat: qB,
        explode: [0, Math.sin(bAng) * 0.12, Math.cos(bAng) * 0.12]
      });

      // Breiter muskulöser DOHC-Zylinderkopf exakt nach i4-sport.glb (±0.085m, breiter als der Block-Wassermantel!)
      const headS = new THREE.Shape();
      const hw = headW * 0.5;
      const railH = headH * 0.16;
      headS.moveTo(-hw, 0);
      headS.lineTo(hw, 0);
      headS.lineTo(hw, railH);
      headS.lineTo(hw * 0.94, headH * 0.34);
      headS.lineTo(hw, headH * 0.58);
      headS.lineTo(hw * 0.97, headH * 0.84);
      headS.lineTo(hw, headH * 0.88);
      headS.lineTo(hw, headH);
      headS.lineTo(-hw, headH);
      headS.lineTo(-hw, headH * 0.88);
      headS.lineTo(-hw * 0.97, headH * 0.84);
      headS.lineTo(-hw, headH * 0.58);
      headS.lineTo(-hw * 0.94, headH * 0.34);
      headS.lineTo(-hw, railH);
      headS.closePath();
      addPart(root, extrudeYZ(headS, headLen, 0, 0.002 * k, 1, 6), M.alu_guss, {
        partId: `cylinder_head${sf}`,
        label: `Zylinderkopf${sf ? ` Bank ${bIdx + 1}` : ''}`,
        group: 'Zylinderkopf',
        housing: true,
        pos: bankPts(deckDist + 0.003 * k),
        quat: qB,
        explode: exB
      });

      const lobeXs = bankCyls.map((cc) => cc.x - blockCenterX);
      const camOffY = camOffY4T;
      const camR = boreR * 0.24;
      const sprR = sprR4T;

      for (const [isIn, name] of [[true, 'intake'], [false, 'exhaust']]) {
        const cy = (isIn ? inSide : -inSide) * camOffY;
        addPart(root, makeCamshaftGeo(headLen * 0.96, camR, lobeXs, isIn ? 0 : 1.1), M.stahl, {
          partId: `${name}_camshaft${sf}`,
          label: `${isIn ? 'Einlass' : 'Auslass'}-Nockenwelle${sf ? ` Bank ${bIdx + 1}` : ''}`,
          group: 'Ventiltrieb',
          pos: bankPts(camZ, cy),
          quat: qB,
          explode: [0, Math.sin(bAng) * 0.21, Math.cos(bAng) * 0.21],
          k: { t: 'rot', r: 0.5 }
        });
        // Nockenwellen-Lagerbrücken über jedem Zylinder!
        bankCyls.forEach((cc, cIdx) => {
          addPart(root, makeCamCapGeo(camR, boreR * 0.92, boreR * 0.28), M.alu_guss, {
            partId: `${name}_cam_cap${sf}_${cIdx + 1}`,
            label: 'Nockenwellen-Lagerbrücke',
            group: 'Ventiltrieb',
            pos: [cc.x, Math.sin(bAng) * camZ + Math.cos(bAng) * cy, Math.cos(bAng) * camZ - Math.sin(bAng) * cy],
            quat: qB,
            explode: [0, Math.sin(bAng) * 0.21, Math.cos(bAng) * 0.21]
          });
        });
        // Gelochtes Nockenwellenrad (dunkelstahl, in X gestaffelt bei Multi-Bank!)
        addPart(root, makeSpokedSprocketGeo(sprR, 0.013 * k, 32, camR * 0.78, 6), M.stahl_dunkel, {
          partId: `${name}_cam_sprocket${sf}`,
          label: `${isIn ? 'Einlass' : 'Auslass'}-Nockenwellenrad`,
          group: 'Ventiltrieb',
          pos: [bSprX, Math.sin(bAng) * camZ + Math.cos(bAng) * cy, Math.cos(bAng) * camZ - Math.sin(bAng) * cy],
          quat: qB,
          explode: [-0.05, Math.sin(bAng) * 0.21, Math.cos(bAng) * 0.21],
          k: { t: 'rot', r: 0.5 }
        });
      }

      // Kurbelwellen-Kettenrad + ECHTE Einzelglied-Rollenkette (in X gestaffelt!)
      const crSprR = sprR * 0.52;
      addPart(root, makeSpokedSprocketGeo(crSprR, 0.013 * k, 18, mainR * 0.72, 0), M.stahl_dunkel, {
        partId: `crank_sprocket${sf}`,
        label: 'Kurbelwellen-Kettenrad',
        group: 'Ventiltrieb',
        pos: [bSprX, 0, 0],
        explode: [-0.05, 0, 0],
        k: { t: 'rot', r: 1 }
      });
      const c1 = bankPts(camZ, inSide * camOffY);
      const c2 = bankPts(camZ, -inSide * camOffY);
      addPart(root, makeRollerChainGeo([
        { y: 0, z: 0, r: crSprR * 1.02 },
        { y: c1[1], z: c1[2], r: sprR * 1.02 },
        { y: c2[1], z: c2[2], r: sprR * 1.02 }
      ], bSprX, 0.0095 * k, 0.010 * k, 0.0072 * k), M.stahl, {
        partId: `timing_chain${sf}`,
        label: 'Steuerkette (Rollenkette)',
        group: 'Ventiltrieb',
        explode: [-0.07, Math.sin(bAng) * 0.14, Math.cos(bAng) * 0.14]
      });
      // Kettenspanner & Gleitschiene
      addPart(root, new THREE.BoxGeometry(0.012 * k, 0.016 * k, Math.max(0.08, camZ * 0.45)), M.kunststoff, {
        partId: `chain_tensioner${sf}`,
        label: 'Kettenspanner',
        group: 'Ventiltrieb',
        pos: [bSprX, Math.sin(bAng) * (camZ * 0.48) - Math.cos(bAng) * (boreR * 1.42), Math.cos(bAng) * (camZ * 0.48) + Math.sin(bAng) * (boreR * 1.42)],
        quat: qB,
        explode: [-0.06, 0, 0]
      });

      // Skulptierter rubinroter Ventildeckel (housing!) mit Nockenwellendomen & Zündkerzental
      const coverH = coverH4T;
      addPart(root, buildValveCoverGeo(headLen, headW, coverH, k, camOffY), isDiesel ? M.stahl_dunkel : M.rot, {
        partId: `valve_cover${sf}`,
        label: `Ventildeckel${sf ? ` Bank ${bIdx + 1}` : ''}`,
        group: 'Zylinderkopf',
        housing: true,
        pos: bankPts(camZ),
        quat: qB,
        explode: [0, Math.sin(bAng) * 0.24, Math.cos(bAng) * 0.24]
      });
      const vcBolts = [];
      const nBolts = Math.max(4, bankCyls.length + 1);
      for (let bi = 0; bi < nBolts; bi++) {
        const bx = -headLen * 0.44 + (bi / Math.max(1, nBolts - 1)) * (headLen * 0.88);
        for (const sgn of [-1, 1]) {
          const bolt = new THREE.CylinderGeometry(0.0042 * k, 0.0042 * k, 0.008 * k, 6).rotateX(Math.PI / 2);
          bolt.translate(bx, sgn * headW * 0.40, coverH * 0.90);
          vcBolts.push(bolt);
        }
      }
      addPart(root, merge(vcBolts), M.stahl, {
        partId: `valve_cover_bolts${sf}`,
        label: 'Ventildeckelschrauben',
        group: 'Zylinderkopf',
        pos: bankPts(camZ),
        quat: qB,
        explode: [0, Math.sin(bAng) * 0.26, Math.cos(bAng) * 0.26]
      });
      addPart(root, new THREE.BoxGeometry(headLen * 0.99, headW * 0.98, 0.003 * k), M.gummi, {
        partId: `valve_cover_gasket${sf}`,
        label: 'Ventildeckeldichtung',
        group: 'Zylinderkopf',
        pos: bankPts(camZ),
        quat: qB,
        explode: [0, Math.sin(bAng) * 0.22, Math.cos(bAng) * 0.22]
      });
      addPart(root, new THREE.CylinderGeometry(0.020 * k, 0.020 * k, 0.014 * k, 18).rotateX(Math.PI / 2), M.kunststoff, {
        partId: `oil_filler_cap${sf}`,
        label: 'Öleinfülldeckel',
        group: 'Zylinderkopf',
        pos: bankPts(camZ + coverH + 0.006 * k, -inSide * camOffY, headLen * 0.30),
        quat: qB,
        explode: [0, Math.sin(bAng) * 0.26, Math.cos(bAng) * 0.26]
      });

      // Einspritzleiste (Fuel-Rail) / Common-Rail eng unter dem Ansaugbogen
      addPart(root, new THREE.CylinderGeometry(0.010 * k, 0.010 * k, headLen * 0.90, 14).rotateZ(Math.PI / 2), isDiesel ? M.stahl : M.alu_glatt, {
        partId: `${isDiesel ? 'common_rail' : 'fuel_rail'}${sf}`,
        label: isDiesel ? 'Common-Rail Hochdruckspeicher' : 'Einspritzleiste (Fuel-Rail)',
        group: 'Kraftstoff',
        workshopGroup: 'fuel',
        pos: bankPts(deckDist + headH * 0.80, inSide * (headW * 0.50 + 0.067 * k)),
        quat: qB,
        explode: [0, inSide * 0.14, 0.16]
      });

      // Skulptierter Abgaskrümmer & exakte Turbo-Mount-Positionierung nach i4-sport/turbo-l.glb, toyota-2jz-gte.glb, v8-40-biturbo.glb & boxer-6-turbo.glb
      const exSign = -inSide;
      if (isTurbo && (isQuad || (!isMultiBank && isTwin)) && bankCyls.length >= 4) {
        // Inline Biturbo oder V/W Quad-Turbo: zwei kompakte Halbbank-Krümmer & zwei Lader je Bank
        const mid = Math.ceil(bankCyls.length / 2);
        const halves = [bankCyls.slice(0, mid), bankCyls.slice(mid)];
        halves.forEach((hCyls, hIdx) => {
          const hNum = isMultiBank ? (bIdx * 2 + hIdx + 1) : (hIdx + 1);
          const hSf = `_${hNum}`;
          const hCenterX = (Math.min(...hCyls.map((c) => c.x)) + Math.max(...hCyls.map((c) => c.x))) * 0.5;
          const colPos = new THREE.Vector3(...bankPts(deckDist + boreR * 0.65, exSign * (headW * 0.50 + 0.044 * k), hCenterX - blockCenterX));
          const headerGeo = makeFlangedExhaustHeaderGeo({
            bankCyls: hCyls,
            bAng,
            exSign,
            deckDist,
            headW,
            boreR,
            k,
            isTurbo: true,
            collectorPos: colPos,
            blockCenterX,
            headLen,
            bankPts
          });
          addPart(root, headerGeo, M.abgas, {
            partId: `exhaust_manifold${hSf}`,
            label: `Turbo-Abgaskrümmer ${hNum}`,
            group: 'Abgas',
            workshopGroup: 'exhaust',
            explode: [0, exSign * 0.16, 0]
          });
          exhaustPts.push(colPos);
          // Leicht gestaffelt in Y/Z bei Inline-Twin-Turbo, damit Luftfilter 2 nicht frontal in Turbo 1 schneidet
          const zStag = (!isMultiBank && hIdx === 1) ? 0.088 * k : -0.012 * k;
          const yStag = (!isMultiBank && hIdx === 1) ? exSign * 0.064 * k : 0;
          const mirrored = exSign < 0;
          const tQuat = new THREE.Quaternion().setFromAxisAngle(AXIS_X, mirrored ? (-bAng - Math.PI) : -bAng);
          const tPos = new THREE.Vector3(...bankPts(deckDist + zStag, exSign * (headW * 0.50 + 0.120 * k) + yStag, hCenterX - blockCenterX));
          turboMounts.push({
            pos: tPos,
            quat: tQuat,
            scale: (!isMultiBank ? 0.78 : 0.84) * k,
            mirrored,
            exCol: colPos,
            sideSign: exSign,
            sf: hSf,
            labelSuffix: ` ${hNum}`
          });
        });
      } else {
        const colDist = isTurbo ? (deckDist + boreR * 0.65) : (isBoxer ? -boreR * 2.2 : deckDist * 0.48);
        const colOffY = exSign * (isTurbo ? (headW * 0.50 + 0.044 * k) : Math.max(headW * 0.50 + 0.095 * k, blockWidth * 0.56 + boreR * 0.72));
        const colOffX = isTurbo ? (isMultiBank ? (bIdx === 0 ? -0.012 : 0.012) * k : 0) : headLen * 0.06;
        const colPos = isBoxer && !isTurbo
          ? new THREE.Vector3(blockCenterX + colOffX, exSign * (blockWidth * 0.5 + 0.055 * k), blockBottomZ - 0.032 * k)
          : new THREE.Vector3(...bankPts(colDist, colOffY, colOffX));
        const headerGeo = makeFlangedExhaustHeaderGeo({
          bankCyls,
          bAng,
          exSign,
          deckDist,
          headW,
          boreR,
          k,
          isTurbo,
          collectorPos: colPos,
          blockCenterX,
          headLen,
          bankPts
        });
        addPart(root, headerGeo, M.abgas, {
          partId: `exhaust_manifold${sf}`,
          label: `Fächerkrümmer${sf ? ` Bank ${bIdx + 1}` : ''}`,
          group: 'Abgas',
          workshopGroup: 'exhaust',
          explode: [0, exSign * 0.16, 0]
        });
        exhaustPts.push(colPos);

        if (isTurbo) {
          const mirrored = exSign < 0;
          const tQuat = new THREE.Quaternion().setFromAxisAngle(AXIS_X, mirrored ? (-bAng - Math.PI) : -bAng);
          const tOffY = exSign * (headW * 0.50 + (isMultiBank ? 0.130 : 0.132) * k);
          const tDist = deckDist - (isMultiBank ? 0.022 : 0.024) * k;
          const tPos = new THREE.Vector3(...bankPts(tDist, tOffY, colOffX));
          turboMounts.push({
            pos: tPos,
            quat: tQuat,
            scale: 1.12 * k,
            mirrored,
            exCol: colPos,
            sideSign: exSign,
            sf: sf || '_1',
            labelSuffix: sf ? ` ${bIdx + 1}` : ''
          });
        }

        // Beim Sauger koaxiale vertikale Downpipe + verschweißter Kat + Sechskant-Lambdasonde (Boxer horizontal nach hinten!)
        if (!isTurbo) {
          if (isBoxer) {
            const pR = Math.max(0.018, boreR * 0.44);
            const hEnd = new THREE.Vector3(rearX + 0.18 * k, colPos.y, colPos.z);
            addPart(root, makeClosedPipeGeo([colPos.clone(), new THREE.Vector3(rearX, colPos.y, colPos.z), hEnd], pR, 12, 12), M.abgas, {
              partId: `downpipe${sf}`,
              label: `Abgasrohr${sf ? ` Bank ${bIdx + 1}` : ''}`,
              group: 'Abgas',
              workshopGroup: 'exhaust',
              explode: [0.08, exSign * 0.12, -0.06]
            });
            addPart(root, new THREE.CylinderGeometry(pR * 1.45, pR * 1.45, 0.10 * k, 18).rotateZ(Math.PI / 2), M.stahl_dunkel, {
              partId: `catalyst${sf}`,
              label: `Katalysator${sf ? ` Bank ${bIdx + 1}` : ''}`,
              group: 'Abgas',
              workshopGroup: 'exhaust',
              pos: [rearX + 0.10 * k, colPos.y, colPos.z],
              explode: [0.10, exSign * 0.12, -0.06]
            });
          } else {
            addVerticalDownpipeCat(root, M, {
              suffix: sf,
              topPos: colPos,
              bottomZ: blockBottomZ - 0.01 * k,
              pipeR: Math.max(0.018, boreR * 0.44),
              sideSign: exSign,
              k,
              explode: [0.06, exSign * 0.12, -0.06]
            });
          }
        }
      }
    });

    // Formschlüssige Steuerkettenabdeckung (timing_cover[H]) — bei Boxer horizontale H-/T-Form für alle 4 Nockenräder
    const tcBotW = Math.max(mainR * 1.6, 0.060 * k);
    const tcTopW = isMultiBank
      ? Math.sin(halfBankRad) * camZ * 1.05 + camOffY4T + sprR4T + 0.014 * k
      : (camOffY4T + sprR4T + 0.014 * k);
    const tcTop = camZ * Math.cos(isMultiBank ? halfBankRad * 0.72 : 0) + sprR4T + 0.016 * k;
    const tcX = sprocketX - (bankAngles.length > 1 ? 0.022 * k : 0.014 * k);
    const tcS = new THREE.Shape();
    if (isBoxer) {
      const bxW = camZ + sprR4T + 0.016 * k;
      const bxH = camOffY4T + sprR4T + 0.016 * k;
      tcS.moveTo(-bxW, -bxH);
      tcS.lineTo(bxW, -bxH);
      tcS.lineTo(bxW, bxH);
      tcS.lineTo(-bxW, bxH);
      tcS.closePath();
    } else {
      tcS.moveTo(-tcBotW * 0.85, -mainR * 1.4);
      tcS.lineTo(tcBotW * 0.85, -mainR * 1.4);
      tcS.lineTo(tcBotW, mainR * 0.45);
      tcS.quadraticCurveTo(tcBotW * 1.05, tcTop * 0.55, tcTopW, tcTop * 0.80);
      tcS.quadraticCurveTo(tcTopW * 0.96, tcTop, tcTopW * 0.65, tcTop);
      tcS.lineTo(-tcTopW * 0.65, tcTop);
      tcS.quadraticCurveTo(-tcTopW * 0.96, tcTop, -tcTopW, tcTop * 0.80);
      tcS.quadraticCurveTo(-tcBotW * 1.05, tcTop * 0.55, -tcBotW, mainR * 0.45);
      tcS.closePath();
    }
    addPart(root, extrudeYZ(tcS, 0.022 * k, tcX, 0.002 * k, 2, 10), M.alu_guss, {
      partId: 'timing_cover',
      label: 'Steuerkettenabdeckung',
      group: 'Ventiltrieb',
      housing: true,
      explode: [-0.09, 0, 0]
    });

    // Skulptierte Guss-Ansaugbrücke mit lang geschwungenen Runners exakt nach i4-sport.glb
    const plenumY = isMultiBank ? 0 : -(headW * 0.50 + 0.124 * k);
    const plenumZ = isBoxer
      ? boreR * 4.5
      : isMultiBank
        ? (deckDist * Math.cos(halfBankRad) + headH * 0.92)
        : (camZ + coverH4T + 0.003 * k);
    const plenumR = isMultiBank ? boreR * 0.92 : boreR * 0.96;
    const plenumGeo = new THREE.CylinderGeometry(plenumR, plenumR * 0.92, headLen * 0.94, 24).rotateZ(Math.PI / 2);
    const capF = new THREE.SphereGeometry(plenumR, 18, 12);
    capF.scale(0.45, 1, 1);
    capF.translate(-headLen * 0.47, 0, 0);
    const capR = new THREE.SphereGeometry(plenumR * 0.92, 18, 12);
    capR.scale(0.55, 1, 1);
    capR.translate(headLen * 0.47, 0, 0);
    const runnerGeos = [plenumGeo, capF, capR];

    // Ansaug-Kopfflansch(e) bündig am Zylinderkopf
    const inBankAngles = isMultiBank ? [-halfBankRad, halfBankRad] : [0];
    inBankAngles.forEach((bAng, bIdx) => {
      const inSide = isMultiBank ? (bIdx === 0 ? 1 : -1) : -1;
      const flDist = deckDist + headH * 0.30;
      const flOffY = inSide * (headW * 0.50);
      const qB = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -bAng);
      const fl = new THREE.BoxGeometry(headLen * 0.90, 0.010 * k, boreR * 1.15);
      fl.applyQuaternion(qB);
      fl.translate(
        0,
        Math.sin(bAng) * flDist + Math.cos(bAng) * flOffY - plenumY,
        Math.cos(bAng) * flDist - Math.sin(bAng) * flOffY - plenumZ
      );
      runnerGeos.push(fl);
    });

    for (const cc of cylCoords) {
      const inSide = isMultiBank ? (cc.bankIdx === 0 ? 1 : -1) : -1;
      const portDist = deckDist + headH * 0.30;
      const pPort = new THREE.Vector3(
        cc.x - blockCenterX,
        Math.sin(cc.b) * portDist + Math.cos(cc.b) * (inSide * headW * 0.50) - plenumY,
        Math.cos(cc.b) * portDist - Math.sin(cc.b) * (inSide * headW * 0.50) - plenumZ
      );
      const pArch = isMultiBank
        ? new THREE.Vector3(cc.x - blockCenterX, pPort.y * 0.52, Math.max(pPort.z, -0.02 * k) * 0.45)
        : new THREE.Vector3(cc.x - blockCenterX, pPort.y * 0.24, pPort.z * 0.62);
      const pEnd = new THREE.Vector3(cc.x - blockCenterX, 0, isMultiBank ? 0 : -plenumR * 0.15);
      runnerGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([pPort, pArch, pEnd]), 14, boreR * 0.42, 12, false));
    }
    const skipTallPlenum = isSuper && isMultiBank && !isBoxer;
    if (!skipTallPlenum) {
      addPart(root, merge(runnerGeos), M.alu_guss, {
        partId: 'intake_manifold',
        label: 'Ansaugbrücke / Plenum',
        group: 'Ansaugung',
        workshopGroup: 'intake',
        housing: true,
        pos: [blockCenterX, plenumY, plenumZ],
        explode: [0, isMultiBank ? 0 : -0.15, isMultiBank ? 0.16 : 0.04]
      });
    } else {
      runnerGeos.forEach((g) => g.dispose());
    }

    const tbX = blockCenterX - headLen * 0.47 - 0.028 * k;
    intakePt.set(tbX - 0.028 * k, plenumY, plenumZ);
    addPart(root, new THREE.CylinderGeometry(plenumR * 0.90, plenumR * 0.94, 0.054 * k, 22).rotateZ(Math.PI / 2), M.alu_glatt, {
      partId: 'throttle_body',
      label: 'Drosselklappengehäuse',
      group: 'Ansaugung',
      workshopGroup: 'intake',
      pos: [tbX, plenumY, plenumZ],
      explode: [-0.08, isMultiBank ? 0 : -0.15, isMultiBank ? 0.16 : 0.04]
    });
    addPart(root, new THREE.CylinderGeometry(plenumR * 0.78, plenumR * 0.78, 0.004 * k, 18).rotateZ(Math.PI / 2), M.messing, {
      partId: 'throttle_plate',
      label: 'Drosselklappe (animiert)',
      group: 'Ansaugung',
      workshopGroup: 'intake',
      pos: [tbX, plenumY, plenumZ],
      explode: [-0.08, isMultiBank ? 0 : -0.15, isMultiBank ? 0.16 : 0.04],
      k: { t: 'thr', ax: [0, 1, 0] }
    });
    if (!isTurbo && !isSuper) {
      makePleatedFilterParts(root, M, {
        suffix: '',
        origin: intakePt.clone(),
        dir: new THREE.Vector3(-1, 0, 0),
        neckR: plenumR * 0.86,
        baseR: plenumR * 1.32,
        topR: plenumR * 1.02,
        len: 0.088 * k,
        explode: [-0.14, isMultiBank ? 0 : -0.15, isMultiBank ? 0.16 : 0.04],
        label: 'Sport-Luftfilter (Faltenkegel)'
      });
    }
  } else if (isTurbo || isSuper) {
    // 2-Takt Turbo / Kompressor: skulptiertes, geschlossenes Druckplenum mit gewölbten Endkappen & gebogenen Runners
    const inDist2T = Math.min(deckDist - 0.022 * k, Math.max(twoStrokeCaseR * 1.18, deckDist * 0.60));
    const plenumY = isMultiBank ? 0 : -(boreR * 2.55 + 0.020 * k);
    const plenumZ = isBoxer
      ? boreR * 3.8
      : isMultiBank
        ? (deckDist * Math.cos(halfBankRad) + boreR * 1.05)
        : (inDist2T + boreR * 0.85);
    const plenumR = boreR * 0.62;
    const pSpanMinX = minX - boreR * 0.65;
    const pSpanMaxX = maxX + boreR * 0.65;
    const pLen = Math.max(boreR * 1.8, pSpanMaxX - pSpanMinX);
    const pMidX = (pSpanMinX + pSpanMaxX) * 0.5;
    const plenumGeo = new THREE.CylinderGeometry(plenumR, plenumR * 0.94, pLen, 22).rotateZ(Math.PI / 2);
    plenumGeo.translate(pMidX - blockCenterX, 0, 0);
    const capF = new THREE.SphereGeometry(plenumR, 16, 12);
    capF.scale(0.48, 1, 1);
    capF.translate(pSpanMinX - blockCenterX, 0, 0);
    const capR = new THREE.SphereGeometry(plenumR * 0.94, 16, 12);
    capR.scale(0.48, 1, 1);
    capR.translate(pSpanMaxX - blockCenterX, 0, 0);
    const rGeos = [plenumGeo, capF, capR];
    for (const cc of cylCoords) {
      const inSide = isMultiBank ? (cc.bankIdx === 0 ? 1 : -1) : -1;
      const pPort = new THREE.Vector3(
        cc.x - blockCenterX,
        Math.sin(cc.b) * inDist2T + Math.cos(cc.b) * (inSide * boreR * 1.48) - plenumY,
        Math.cos(cc.b) * inDist2T - Math.sin(cc.b) * (inSide * boreR * 1.48) - plenumZ
      );
      const pArch = isMultiBank
        ? new THREE.Vector3(cc.x - blockCenterX, pPort.y * 0.52, Math.max(pPort.z, -0.02 * k) * 0.45)
        : new THREE.Vector3(cc.x - blockCenterX, pPort.y * 0.35, pPort.z * 0.68);
      const pEnd = new THREE.Vector3(cc.x - blockCenterX, 0, isMultiBank ? 0 : -plenumR * 0.12);
      rGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([pPort, pArch, pEnd]), 12, boreR * 0.36, 12, false));
    }
    addPart(root, merge(rGeos), M.alu_guss, {
      partId: 'intake_manifold',
      label: 'Ladeluft-Plenum (2-Takt Turbo)',
      group: 'Ansaugung',
      workshopGroup: 'intake',
      housing: true,
      pos: [blockCenterX, plenumY, plenumZ],
      explode: [0, isMultiBank ? 0 : -0.14, isMultiBank ? 0.14 : 0.06]
    });
    const tbX = pSpanMinX - 0.026 * k;
    intakePt.set(tbX - 0.028 * k, plenumY, plenumZ);
    addPart(root, new THREE.CylinderGeometry(plenumR * 0.86, plenumR * 0.90, 0.052 * k, 20).rotateZ(Math.PI / 2), M.alu_glatt, {
      partId: 'throttle_body',
      label: 'Drosselklappengehäuse',
      group: 'Ansaugung',
      workshopGroup: 'intake',
      pos: [tbX, plenumY, plenumZ],
      explode: [-0.08, isMultiBank ? 0 : -0.14, isMultiBank ? 0.14 : 0.06]
    });
    addPart(root, new THREE.CylinderGeometry(plenumR * 0.74, plenumR * 0.74, 0.004 * k, 16).rotateZ(Math.PI / 2), M.messing, {
      partId: 'throttle_plate',
      label: 'Drosselklappe (animiert)',
      group: 'Ansaugung',
      workshopGroup: 'intake',
      pos: [tbX, plenumY, plenumZ],
      explode: [-0.08, isMultiBank ? 0 : -0.14, isMultiBank ? 0.14 : 0.06],
      k: { t: 'thr', ax: [0, 1, 0] }
    });

    // Kompakter Sammel-Abgaskrümmer je Bank bündig an der Zylinderwand (null Überhang über Zyl. 1/N!)
    const bankAngles2T = isMultiBank ? [-halfBankRad, halfBankRad] : [0];
    bankAngles2T.forEach((bAng, bIdx) => {
      const sf = bankAngles2T.length > 1 ? `_${bIdx + 1}` : '';
      const exSign = isMultiBank ? (bIdx === 0 ? -1 : 1) : 1;
      const qB = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -bAng);
      const bankCyls2T = cylCoords.filter((cc) => (!isMultiBank || cc.bankIdx === bIdx));
      const exDist = Math.min(deckDist - 0.020 * k, Math.max(twoStrokeCaseR * 1.32, deckDist * 0.68));
      const portOffY = exSign * (boreR * 1.20);
      const logOffY = exSign * (boreR * 1.20 + 0.044 * k);
      const exCol = new THREE.Vector3(
        blockCenterX,
        Math.sin(bAng) * exDist + Math.cos(bAng) * logOffY,
        Math.cos(bAng) * exDist - Math.sin(bAng) * logOffY
      );
      const exRunners = [];
      for (const cc of bankCyls2T) {
        const pPort = new THREE.Vector3(
          cc.x,
          Math.sin(bAng) * exDist + Math.cos(bAng) * portOffY,
          Math.cos(bAng) * exDist - Math.sin(bAng) * portOffY
        );
        const fl = new THREE.BoxGeometry(boreR * 1.05, 0.009 * k, boreR * 0.85);
        fl.applyQuaternion(qB);
        fl.translate(pPort.x, pPort.y, pPort.z);
        exRunners.push(fl);
        const pLog = new THREE.Vector3(
          cc.x,
          Math.sin(bAng) * exDist + Math.cos(bAng) * logOffY,
          Math.cos(bAng) * exDist - Math.sin(bAng) * logOffY
        );
        exRunners.push(makeClosedPipeGeo([pPort, pPort.clone().lerp(pLog, 0.55), pLog], boreR * 0.28, 8, 10));
      }
      const bXs = bankCyls2T.map((cc) => cc.x);
      const logMinX = bXs.length === 1 ? bXs[0] - boreR * 0.65 : Math.min(...bXs);
      const logMaxX = bXs.length === 1 ? bXs[0] + boreR * 0.65 : Math.max(...bXs);
      const logStart = new THREE.Vector3(logMinX, exCol.y, exCol.z);
      const logEnd = new THREE.Vector3(logMaxX, exCol.y, exCol.z);
      exRunners.push(makeClosedPipeGeo([logStart, logEnd], boreR * 0.36, 8, 12));
      addPart(root, merge(exRunners), M.abgas, {
        partId: `exhaust_manifold${sf}`,
        label: `Turbo-Abgaskrümmer (2-Takt)${sf ? ` Bank ${bIdx + 1}` : ''}`,
        group: 'Abgas',
        workshopGroup: 'exhaust',
        explode: [0, exSign * 0.16, 0]
      });
      exhaustPts.push(exCol);
      if (isTurbo) {
        const mirrored = exSign < 0;
        const tQuat = new THREE.Quaternion().setFromAxisAngle(AXIS_X, mirrored ? (-bAng - Math.PI) : -bAng);
        const tPos = new THREE.Vector3(
          blockCenterX,
          Math.sin(bAng) * (exDist - 0.020 * k) + Math.cos(bAng) * (logOffY + exSign * 0.072 * k),
          Math.cos(bAng) * (exDist - 0.020 * k) - Math.sin(bAng) * (logOffY + exSign * 0.072 * k)
        );
        turboMounts.push({
          pos: tPos,
          quat: tQuat,
          scale: 0.92 * k,
          mirrored,
          exCol,
          sideSign: exSign,
          sf: sf || '_1',
          labelSuffix: sf ? ` ${bIdx + 1}` : ''
        });
      }
    });
  }

  // 5. Nebenaggregate & Schwungrad / Zündung
  if (isTwoStroke) {
    // Autentische 2-Takt-Polradzündung (vorne) + Primärtrieb/Kupplung (hinten) — KEIN klobiger PKW-Generator!
    addPart(root, new THREE.CylinderGeometry(0.036 * k, 0.036 * k, 0.018 * k, 18).rotateZ(Math.PI / 2), M.kupfer, {
      partId: 'stator',
      label: 'Stator / Zündspulen',
      group: 'Zündung',
      workshopGroup: 'ignition',
      pos: [frontX + 0.012 * k, 0, 0],
      explode: [-0.08, 0, 0]
    });
    addPart(root, makeHollowCylinderGeo(0.048 * k, 0.039 * k, 0.028 * k, 24).rotateY(Math.PI / 2), M.stahl_dunkel, {
      partId: 'magneto_rotor',
      label: 'Polrad / Schwungmagnet',
      group: 'Zündung',
      workshopGroup: 'ignition',
      pos: [frontX, 0, 0],
      explode: [-0.11, 0, 0],
      k: { t: 'rot', r: 1 }
    });
    addPart(root, new THREE.CylinderGeometry(0.011 * k, 0.011 * k, 0.010 * k, 6).rotateZ(Math.PI / 2), M.stahl, {
      partId: 'magneto_nut',
      label: 'Polradmutter',
      group: 'Zündung',
      workshopGroup: 'ignition',
      pos: [frontX - 0.016 * k, 0, 0],
      explode: [-0.13, 0, 0],
      k: { t: 'rot', r: 1 }
    });
    addPart(root, makeSpokedSprocketGeo(0.025 * k, 0.012 * k, 18, 0.008 * k, 0), M.stahl_dunkel, {
      partId: 'primary_gear',
      label: 'Primärritzel',
      group: 'Antrieb',
      workshopGroup: 'drivetrain',
      pos: [rearX, 0, 0],
      explode: [0.09, 0, 0],
      k: { t: 'rot', r: 1 }
    });
    addPart(root, makeSpokedSprocketGeo(0.056 * k, 0.012 * k, 36, 0.012 * k, 6), M.stahl, {
      partId: 'primary_driven_gear',
      label: 'Kupplungskorb-Zahnrad',
      group: 'Antrieb',
      workshopGroup: 'drivetrain',
      pos: [rearX, -0.072 * k, 0.020 * k],
      explode: [0.11, -0.04, 0],
      k: { t: 'rot', r: -0.333 }
    });
    addPart(root, new THREE.CylinderGeometry(0.048 * k, 0.048 * k, 0.032 * k, 20).rotateZ(Math.PI / 2), M.alu_guss, {
      partId: 'clutch_basket',
      label: 'Kupplungskorb',
      group: 'Antrieb',
      workshopGroup: 'drivetrain',
      pos: [rearX + 0.022 * k, -0.072 * k, 0.020 * k],
      explode: [0.14, -0.04, 0],
      k: { t: 'rot', r: -0.333 }
    });
  } else {
    const accX = accX4T;
    const altYOut = isV ? -Math.max(0.18, Math.sin(halfBankRad) * 0.18 + 0.09) * k : -0.148 * k;
    addAccessoryDrive(root, M, accX, 0, 0, k, isBoxer
      ? { wpY: -0.13 * k, wpZ: 0.02 * k, altY: -0.08 * k, altZ: 0.145 * k }
      : { wpY: -0.055 * k, wpZ: 0.125 * k, altY: altYOut, altZ: 0.030 * k });
    addFlywheelClutchStarter(root, M, rearX, 0, 0, Math.max(0.11, rM * 3.1), k);
  }

  // 6. Aufladung (Spiral-Turbo + Bar-and-Plate-LLK + faltenfreie Ladeluftrohre / Twin-Screw Kompressor)
  if (isTurbo || isSuper) {
    const scTopZ = isTwoStroke
      ? deckDist + boreR * 1.15
      : (isBoxer ? boreR * 5.2 : (camZ4T * Math.cos(isMultiBank ? halfBankRad : 0) + coverH4T + 0.035 * k));
    addForcedInduction(root, M, {
      isTurbo,
      isSuper,
      isTwin,
      isDiesel,
      isMultiBank,
      coreBox: new THREE.Box3(
        new THREE.Vector3(frontX, -blockWidth * 0.52, blockBottomZ),
        new THREE.Vector3(rearX, blockWidth * 0.52, scTopZ)
      ),
      intakePt,
      exhaustPts,
      turboMounts,
      frontX: isTwoStroke ? (frontX - 0.02 * k) : accX4T,
      crankY: 0,
      crankZ: 0,
      k,
      pipeR: boreR * 0.44
    });
  }
}

// =========================================================================
// STERNMOTOR / RADIAL (Hauptpleuel, Nebenpleuel, Stößelstangen, Propeller)
// =========================================================================
function buildRadialCustom(root, M, preset, parts) {
  const count = Math.max(3, Math.min(18, Math.round(preset.cylinders || 7)));
  const boreMm = Math.max(40, Number(preset.boreMm) || 120);
  const strokeMm = Math.max(40, Number(preset.strokeMm) || 130);
  const rMm = strokeMm * 0.5;
  const rodMm = Math.max(rMm * 2.2, Number(preset.rodLengthMm) || 240);
  const rkMm = Math.round(rMm * 0.85);
  const boreR = boreMm * 0.0005;
  const rM = rMm * 0.001;
  const rodM = rodMm * 0.001;
  const compH = boreR * 0.56;
  const skirtH = boreR * 0.65;
  const k = THREE.MathUtils.clamp((boreR * 2) / 0.12, 0.55, 1.45);
  const metaCyl = [];

  for (let i = 0; i < count; i++) {
    const b = (i * TAU) / count;
    const fire = Array.isArray(preset.firingOffsetsDeg) && preset.firingOffsetsDeg[i] !== undefined
      ? preset.firingOffsetsDeg[i]
      : (i * 720) / count;
    if (i === 0) metaCyl.push({ T: 0, b: 0, y0: 0, r: rMm, L: rodMm, fire });
    else metaCyl.push({ T: 0, b, y0: 0, r: rMm, L: Math.max(rMm * 1.4, rodMm - rkMm), fire, rk: rkMm, Lm: rodMm });
  }
  root.userData.meta = { cycle: 720, cyl: metaCyl };

  // Kurbelgehäuse + Nasengehäuse + Ladergehäuse hinten
  addPart(root, new THREE.CylinderGeometry(rM * 2.18, rM * 2.18, 0.18 * k, 32).rotateZ(Math.PI / 2), M.alu_guss, {
    partId: 'crankcase',
    label: 'Sternmotor-Kurbelgehäuse',
    group: 'Block',
    housing: true
  });
  addPart(root, new THREE.CylinderGeometry(rM * 0.88, rM * 1.72, 0.14 * k, 28).rotateZ(Math.PI / 2), M.alu_guss, {
    partId: 'nose_case',
    label: 'Propeller-Getriebegehäuse',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    housing: true,
    pos: [-0.15 * k, 0, 0],
    explode: [-0.12, 0, 0]
  });
  addPart(root, new THREE.CylinderGeometry(rM * 1.92, rM * 1.88, 0.12 * k, 28).rotateZ(Math.PI / 2), M.alu_guss, {
    partId: 'blower_case',
    label: 'Radiallader-Gehäuse',
    group: 'Aufladung',
    workshopGroup: 'supercharger',
    housing: true,
    pos: [0.14 * k, 0, 0],
    explode: [0.12, 0, 0]
  });

  addPart(root, new THREE.CylinderGeometry(0.022 * k, 0.022 * k, 0.28 * k, 16).rotateZ(Math.PI / 2), M.stahl, {
    partId: 'crankshaft_front',
    label: 'Kurbelwelle',
    group: 'Kurbeltrieb',
    pos: [-0.04 * k, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, new THREE.CylinderGeometry(rM * 0.34, rM * 0.34, 0.072 * k, 16).rotateZ(Math.PI / 2), M.stahl, {
    partId: 'crank_pin',
    label: 'Hubzapfen',
    group: 'Kurbeltrieb',
    pos: [0, 0, rM],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, makeHollowCylinderGeo(rkMm * 0.001 + 0.016 * k, rM * 0.34, 0.028 * k, 20).rotateY(Math.PI / 2), M.stahl_dunkel, {
    partId: 'master_rod_flange',
    label: 'Hauptpleuel-Flanschring',
    group: 'Kurbeltrieb',
    pos: [0, 0, rM],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, makeCrankWebGeo(rM, 0.022 * k, 0.026 * k), M.stahl_dunkel, {
    partId: 'counterweight_1',
    label: 'Gegengewicht 1',
    group: 'Kurbeltrieb',
    pos: [-0.028 * k, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, makeSpokedSprocketGeo(rM * 1.32, 0.016 * k, 32, rM * 0.85, 0), M.stahl, {
    partId: 'cam_ring_intake',
    label: 'Nockenring Einlass',
    group: 'Ventiltrieb',
    pos: [-0.095 * k, 0, 0],
    k: { t: 'rot', r: 0.125 }
  });

  // Rotierender 3-Blatt-Propeller + roter Spinner
  const propX = -0.26 * k;
  const bladeLen = (rM + rodM) * 1.38;
  addPart(root, new THREE.CylinderGeometry(0.056 * k, 0.056 * k, 0.072 * k, 22).rotateZ(Math.PI / 2), M.stahl_dunkel, {
    partId: 'propeller_hub',
    label: 'Propellernabe',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [propX, 0, 0],
    explode: [-0.22, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  addPart(root, new THREE.ConeGeometry(0.072 * k, 0.16 * k, 22).rotateZ(Math.PI / 2), M.rot, {
    partId: 'spinner',
    label: 'Propeller-Spinner',
    group: 'Antrieb',
    workshopGroup: 'drivetrain',
    pos: [propX - 0.095 * k, 0, 0],
    explode: [-0.28, 0, 0],
    k: { t: 'rot', r: 1 }
  });
  const makePropBladeGeo = (len, width, thick) => {
    const s = new THREE.Shape();
    s.moveTo(-width * 0.28, 0.02 * k);
    s.lineTo(width * 0.28, 0.02 * k);
    s.quadraticCurveTo(width * 0.62, len * 0.32, width * 0.56, len * 0.68);
    s.quadraticCurveTo(width * 0.42, len * 0.96, 0, len);
    s.quadraticCurveTo(-width * 0.42, len * 0.96, -width * 0.52, len * 0.68);
    s.quadraticCurveTo(-width * 0.58, len * 0.32, -width * 0.28, 0.02 * k);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.38, bevelSize: thick * 0.24, bevelSegments: 2, curveSegments: 10 });
    g.translate(0, 0, -thick * 0.5);
    g.rotateY(Math.PI / 2 + 0.28);
    return g;
  };
  const propBladeShared = makePropBladeGeo(bladeLen, 0.095 * k, 0.011 * k);
  for (let b = 0; b < 3; b++) {
    const ba = (b * TAU) / 3;
    const blade = propBladeShared.clone();
    blade.rotateX(ba);
    addPart(root, blade, M.stahl_dunkel, {
      partId: `propeller_blade_${b + 1}`,
      label: `Propellerblatt ${b + 1}`,
      group: 'Antrieb',
      workshopGroup: 'drivetrain',
      pos: [propX, 0, 0],
      explode: [-0.22, Math.sin(ba) * 0.08, Math.cos(ba) * 0.08],
      k: { t: 'rot', r: 1 }
    });
  }
  propBladeShared.dispose();

  const pistonGeoShared = makePistonGeo(boreR, compH, skirtH, false);
  const valveGeo = makeValveGeo(boreR * 0.26, boreR * 1.08);
  const sprGeo = makeHelicalSpringGeo(boreR * 0.17, boreR * 0.80, 4.0, 0.0018 * k, 28, 1);
  const ringR = rM + rodM + compH + boreR * 0.65;

  for (let i = 0; i < count; i++) {
    const idx = i + 1;
    const c = metaCyl[i];
    const [h0, ph0] = sliderCrank(c, 0);
    const qB = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -c.b);
    const qRod = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -c.b + ph0);
    const py = Math.sin(c.b) * h0 * 0.001;
    const pz = Math.cos(c.b) * h0 * 0.001;
    const cylBot = rM * 1.85;
    const cylTop = rM + rodM + compH + 0.008 * k;
    const barrelH = cylTop - cylBot;
    const barrelMid = (cylBot + cylTop) * 0.5;
    const headDist = cylTop + boreR * 0.44;
    const cy = Math.sin(c.b) * barrelMid;
    const cz = Math.cos(c.b) * barrelMid;
    const hy = Math.sin(c.b) * headDist;
    const hz = Math.cos(c.b) * headDist;
    const exR = [0, Math.sin(c.b) * 0.12, Math.cos(c.b) * 0.12];

    // Dicht verrippter Stahlzylinder lückenlos vom Kurbelgehäuse (rM*1.85) bis über OT (cylTop)
    const cylGeos = [makeHollowCylinderGeo(boreR * 1.12, boreR * 1.005, barrelH, 22)];
    const baseFlange = new THREE.CylinderGeometry(boreR * 1.32, boreR * 1.32, 0.010 * k, 20).rotateX(Math.PI / 2);
    baseFlange.translate(0, 0, rM * 2.16 - barrelMid);
    cylGeos.push(baseFlange);
    const zFinBot = rM * 2.26 - barrelMid;
    const zFinTop = cylTop - 0.010 * k - barrelMid;
    for (let f = 0; f < 9; f++) {
      const fin = new THREE.CylinderGeometry(boreR * 1.38, boreR * 1.38, 0.0032 * k, 22).rotateX(Math.PI / 2);
      fin.translate(0, 0, zFinBot + (f / 8) * Math.max(0.02, zFinTop - zFinBot));
      cylGeos.push(fin);
    }
    addPart(root, merge(cylGeos), M.stahl_dunkel, {
      partId: `cylinder_${idx}`,
      label: `Stern-Zylinder ${idx}`,
      group: 'Block',
      housing: true,
      pos: [0, cy, cz],
      quat: qB,
      explode: exR
    });
    addPart(root, new THREE.CylinderGeometry(boreR * 1.30, boreR * 1.24, boreR * 0.96, 20).rotateX(Math.PI / 2), M.alu_guss, {
      partId: `cylinder_head_${idx}`,
      label: `Zylinderkopf ${idx}`,
      group: 'Zylinderkopf',
      housing: true,
      pos: [0, hy, hz],
      quat: qB,
      explode: [0, Math.sin(c.b) * 0.18, Math.cos(c.b) * 0.18]
    });
    addPart(root, pistonGeoShared.clone(), M.kolben, {
      partId: `piston_${idx}`,
      label: `Kolben ${idx}`,
      group: 'Kurbeltrieb',
      pos: [0, py, pz],
      quat: qB,
      explode: exR,
      k: { t: 'pis', c: i }
    });
    makeConrodParts(root, M, {
      idx: i === 0 ? 1 : idx,
      pos: [0, py, pz],
      quat: qRod,
      rodM: c.L * 0.001,
      boreR,
      explode: [0, Math.sin(c.b) * 0.06, Math.cos(c.b) * 0.06],
      cylIdx: i
    });

    // Einlass- & Auslassventil + Federn + Kipphebel + Stößelrohre
    for (const [isIn, sgn] of [[true, -1], [false, 1]]) {
      const pName = isIn ? 'intake' : 'exhaust';
      const offY = sgn * boreR * 0.34;
      addPart(root, valveGeo.clone(), isIn ? M.stahl : M.abgas, {
        partId: `${pName}_valve_${idx}`,
        label: `${isIn ? 'Einlass' : 'Auslass'}ventil ${idx}`,
        group: 'Ventiltrieb',
        pos: [0, Math.sin(c.b) * (rM + rodM + compH + 0.01) + Math.cos(c.b) * offY, Math.cos(c.b) * (rM + rodM + compH + 0.01) - Math.sin(c.b) * offY],
        quat: qB,
        explode: exR,
        k: { t: 'val', c: i, p: isIn ? 470 : 245, d: 150, l: boreR * 0.18 }
      });
      addPart(root, sprGeo.clone(), M.stahl, {
        partId: `${pName}_valve_spring_${idx}`,
        label: `Ventilfeder ${idx}`,
        group: 'Ventiltrieb',
        pos: [0, Math.sin(c.b) * (rM + rodM + compH + boreR * 0.25) + Math.cos(c.b) * offY, Math.cos(c.b) * (rM + rodM + compH + boreR * 0.25) - Math.sin(c.b) * offY],
        quat: qB,
        explode: exR,
        k: { t: 'spr', c: i, p: isIn ? 470 : 245, d: 150, l: 0.18 }
      });
      addPart(root, new THREE.BoxGeometry(0.056 * k, boreR * 0.24, 0.014 * k), M.stahl, {
        partId: `${pName}_rocker_${idx}`,
        label: `Kipphebel ${idx}`,
        group: 'Ventiltrieb',
        pos: [-0.018 * k, hy + Math.sin(c.b) * boreR * 0.62 + Math.cos(c.b) * offY, hz + Math.cos(c.b) * boreR * 0.62 - Math.sin(c.b) * offY],
        quat: qB,
        explode: exR,
        k: { t: 'rock', c: i, p: isIn ? 470 : 245, d: 150, l: 0.34, a: 'Y' }
      });
      // Glänzendes Stößelschutzrohr von Nockenring bis Kipphebelkasten
      const pCam = new THREE.Vector3(-0.095 * k, Math.sin(c.b) * rM * 1.25 + Math.cos(c.b) * offY * 0.5, Math.cos(c.b) * rM * 1.25 - Math.sin(c.b) * offY * 0.5);
      const pRck = new THREE.Vector3(-0.03 * k, hy + Math.sin(c.b) * boreR * 0.45 + Math.cos(c.b) * offY, hz + Math.cos(c.b) * boreR * 0.45 - Math.sin(c.b) * offY);
      addPart(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([pCam, pRck]), 6, 0.0085 * k, 10, false), M.alu_glatt, {
        partId: `${pName}_pushrod_tube_${idx}`,
        label: `Stößelschutzrohr ${idx}`,
        group: 'Ventiltrieb',
        explode: exR
      });
    }

    // Geschwungenes Ansaugrohr vom Ladergehäuse hinten + Abgasrohr zum Sammelring
    const pIn0 = new THREE.Vector3(0.14 * k, Math.sin(c.b) * rM * 1.65, Math.cos(c.b) * rM * 1.65);
    const pIn1 = new THREE.Vector3(0.11 * k, hy + Math.sin(c.b) * boreR * 0.15, hz + Math.cos(c.b) * boreR * 0.15);
    addPart(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([pIn0, pIn1]), 10, boreR * 0.25, 10, false), M.alu_glatt, {
      partId: `intake_pipe_${idx}`,
      label: `Ansaugrohr ${idx}`,
      group: 'Ansaugung',
      workshopGroup: 'intake',
      explode: [0.12, 0, 0]
    });
    const pEx0 = new THREE.Vector3(0.03 * k, hy, hz);
    const pEx1 = new THREE.Vector3(0.14 * k, Math.sin(c.b) * ringR * 0.90, Math.cos(c.b) * ringR * 0.90);
    addPart(root, makeClosedPipeGeo([pEx0, pEx0.clone().lerp(pEx1, 0.5).add(new THREE.Vector3(0.04 * k, 0, 0)), pEx1], boreR * 0.24, 10, 10), M.abgas, {
      partId: `exhaust_pipe_${idx}`,
      label: `Abgasrohr ${idx}`,
      group: 'Abgas',
      workshopGroup: 'exhaust',
      explode: [0.14, 0, 0]
    });
  }

  // Geteilte Radial-Template-Geometrien freigeben
  pistonGeoShared.dispose();
  valveGeo.dispose();
  sprGeo.dispose();

  // Abgas-Sammelring mit sichtbarem Auslassrohr nach hinten unten + Laderlaufrad
  addPart(root, new THREE.TorusGeometry(ringR * 0.90, 0.036 * k, 12, 48).rotateY(Math.PI / 2), M.abgas, {
    partId: 'exhaust_collector_ring',
    label: 'Abgas-Sammelring',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    pos: [0.14 * k, 0, 0],
    explode: [0.16, 0, 0]
  });
  const tailPts = [
    new THREE.Vector3(0.14 * k, -ringR * 0.32, -ringR * 0.84),
    new THREE.Vector3(0.24 * k, -ringR * 0.38, -ringR * 0.94),
    new THREE.Vector3(0.36 * k, -ringR * 0.42, -ringR * 0.98)
  ];
  addPart(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tailPts), 14, 0.038 * k, 12, false), M.abgas, {
    partId: 'exhaust_tailpipe',
    label: 'Abgas-Endrohr',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    explode: [0.18, 0, -0.05]
  });
  addPart(root, new THREE.TorusGeometry(0.038 * k, 0.005 * k, 8, 20).rotateY(Math.PI / 2), M.abgas, {
    partId: 'exhaust_tailpipe_rim',
    label: 'Endrohr-Kragen',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    pos: [0.36 * k, -ringR * 0.42, -ringR * 0.98],
    explode: [0.18, 0, -0.05]
  });
  addPart(root, makeImpellerGeo(rM * 1.15, 10), M.alu_glatt, {
    partId: 'blower_impeller',
    label: 'Radial-Laderlaufrad',
    group: 'Aufladung',
    workshopGroup: 'supercharger',
    pos: [0.14 * k, 0, 0],
    explode: [0.18, 0, 0],
    k: { t: 'rot', r: 8 }
  });
  addPart(root, new THREE.CylinderGeometry(0.042 * k, 0.042 * k, 0.095 * k, 18).rotateZ(Math.PI / 2), M.alu_guss, {
    partId: 'carb_body',
    label: 'Vergasergehäuse',
    group: 'Kraftstoff',
    workshopGroup: 'fuel',
    housing: true,
    pos: [0.195 * k, 0, -rM * 1.4]
  });
  addPart(root, new THREE.CylinderGeometry(0.036 * k, 0.036 * k, 0.004 * k, 16).rotateZ(Math.PI / 2), M.messing, {
    partId: 'carb_throttle_plate',
    label: 'Vergaser-Drosselklappe',
    group: 'Kraftstoff',
    workshopGroup: 'fuel',
    pos: [0.22 * k, 0, -rM * 1.4],
    k: { t: 'thr', ax: [0, 1, 0] }
  });
  void parts;
}

// =========================================================================
// KREISKOLBEN / WANKEL (Epitrochoid-Gehäuse, passende Seitenplatten, Zuganker)
// =========================================================================
function buildRotaryCustom(root, M, preset, parts) {
  const rotorCount = Math.max(1, Math.min(6, Math.round(preset.cylinders || 2)));
  const R = 0.100;
  const e = 0.015;
  const housingW = 0.074;
  const plateT = 0.024;
  const spacing = housingW + plateT;
  const totalLen = rotorCount * spacing + plateT;
  const k = 0.94;
  const metaCyl = [];

  for (let i = 0; i < rotorCount; i++) {
    const fire = Array.isArray(preset.firingOffsetsDeg) && preset.firingOffsetsDeg[i] !== undefined
      ? preset.firingOffsetsDeg[i]
      : (i * 360) / rotorCount;
    metaCyl.push({ T: 0, b: 0, y0: 0, r: e * 1000, L: R * 1000, fire });
  }
  root.userData.meta = { cycle: 360, cyl: metaCyl };

  const makeEpitrochoidShape = (scale = 1.24, withHole = true) => {
    const outer = new THREE.Shape();
    const inner = new THREE.Path();
    const steps = 96;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * TAU;
      // Ausrichtung konsistent zu case 'orb': (Y = e*sin(cr+T), Z = e*cos(cr+T)) => lange Achse entlang Z
      const ix = e * Math.sin(3 * t) + R * Math.sin(t);
      const iy = e * Math.cos(3 * t) + R * Math.cos(t);
      const ox = ix * scale;
      const oy = iy * scale;
      if (i === 0) {
        outer.moveTo(ox, oy);
        inner.moveTo(ix, iy);
      } else {
        outer.lineTo(ox, oy);
        inner.lineTo(ix, iy);
      }
    }
    outer.closePath();
    if (withHole) {
      inner.closePath();
      outer.holes.push(inner);
    }
    return outer;
  };

  const makeRotorGeo = (depth) => {
    const s = new THREE.Shape();
    const steps = 60;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * TAU;
      const rr = R * 0.80 + Math.cos(3 * t) * R * 0.14;
      // Spitzen bei t = 0°, 120°, 240° ab +Z (iy) konsistent zu apex_seal_*
      const x = rr * Math.sin(t);
      const y = rr * Math.cos(t);
      if (i === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    }
    const hole = new THREE.Path();
    hole.absarc(0, 0, R * 0.25, 0, TAU, true);
    s.holes.push(hole);
    return extrudeYZ(s, depth, 0, 0.002, 2, 10);
  };

  const housingGeo = extrudeYZ(makeEpitrochoidShape(1.24, true), housingW, 0, 0.0015, 1, 8);
  const plateShape = makeEpitrochoidShape(1.24, false);
  const plateBore = new THREE.Path();
  plateBore.absarc(0, 0, R * 0.24, 0, TAU, true);
  plateShape.holes.push(plateBore);
  const plateGeo = extrudeYZ(plateShape, plateT, 0, 0.0015, 1, 8);

  addPart(root, new THREE.CylinderGeometry(0.018, 0.018, totalLen + 0.14, 18).rotateZ(Math.PI / 2), M.stahl, {
    partId: 'eccentric_shaft',
    label: 'Exzenterwelle',
    group: 'Kurbeltrieb',
    explode: [0, 0, -0.08],
    k: { t: 'rot', r: 1 }
  });

  // Konturierte Gusseisen-Seitenplatten (Epitrochoid-Form statt eckiger Kästen!)
  for (let i = 0; i <= rotorCount; i++) {
    const px = (i - rotorCount * 0.5) * spacing;
    addPart(root, plateGeo.clone(), M.grauguss, {
      partId: i === 0 ? 'side_housing_front' : i === rotorCount ? 'side_housing_rear' : `side_housing_mid_${i}`,
      label: `Seitenplatte ${i + 1}`,
      group: 'Block',
      housing: true,
      pos: [px, 0, 0],
      explode: [(i - rotorCount * 0.5) * 0.08, 0, 0]
    });
  }

  // Umlaufende Zuganker (tension_bolts) entlang der Epitrochoid-Außenkontur
  const boltGeos = [];
  for (let b = 0; b < 10; b++) {
    const a = (b * TAU) / 10;
    const by = (e * Math.sin(3 * a) + R * Math.sin(a)) * 1.14;
    const bz = (e * Math.cos(3 * a) + R * Math.cos(a)) * 1.14;
    const bolt = new THREE.CylinderGeometry(0.0045, 0.0045, totalLen + 0.02, 8).rotateZ(Math.PI / 2);
    bolt.translate(0, by, bz);
    boltGeos.push(bolt);
  }
  addPart(root, merge(boltGeos), M.stahl_dunkel, {
    partId: 'tension_bolts',
    label: 'Gehäuse-Zuganker',
    group: 'Block',
    explode: [0, 0, 0]
  });

  const rotorGeo = makeRotorGeo(housingW * 0.90);
  for (let i = 0; i < rotorCount; i++) {
    const idx = i + 1;
    const rx = (i - (rotorCount - 1) * 0.5) * spacing;
    const T = (i * TAU) / rotorCount;
    const oy = Math.sin(T) * e;
    const oz = Math.cos(T) * e;
    const qRotor = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -T / 3);

    addPart(root, housingGeo.clone(), M.alu_guss, {
      partId: `rotor_housing_${idx}`,
      label: `Trochoid-Gehäuse ${idx}`,
      group: 'Block',
      housing: true,
      pos: [rx, 0, 0],
      explode: [(i - (rotorCount - 1) * 0.5) * 0.08, 0, 0.06]
    });
    addPart(root, makeSpokedSprocketGeo(R * 0.24, housingW * 0.35, 18, 0.016, 0), M.messing, {
      partId: `stationary_gear_${idx}`,
      label: `Festes Zahnrad ${idx}`,
      group: 'Block',
      pos: [rx, 0, 0],
      explode: [(i - (rotorCount - 1) * 0.5) * 0.08, 0, -0.05]
    });
    addPart(root, rotorGeo.clone(), M.stahl, {
      partId: `rotor_${idx}`,
      label: `Wankel-Läufer ${idx}`,
      group: 'Kurbeltrieb',
      pos: [rx, oy, oz],
      quat: qRotor,
      explode: [(i - (rotorCount - 1) * 0.5) * 0.08, 0, 0.02],
      k: { t: 'orb', e, T }
    });
    addPart(root, makeSpokedSprocketGeo(R * 0.32, housingW * 0.28, 24, R * 0.26, 0), M.stahl_dunkel, {
      partId: `rotor_gear_${idx}`,
      label: `Läufer-Innenzahnkranz ${idx}`,
      group: 'Kurbeltrieb',
      pos: [rx, oy, oz],
      quat: qRotor,
      explode: [(i - (rotorCount - 1) * 0.5) * 0.08, 0, 0.02],
      k: { t: 'orb', e, T }
    });
    for (let s = 0; s < 3; s++) {
      const sa = (s * TAU) / 3;
      const seal = new THREE.BoxGeometry(housingW * 0.94, 0.008, 0.005);
      seal.translate(0, 0, R * 0.93);
      seal.rotateX(sa);
      addPart(root, seal, M.stahl, {
        partId: `apex_seal_${idx}_${s + 1}`,
        label: `Apex-Dichtleiste ${idx}.${s + 1}`,
        group: 'Kurbeltrieb',
        pos: [rx, oy, oz],
        quat: qRotor,
        explode: [(i - (rotorCount - 1) * 0.5) * 0.08, 0, 0.04],
        k: { t: 'orb', e, T }
      });
    }
    // Leading & Trailing Zündkerze + Spule (deutlich über dem Abgaskrümmer)
    for (const [tag, zOff] of [['leading', 0.018], ['trailing', 0.056]]) {
      addPart(root, new THREE.CylinderGeometry(0.007, 0.007, 0.036, 10), M.keramik, {
        partId: `spark_plug_${tag}_${idx}`,
        label: `Zündkerze ${tag === 'leading' ? 'Leading' : 'Trailing'} ${idx}`,
        group: 'Zündung',
        workshopGroup: 'ignition',
        pos: [rx, R * 1.18, zOff],
        explode: [0, 0.14, 0]
      });
      addPart(root, new THREE.BoxGeometry(0.024, 0.028, 0.018), M.kunststoff, {
        partId: `ignition_coil_${tag}_${idx}`,
        label: `Zündspule ${tag === 'leading' ? 'Leading' : 'Trailing'} ${idx}`,
        group: 'Zündung',
        workshopGroup: 'ignition',
        pos: [rx, R * 1.44, zOff],
        explode: [0, 0.18, 0]
      });
    }
  }

  // Geteilte Wankel-Template-Geometrien freigeben
  housingGeo.dispose();
  plateGeo.dispose();
  rotorGeo.dispose();

  const frontX = -totalLen * 0.5 - 0.035;
  const rearX = totalLen * 0.5 + 0.035;
  addPart(root, buildOilPanGeo(totalLen * 0.96, R * 1.85, 0.056, -R * 1.24, k), M.stahl_dunkel, {
    partId: 'oil_pan',
    label: 'Ölwanne',
    group: 'Schmierung',
    workshopGroup: 'coolingOil',
    housing: true,
    explode: [0, 0, -0.14]
  });

  // Ansaugbrücke mit gebogenen Runners zu jeder Kammer + Fuel-Rail + Injektoren + Drosselklappe
  const intakePt = new THREE.Vector3(frontX - 0.032, -R * 1.62, 0.098);
  const inGeos = [makeClosedPipeGeo([new THREE.Vector3(-totalLen * 0.44, 0, 0), new THREE.Vector3(totalLen * 0.44, 0, 0)], 0.034, 10, 16)];
  const isTurbo = (parts && parts.turboCharger !== undefined)
    ? parts.turboCharger !== 'tc_none'
    : preset.aspiration === 'turbo';
  const isSuper = (parts && parts.superCharger !== undefined)
    ? parts.superCharger !== 'sc_none'
    : preset.aspiration === 'supercharger';
  const exPt = isTurbo ? new THREE.Vector3(0.03, R * 1.98, -R * 0.55) : new THREE.Vector3(0.08, R * 1.92, -R * 0.68);
  const exGeos = [];
  for (let i = 0; i < rotorCount; i++) {
    const rx = (i - (rotorCount - 1) * 0.5) * spacing;
    const inRun = new THREE.CatmullRomCurve3([
      new THREE.Vector3(rx, R * 0.58, -0.062),
      new THREE.Vector3(rx, R * 0.25, -0.032),
      new THREE.Vector3(rx, 0, 0)
    ]);
    inGeos.push(new THREE.TubeGeometry(inRun, 10, 0.019, 10, false));
    if (isTurbo) {
      const exRun = [
        new THREE.Vector3(rx - exPt.x, -R * 0.86, 0.004),
        new THREE.Vector3(rx - exPt.x, -R * 0.35, 0.004),
        new THREE.Vector3(rx - exPt.x, 0, 0)
      ];
      exGeos.push(makeClosedPipeGeo(exRun, 0.020, 10, 10));
    } else {
      const exRun = [
        new THREE.Vector3(rx - exPt.x, -R * 0.84, 0.018),
        new THREE.Vector3(rx - exPt.x, -R * 0.32, 0.022),
        new THREE.Vector3(0, 0, 0.028)
      ];
      exGeos.push(makeClosedPipeGeo(exRun, 0.020, 14, 10));
    }
    addPart(root, new THREE.CylinderGeometry(0.007, 0.006, 0.046, 10).rotateX(Math.PI / 2), M.kunststoff, {
      partId: `fuel_injector_${i + 1}`,
      label: `Einspritzdüse ${i + 1}`,
      group: 'Kraftstoff',
      workshopGroup: 'fuel',
      pos: [rx, -R * 1.24, 0.068],
      explode: [0, -0.14, 0.06]
    });
  }
  if (isTurbo) {
    exGeos.push(makeClosedPipeGeo([new THREE.Vector3(-totalLen * 0.39, 0, 0), new THREE.Vector3(totalLen * 0.39, 0, 0)], 0.026, 8, 14));
  } else {
    // Geschlossener, korrekt orientierter Merge-Sammler (kein schwarzer offener Trichter!)
    const colCone = new THREE.LatheGeometry([
      new THREE.Vector2(0.024, -0.010),
      new THREE.Vector2(0.025, 0.004),
      new THREE.Vector2(0.035, 0.026),
      new THREE.Vector2(0.032, 0.040),
      new THREE.Vector2(0.0, 0.044)
    ], 22);
    colCone.rotateX(Math.PI / 2);
    exGeos.push(colCone);
  }
  addPart(root, new THREE.CylinderGeometry(0.010, 0.010, totalLen * 0.84, 12).rotateZ(Math.PI / 2), M.alu_glatt, {
    partId: 'fuel_rail',
    label: 'Einspritzleiste (Fuel-Rail)',
    group: 'Kraftstoff',
    workshopGroup: 'fuel',
    pos: [0, -R * 1.24, 0.095],
    explode: [0, -0.14, 0.08]
  });
  addPart(root, merge(inGeos), M.alu_guss, {
    partId: 'intake_manifold',
    label: 'Ansaugbrücke',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    housing: true,
    pos: [0, -R * 1.62, 0.098],
    explode: [0, -0.14, 0.05]
  });
  addPart(root, new THREE.CylinderGeometry(0.028, 0.028, 0.052, 18).rotateZ(Math.PI / 2), M.alu_glatt, {
    partId: 'throttle_body',
    label: 'Drosselklappengehäuse',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [frontX, -R * 1.62, 0.098],
    explode: [-0.08, -0.14, 0.05]
  });
  addPart(root, new THREE.CylinderGeometry(0.024, 0.024, 0.004, 16).rotateZ(Math.PI / 2), M.messing, {
    partId: 'throttle_plate',
    label: 'Drosselklappe (animiert)',
    group: 'Ansaugung',
    workshopGroup: 'intake',
    pos: [frontX, -R * 1.62, 0.098],
    explode: [-0.08, -0.14, 0.05],
    k: { t: 'thr', ax: [0, 1, 0] }
  });

  addPart(root, merge(exGeos), M.abgas, {
    partId: 'exhaust_manifold',
    label: 'Abgaskrümmer',
    group: 'Abgas',
    workshopGroup: 'exhaust',
    pos: [exPt.x, exPt.y, exPt.z],
    explode: [0, 0.14, 0]
  });

  addAccessoryDrive(root, M, frontX - 0.022, 0, 0, k, { wpY: 0.04, wpZ: 0.11, altY: -0.14, altZ: -0.065 });
  addFlywheelClutchStarter(root, M, rearX, 0, 0, 0.125, k);

  if (!isTurbo && !isSuper) {
    makePleatedFilterParts(root, M, {
      suffix: '',
      origin: intakePt.clone(),
      dir: new THREE.Vector3(-1, 0, 0),
      neckR: 0.028,
      baseR: 0.046,
      topR: 0.036,
      len: 0.072,
      explode: [-0.12, -0.14, 0.05]
    });
    addVerticalDownpipeCat(root, M, {
      suffix: '',
      topPos: exPt.clone(),
      bottomZ: -R * 1.72,
      pipeR: 0.024,
      sideSign: 1,
      k,
      explode: [0.06, 0.14, -0.04]
    });
  } else {
    const isWankelTwin = Boolean(parts && /twin|quad/.test(parts.turboCharger || ''));
    const wankelTurboMounts = isTurbo
      ? (isWankelTwin
          ? [-0.095, 0.095].map((tx, ti) => ({
              pos: new THREE.Vector3(tx, R * 2.65, ti === 0 ? -0.055 : 0.045),
              quat: new THREE.Quaternion(),
              scale: 0.88,
              mirrored: false,
              exCol: exPt,
              sideSign: 1,
              sf: `_${ti + 1}`,
              labelSuffix: ` ${ti + 1}`
            }))
          : [{
              pos: new THREE.Vector3(0, R * 2.65, -0.055),
              quat: new THREE.Quaternion(),
              scale: 1.08,
              mirrored: false,
              exCol: exPt,
              sideSign: 1,
              sf: '_1',
              labelSuffix: ''
            }])
      : null;
    addForcedInduction(root, M, {
      isTurbo,
      isSuper,
      isTwin: isWankelTwin,
      isDiesel: false,
      isMultiBank: false,
      coreBox: new THREE.Box3(new THREE.Vector3(-totalLen * 0.5, -R * 1.3, -R * 1.35), new THREE.Vector3(totalLen * 0.5, R * 1.3, R * 1.3)),
      intakePt,
      exhaustPts: [exPt],
      turboMounts: wankelTurboMounts,
      frontX: frontX - 0.022,
      crankY: 0,
      crankZ: 0,
      k,
      pipeR: 0.021
    });
  }
}

export function buildCustomEngineModel(preset, parts = null) {
  const M = makeMats();
  const scene = new THREE.Group();
  const root = new THREE.Group();
  root.name = (preset && preset.id) || 'custom-engine';
  root.rotation.x = -Math.PI / 2;
  root.userData = {
    engine: root.name,
    label: (preset && preset.name) || 'Custom-Motor',
    isCustomProcedural: true,
    meta: { cycle: 720, cyl: [] }
  };
  scene.add(root);

  const p = preset || { type: 'inline', cylinders: 4, boreMm: 86, strokeMm: 86, rodLengthMm: 144 };
  if (p.type === 'rotary') {
    buildRotaryCustom(root, M, p, parts);
  } else if (p.type === 'radial') {
    buildRadialCustom(root, M, p, parts);
  } else {
    buildReciprocatingCustom(root, M, p, parts);
  }
  return { scene };
}
