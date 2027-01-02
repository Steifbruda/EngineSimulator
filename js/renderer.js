(function (global) {
  'use strict';

  const EngineSim = (global.EngineSim = global.EngineSim || {});

  function fitCanvas(canvas) {
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(100, Math.round(rect.width));
    const h = Math.max(100, Math.round(rect.height));
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(pw / w, 0, 0, ph / h, 0, 0);
    return { ctx, w, h };
  }

  function strokeColor(stroke, flame, pressureBar) {
    if (flame > 0.08) {
      const a = Math.min(0.96, 0.28 + flame * 0.72);
      return `rgba(255, ${Math.round(140 + flame * 95)}, 35, ${a})`;
    }
    switch (stroke) {
      case 'intake':
        return 'rgba(56, 189, 248, 0.36)';
      case 'compression': {
        const pNorm = Math.min(1, Math.max(0, ((pressureBar || 1) - 1) / 26));
        const r = Math.round(190 + pNorm * 65);
        const g = Math.round(215 - pNorm * 75);
        const b = Math.round(90 - pNorm * 70);
        return `rgba(${r}, ${g}, ${b}, ${(0.22 + pNorm * 0.28).toFixed(2)})`;
      }
      case 'combustion':
        return 'rgba(249, 115, 22, 0.42)';
      case 'exhaust':
        return 'rgba(148, 163, 184, 0.26)';
      default:
        return 'rgba(148, 163, 184, 0.15)';
    }
  }

  const STROKE_LABELS = {
    intake: 'EIN',
    compression: 'VERD',
    combustion: 'ZÜND',
    exhaust: 'AUS'
  };

  class EngineRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.hitZones = [];
      this.turboSpinAngle = 0;
      this.exhaustParticles = [];
      this.intakeParticles = [];
      this.oilParticles = [];
      this.hoveredZone = null;
      this.rockAngle = 0;
      this._wankelContDeg = 0;
      this._wankelPrevCrankDeg = null;
      this._wankelPresetId = null;
    }

    _addHitZone(group, label, x, y, w, h) {
      if (w <= 0 || h <= 0) return;
      this.hitZones.push({ group, label, x, y, w, h });
    }

    getHitZoneAt(x, y) {
      // Iterate in reverse so smaller top-most bolt-ons take priority over larger block/head zones
      for (let i = this.hitZones.length - 1; i >= 0; i--) {
        const z = this.hitZones[i];
        if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
          return z;
        }
      }
      return null;
    }

    render(physics) {
      const { ctx, w, h } = fitCanvas(this.canvas);
      ctx.clearRect(0, 0, w, h);
      this.hitZones = [];

      this._drawGrid(ctx, w, h);

      // Subtle mechanical engine vibration & torque rock
      ctx.save();
      this._applyEngineShake(ctx, w, h, physics);

      const p = physics.preset;
      let anchor;
      if (p.type === 'inline') {
        anchor = this._drawInline(ctx, w, h, physics);
      } else if (p.type === 'v') {
        anchor = this._drawVEngine(ctx, w, h, physics);
      } else if (p.type === 'boxer') {
        anchor = this._drawBoxer(ctx, w, h, physics);
      } else if (p.type === 'radial') {
        anchor = this._drawRadial(ctx, w, h, physics);
      } else if (p.type === 'rotary') {
        anchor = this._drawRotary(ctx, w, h, physics);
      }

      if (anchor) {
        this._drawAttachedParts(ctx, w, h, physics, anchor);
      }
      ctx.restore();

      if (this.hoveredZone) {
        ctx.save();
        const hz = this.hoveredZone;
        ctx.strokeStyle = 'rgba(249, 115, 22, 0.85)';
        ctx.fillStyle = 'rgba(249, 115, 22, 0.08)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.roundRect(hz.x, hz.y, hz.w, hz.h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        const tipW = Math.max(84, hz.label.length * 6.5 + 16);
        const tx = Math.max(8, Math.min(w - tipW - 8, hz.x + hz.w * 0.5 - tipW * 0.5));
        const ty = Math.max(26, hz.y - 22);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.strokeStyle = 'rgba(249, 115, 22, 0.7)';
        ctx.beginPath();
        ctx.roundRect(tx, ty, tipW, 18, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fed7aa';
        ctx.font = '600 10px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`🔧 ${hz.label}`, tx + tipW * 0.5, ty + 12.5);
        ctx.restore();
      }

      if (p.type !== 'inline') {
        this._drawCylinderStrip(ctx, w, h, physics);
      }

      this._drawStatusStrip(ctx, w, h, physics);
    }

    _applyEngineShake(ctx, w, h, physics) {
      if (!physics.ignitionOn && !physics.starterActive && physics.rpm < 40) return;
      const p = physics.preset;
      const rpm = physics.rpm;
      const rad = (physics.crankAngleDeg * Math.PI) / 180;
      const cam = physics.hw ? physics.hw.camOverlap : 0.25;
      // Idle lope & single-cyl shake diminish at high RPM; torque rocks under throttle
      const lowRpmFactor = Math.max(0.12, 1.0 - rpm / 4500);
      const cylFactor = 1.0 / Math.max(1, Math.sqrt(p.cylinders * 0.5));
      const amp = (0.8 + cam * 2.2) * lowRpmFactor * cylFactor + (physics.starterActive ? 1.8 : 0);

      const sx = Math.sin(rad * p.cylinders * 0.5) * amp * 0.7;
      const sy = Math.cos(rad * p.cylinders) * amp * 0.9;
      const targetRock =
        (physics.effectiveThrottle * 0.018 + (physics.torqueNm / Math.max(200, p.peakTorqueNm)) * 0.014) *
        (physics.limiterCutActive ? 0.3 : 1.0);
      this.rockAngle += (targetRock - this.rockAngle) * 0.18;

      ctx.translate(w * 0.5 + sx, h * 0.55 + sy);
      ctx.rotate(this.rockAngle + Math.sin(rad) * amp * 0.0022);
      ctx.translate(-w * 0.5, -h * 0.55);
    }

    _drawGrid(ctx, w, h) {
      ctx.save();
      // Subtle studio vignette behind engine cutaway for visual depth
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.52, Math.min(w, h) * 0.1, w * 0.5, h * 0.52, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(30, 41, 59, 0.32)');
      vig.addColorStop(1, 'rgba(2, 6, 23, 0.45)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
      ctx.lineWidth = 1;
      const step = 28;
      for (let x = step; x < w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = step; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      // Subtle major crosshair axis lines through viewport center
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(0, h * 0.55);
      ctx.lineTo(w, h * 0.55);
      ctx.moveTo(w * 0.5, 0);
      ctx.lineTo(w * 0.5, h);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    _drawStatusStrip(ctx, w, _h, physics) {
      const p = physics.preset;
      ctx.save();
      ctx.font = '600 10.5px Inter, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
      const titleName = w < 460 && p.shortName ? p.shortName : p.name;
      const ts = physics.timeScale !== undefined ? physics.timeScale : 1.0;
      const slowTag = ts < 0.96 ? ` • ⏱ ${ts.toFixed(2)}×` : '';
      ctx.fillText(
        `${titleName} • ${physics.getDisplacementLiters()}L • KW: ${Math.round(physics.crankAngleDeg)}°${slowTag}`,
        12,
        20
      );

      ctx.textAlign = 'right';
      ctx.font = '700 10.5px Inter, system-ui, sans-serif';
      if (physics.damageEnabled && physics.engineSeized) {
        ctx.fillStyle = '#ef4444';
        ctx.fillText('💥 KAPITALER MOTORSCHADEN (OBD-II)', w - 12, 20);
      } else if (!physics.fuelEnabled && physics.rpm > 80) {
        ctx.fillStyle = '#ef4444';
        ctx.fillText('⛽ KRAFTSTOFF ABGESCHALTET', w - 12, 20);
      } else if (physics.launchCutActive) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('LAUNCH CONTROL AKTIV', w - 12, 20);
      } else if (physics.limiterCutActive) {
        ctx.fillStyle = '#ef4444';
        ctx.fillText('BEGRENZER AKTIV', w - 12, 20);
      } else if (physics.vtecActive) {
        ctx.fillStyle = '#f59e0b';
        ctx.fillText('⚡ HIGH-CAM / VTEC AKTIV', w - 12, 20);
      } else if (physics.nosActive) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(`⚡ NOS AKTIV (+${physics.hw.nosPs} PS)`, w - 12, 20);
      } else if (physics.knockLevel > 0.2) {
        ctx.fillStyle = '#f59e0b';
        ctx.fillText('⚠ KLOPFEN ERKANNT', w - 12, 20);
      } else if (physics.starterActive && physics.rpm < Math.max(450, (physics.preset.idleRpm || 800) * 0.82)) {
        ctx.fillStyle = '#f59e0b';
        ctx.fillText('ANLASSER...', w - 12, 20);
      }
      ctx.restore();
    }

    /**
     * Draws physically plumbed bolt-on hardware directly attached to the engine anchor:
     * timing belt/gears, oil pan, flywheel, fuel rail + spray, intake/ITB/throttle,
     * supercharger/turbo/twin-turbo, intercooler loop + BOV, header/cat/muffler + flames.
     */
    _drawAttachedParts(ctx, w, h, physics, anchor) {
      const hw = physics.hw;
      const parts = physics.parts;
      if (!hw || !parts) return;

      const { inX, inY, exX, exY, crankX, crankY, headY, blockBottomY, cylXs } = anchor;
      const glow = physics.headerGlow || 0;
      const crankRad = (physics.crankAngleDeg * Math.PI) / 180;

      ctx.save();

      // 1. Oil Pan (4-Stroke / Rotary) OR Crankcase Scavenging Chamber + Reed Valve (2-Stroke)
      let reedHitRect = null;
      if (physics.preset.isTwoStroke && blockBottomY < h - 32) {
        const scW = Math.min(180, Math.max(66, exX - inX));
        const scX = crankX - scW / 2;
        const scY = crankY - 6;
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = hw.blockColor || '#64748b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(scX, scY, scW, 30, [4, 4, 14, 14]);
        ctx.fill();
        ctx.stroke();

        // Blue fuel-oil premix mist swirling inside crankcase under piston
        const mixAlpha = physics.ignitionOn ? 0.16 + Math.abs(Math.sin(crankRad)) * 0.22 : 0.08;
        ctx.fillStyle = `rgba(56, 189, 248, ${mixAlpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.roundRect(scX + 3, scY + 3, scW - 6, 24, [3, 3, 12, 12]);
        ctx.fill();

        // Animated Reed Valve Cage on left side of crankcase
        const reedOpen = Math.max(0, Math.sin(crankRad + Math.PI)) * (0.3 + physics.effectiveThrottle * 0.7);
        ctx.strokeStyle = parts.twoStrokeReeds === 'reed_carbon' ? '#38bdf8' : parts.twoStrokeReeds === 'reed_vforce' ? '#f59e0b' : '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(scX - 2, scY + 12);
        ctx.lineTo(scX + 10, scY + 12 - reedOpen * 7);
        ctx.moveTo(scX - 2, scY + 18);
        ctx.lineTo(scX + 10, scY + 18 + reedOpen * 7);
        ctx.stroke();
        reedHitRect = { x: scX - 10, y: scY + 4, w: 24, h: 22 };
      } else if (physics.preset.type !== 'radial' && blockBottomY < h - 32) {
        const panW = Math.min(200, Math.max(76, exX - inX - 6));
        const panX = crankX - panW / 2;
        const panBaseY = physics.preset.type === 'rotary' ? blockBottomY - 4 : crankY + 18;
        const panY = Math.min(h - 38, panBaseY);
        const sumpGrad = ctx.createLinearGradient(panX, panY, panX, panY + 22);
        sumpGrad.addColorStop(0, '#1e293b');
        sumpGrad.addColorStop(1, '#090d16');
        ctx.fillStyle = sumpGrad;
        ctx.strokeStyle = parts.oilSystem === 'oil_drysump' ? '#38bdf8' : '#334155';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(panX, panY);
        ctx.lineTo(panX + panW, panY);
        ctx.lineTo(panX + panW - 14, panY + 21);
        ctx.lineTo(panX + 14, panY + 21);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Sump cooling fins on performance/baffled pans
        if (parts.oilSystem !== 'oil_stock') {
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 1;
          for (let fx = panX + 20; fx < panX + panW - 18; fx += 8) {
            ctx.beginPath();
            ctx.moveTo(fx, panY + 21);
            ctx.lineTo(fx, panY + 24);
            ctx.stroke();
          }
        }

        // Dynamic sloshing oil reservoir + oil pickup tube
        const slosh = Math.sin(crankRad * 2) * 1.4 + (physics.effectiveThrottle * 2.5);
        ctx.fillStyle = parts.oilSystem === 'oil_drysump' ? 'rgba(217, 119, 6, 0.16)' : 'rgba(217, 119, 6, 0.34)';
        ctx.beginPath();
        ctx.moveTo(panX + 15, panY + 11 - slosh * 0.4);
        ctx.lineTo(panX + panW - 15, panY + 11 + slosh * 0.4);
        ctx.lineTo(panX + panW - 15, panY + 20);
        ctx.lineTo(panX + 15, panY + 20);
        ctx.closePath();
        ctx.fill();

        // Animated golden crankcase oil splash mist when running
        const tsOil = physics.timeScale !== undefined ? Math.max(0.02, physics.timeScale) : 1.0;
        if (physics.rpm > 120 && Math.random() < Math.min(0.9, 0.25 + physics.rpm / 6000) * tsOil) {
          this.oilParticles.push({
            x: crankX + (Math.random() - 0.5) * (panW * 0.65),
            y: crankY + 6 + (Math.random() - 0.5) * 10,
            vx: Math.cos(crankRad) * (1.2 + Math.random() * 1.8),
            vy: -Math.abs(Math.sin(crankRad)) * 1.8 - 0.4,
            life: 1.0,
            fade: 0.08,
            colorRgb: '245, 158, 11',
            alphaScale: 0.55,
            baseSize: 1.3,
            growSize: 0.4
          });
        }
        this._updateParticles(ctx, this.oilParticles, 'rgba(245, 158, 11, ', 0.08, 36, tsOil);
        this._addHitZone('coolingOil', 'Ölwanne & Kühlung', panX, panY, panW, 24);
      }

      // 2. Flywheel disk & Timing Gear / Cam Belt / Pushrod Architecture on left crank side
      const fwThickness = Math.max(3, Math.round(7 * (hw.flywheelScale || 1)));
      ctx.fillStyle = hw.flywheelScale < 0.7 ? '#38bdf8' : '#475569';
      ctx.fillRect(inX - 10 - fwThickness, crankY - 22, fwThickness, 44);
      // Starter ring gear teeth along flywheel edge
      ctx.fillStyle = '#94a3b8';
      for (let fy = crankY - 20; fy <= crankY + 18; fy += 5) {
        const shiftFy = ((fy + (physics.crankAngleDeg * 0.25)) % 44) - 22;
        ctx.fillRect(inX - 11 - fwThickness, crankY + shiftFy, 1.5, 2.5);
      }

      const vtKind = hw.valvetrainKind || 'dohc';
      const camY = Math.max(36, headY - 12);
      if (!physics.preset.isTwoStroke && physics.preset.type !== 'rotary') {
        const beltX = Math.max(24, inX - 8);

        if (vtKind === 'ohv') {
          // OHV Pushrod engine: low cam gear driven off crank + oscillating angled pushrod
          const lowCamY = crankY - 28;
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(beltX, crankY);
          ctx.lineTo(beltX, lowCamY);
          ctx.stroke();
          this._drawGearWheel(ctx, beltX, lowCamY, 8.5, crankRad * 0.5, '#f59e0b');
          this._drawGearWheel(ctx, beltX, crankY, 7, crankRad, '#94a3b8');

          const rodLift = Math.sin(crankRad * 0.5) * 4;
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(beltX + 3, lowCamY - 5 + rodLift);
          ctx.lineTo(beltX + 12, camY + 6 + rodLift);
          ctx.stroke();
        } else if (vtKind === 'freevalve') {
          // Camless Freevalve pneumatic actuator rail (no belt!)
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(beltX - 8, camY - 6, 16, 12, 3);
          ctx.fill();
          ctx.stroke();
          this._drawGearWheel(ctx, beltX, crankY, 7.5, crankRad, '#94a3b8');
        } else {
          // SOHC / DOHC / Desmo: Timing belt + tensioner idler + single or twin cam sprockets
          const isTwinCam = vtKind === 'dohc' || vtKind === 'desmo';
          const cam1X = isTwinCam ? beltX - 7 : beltX;
          const cam2X = isTwinCam ? beltX + 11 : beltX;
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 4.2;
          ctx.beginPath();
          ctx.moveTo(beltX - 6, crankY);
          ctx.lineTo(cam1X - 5, camY);
          if (isTwinCam) ctx.lineTo(cam2X + 5, camY);
          else ctx.lineTo(beltX + 6, camY);
          ctx.lineTo(beltX + 6, crankY);
          ctx.stroke();

          // Moving timing belt teeth along both belt runs
          const beltLen = Math.max(20, crankY - camY);
          const toothStep = 8;
          const beltOffset = ((physics.crankAngleDeg / 360) * 24) % toothStep;
          ctx.fillStyle = '#64748b';
          for (let d = beltOffset; d < beltLen; d += toothStep) {
            ctx.fillRect(beltX - 9, camY + d, 2.5, 3);
            ctx.fillRect(beltX + 6.5, crankY - d, 2.5, 3);
          }

          // Tensioner pulley halfway up the timing run
          const tensY = (crankY + camY) * 0.54;
          this._drawGearWheel(ctx, beltX + 10, tensY, 5, -crankRad * 1.8, '#64748b');

          if (isTwinCam) {
            const camCol = physics.vtecActive ? '#f59e0b' : vtKind === 'desmo' ? '#f87171' : '#cbd5e1';
            this._drawGearWheel(ctx, cam1X, camY, 9.5, crankRad * 0.5, camCol);
            this._drawGearWheel(ctx, cam2X, camY, 9.5, crankRad * 0.5 + 0.4, '#cbd5e1');
          } else {
            this._drawGearWheel(ctx, beltX, camY, 11, crankRad * 0.5, physics.vtecActive ? '#f59e0b' : '#cbd5e1');
          }
          this._drawGearWheel(ctx, beltX, crankY, 7.5, crankRad, '#94a3b8');
        }
      }

      // Internals hitzone for ALL architectures (4-stroke, 2-stroke, and Wankel)
      const internalsLabel =
        physics.preset.type === 'rotary'
          ? 'Gehäuse, Porting & Apex-Seals'
          : physics.preset.isTwoStroke
          ? 'Zylinder, Porting & Kurbeltrieb'
          : 'Kopf, Nocken & Kurbeltrieb';
      const internalsTop = physics.preset.type === 'rotary' ? Math.max(24, headY - 26) : camY - 16;
      const internalsBot =
        physics.preset.type === 'rotary'
          ? Math.max(crankY + 22, blockBottomY - 6)
          : crankY + 22;
      this._addHitZone(
        'internals',
        internalsLabel,
        inX - 18,
        internalsTop,
        Math.max(40, exX - inX + 36),
        Math.max(40, internalsBot - internalsTop)
      );
      if (reedHitRect) {
        this._addHitZone('intake', '2T Membranblock', reedHitRect.x, reedHitRect.y, reedHitRect.w, reedHitRect.h);
      }

      // 3. Ignition Coils (Gasoline) OR High-Pressure Stainless Common-Rail Bar (Diesel) on top of head
      if (cylXs && cylXs.length > 0 && physics.preset.type === 'inline') {
        if (physics.preset.fuelType === 'diesel') {
          const leftRail = Math.min(...cylXs) - 10;
          const rightRail = Math.max(...cylXs) + 10;
          ctx.fillStyle = '#94a3b8';
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(leftRail, headY - 26, rightRail - leftRail, 6, 3);
          ctx.fill();
          ctx.stroke();
          for (const cx of cylXs) {
            ctx.strokeStyle = '#34d399';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(cx, headY - 20);
            ctx.lineTo(cx, headY - 12);
            ctx.stroke();
          }
        } else {
          const coilColor =
            parts.ignitionSystem === 'ign_cdi' || parts.ignitionSystem === 'ign_magneto'
              ? '#f59e0b'
              : parts.ignitionSystem === 'ign_cop' || parts.ignitionSystem === 'ign_redtop'
              ? '#ef4444'
              : parts.ignitionSystem === 'ign_iridium'
              ? '#38bdf8'
              : '#475569';
          for (const cx of cylXs) {
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(cx - 6, headY - 22, 12, 10);
            ctx.fillStyle = coilColor;
            ctx.fillRect(cx - 5, headY - 23, 10, 5);
          }
        }
      }

      // 4. Anodized Fuel Rail + Regulator Gauge + Injectors + Pulsing Fuel Spray Cone
      const injColor =
        parts.injectors === 'inj_2600' || parts.injectors === 'inj_1700'
          ? '#ef4444'
          : parts.injectors === 'inj_1200'
          ? '#f59e0b'
          : parts.injectors === 'inj_850'
          ? '#a855f7'
          : parts.injectors === 'inj_550'
          ? '#f97316'
          : '#38bdf8';

      const injX = Math.max(20, inX - 18);
      const injY = headY + 6;
      const avgIntake = physics.cylinderStates.reduce((acc, s) => Math.max(acc, s.intakeLift), 0);

      if (hw.isCarbureted) {
        // Mechanical Carburetor (Vergaser): Aluminum Venturi throat, brass float bowl, choke flap & accel pump spray
        const carbX = injX - 8;
        const carbY = headY + 18;
        // Brass float bowl underneath
        ctx.fillStyle = '#b45309';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(carbX, carbY + 6, 18, 13, 3);
        ctx.fill();
        ctx.stroke();
        // Fuel sight glass inside float bowl
        const floatShift = ((physics.ecu && physics.ecu.carb ? physics.ecu.carb.floatLevelMm : 0) / 3) * 2;
        ctx.fillStyle = physics.fuelEnabled ? 'rgba(250, 204, 21, 0.72)' : 'rgba(15, 23, 42, 0.8)';
        ctx.fillRect(carbX + 4, carbY + 11 - floatShift, 10, Math.max(2, 6 + floatShift));

        // Cast aluminum carburetor throat + brass air horn
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(carbX - 2, carbY - 9, 22, 16, 3);
        ctx.fill();
        ctx.stroke();

        // Brass choke plate (rotates closed as chokePct -> 100%)
        const chokeFrac = physics.ecu && physics.ecu.carb ? physics.ecu.carb.chokePct / 100 : 0;
        const chokeAng = chokeFrac * (Math.PI * 0.44);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(carbX + 2 - Math.cos(chokeAng) * 5, carbY - 1 - Math.sin(chokeAng) * 5);
        ctx.lineTo(carbX + 2 + Math.cos(chokeAng) * 5, carbY - 1 + Math.sin(chokeAng) * 5);
        ctx.stroke();

        // Venturi mechanical fuel mist + bright amber Accelerator Pump shot
        if (physics.ignitionOn && physics.fuelEnabled && physics.rpm > 140) {
          const carbAlpha = Math.min(0.88, 0.18 + physics.effectiveThrottle * 0.65 + physics.accelPumpPulse * 0.35);
          ctx.fillStyle = physics.accelPumpPulse > 0.25 ? `rgba(251, 191, 36, ${carbAlpha})` : `rgba(56, 189, 248, ${carbAlpha * 0.8})`;
          ctx.beginPath();
          ctx.moveTo(carbX + 16, carbY - 1);
          ctx.lineTo(inX + 6, carbY - 8);
          ctx.lineTo(inX + 6, carbY + 7);
          ctx.closePath();
          ctx.fill();
        }
        this._addHitZone('fuel', 'Vergaser & Bedüsung', carbX - 6, carbY - 12, 32, 34);
      } else {
        // Electronic Fuel Injection: Braided fuel feed line + anodized rail + mini pressure gauge + injector spray
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(injX + 1, injY - 8);
        ctx.lineTo(injX + 1, injY - 18);
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(injX + 1, injY - 21, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(injX - 2, injY - 8, 6, 16);
        ctx.fillStyle = injColor;
        ctx.fillRect(injX, injY - 3, 13, 6);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1;
        ctx.strokeRect(injX, injY - 3, 13, 6);

        // Fuel mist spray synchronized to cylinder intake/injection
        if (physics.ignitionOn && physics.fuelEnabled && physics.rpm > 140 && !physics.limiterCutActive && avgIntake > 0.15) {
          const sprayAlpha = Math.min(0.85, avgIntake * (0.4 + physics.effectiveThrottle * 0.65));
          const sprayColor = parts.fuelType === 'e85' || parts.fuelType === 'methanol' ? `rgba(52, 211, 153, ${sprayAlpha})` : `rgba(56, 189, 248, ${sprayAlpha})`;
          ctx.fillStyle = sprayColor;
          ctx.beginPath();
          ctx.moveTo(injX + 12, injY);
          ctx.lineTo(inX + 6, injY - 7);
          ctx.lineTo(inX + 6, injY + 7);
          ctx.closePath();
          ctx.fill();
        }
        this._addHitZone('fuel', 'Einspritzung & Kraftstoff', injX - 6, injY - 26, 26, 36);
      }

      // 5. Intake System (Intake Manifold -> Throttle Body -> Filter / ITB) on LEFT
      const manColor =
        parts.intakeManifold === 'carbon_plenum'
          ? '#1e293b'
          : parts.intakeManifold === 'alu_highflow'
          ? '#94a3b8'
          : '#334155';
      const pipeStartX = Math.max(48, inX - 22);
      const pipeY = headY + 18;
      const plenumX = Math.max(18, pipeStartX - 42);

      if (!hw.isCarbureted) {
        // Runner pipe into cylinder head
        ctx.strokeStyle = manColor;
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(inX, pipeY);
        ctx.lineTo(plenumX + 20, pipeY);
        ctx.stroke();
      }

      if (parts.airFilter === 'itb' || hw.itbInstalled) {
        // Gleaming ITB Velocity Stacks + individual butterfly plates
        const butterflyOpen = physics.effectiveThrottle * (Math.PI * 0.45);
        for (let k = 0; k < 3; k++) {
          const sx = plenumX + 8;
          const sy = pipeY - 12 + k * 12;
          ctx.fillStyle = '#cbd5e1';
          ctx.beginPath();
          ctx.moveTo(sx - 16, sy - 4);
          ctx.lineTo(sx + 8, sy - 2);
          ctx.lineTo(sx + 8, sy + 2);
          ctx.lineTo(sx - 16, sy + 4);
          ctx.closePath();
          ctx.fill();
          // Butterfly valve
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx - 4 - Math.sin(butterflyOpen) * 3, sy - Math.cos(butterflyOpen) * 3);
          ctx.lineTo(sx - 4 + Math.sin(butterflyOpen) * 3, sy + Math.cos(butterflyOpen) * 3);
          ctx.stroke();
        }
      } else {
        // Plenum chamber (with carbon weave or TIG weld details)
        ctx.fillStyle = manColor;
        ctx.strokeStyle = parts.intakeManifold === 'carbon_plenum' ? '#475569' : '#64748b';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(plenumX, pipeY - 14, 28, 28, 6);
        ctx.fill();
        ctx.stroke();

        if (parts.intakeManifold === 'carbon_plenum') {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
          ctx.lineWidth = 1;
          for (let cw = -10; cw < 28; cw += 5) {
            ctx.beginPath();
            ctx.moveTo(plenumX + Math.max(2, cw), pipeY - 12);
            ctx.lineTo(plenumX + Math.min(26, cw + 12), pipeY + 12);
            ctx.stroke();
          }
        } else if (parts.intakeManifold === 'alu_highflow') {
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(plenumX + 14, pipeY - 13);
          ctx.lineTo(plenumX + 14, pipeY + 13);
          ctx.stroke();
        }

        // Throttle Body + rotating brass butterfly valve
        const tbX = plenumX - 10;
        const tbY = pipeY;
        ctx.fillStyle = '#475569';
        ctx.fillRect(tbX - 6, tbY - 7, 16, 14);
        const plateAngle = (1 - physics.effectiveThrottle) * (Math.PI * 0.46);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(tbX + 2 - Math.cos(plateAngle) * 5, tbY - Math.sin(plateAngle) * 5);
        ctx.lineTo(tbX + 2 + Math.cos(plateAngle) * 5, tbY + Math.sin(plateAngle) * 5);
        ctx.stroke();

        // Air Filter on throttle inlet (unless routed from Intercooler/Turbo)
        if (!hw.hasTurbo && !hw.hasSuper) {
          const fx = Math.max(12, tbX - 24);
          if (parts.airFilter === 'open_cone' || parts.airFilter === 'carbon_cai' || parts.airFilter === 'dual_cone' || parts.airFilter === 'turbo_velocity') {
            ctx.fillStyle = parts.airFilter === 'carbon_cai' ? '#1e293b' : '#dc2626';
            ctx.beginPath();
            ctx.moveTo(tbX - 6, tbY - 6);
            ctx.lineTo(fx, tbY - 11);
            ctx.lineTo(fx, tbY + 11);
            ctx.lineTo(tbX - 6, tbY + 6);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 1.3;
            ctx.stroke();
            // Pleated cone ribs
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
            ctx.lineWidth = 1;
            for (let pf = fx + 4; pf < tbX - 8; pf += 4) {
              ctx.beginPath();
              ctx.moveTo(pf, tbY - 8);
              ctx.lineTo(pf, tbY + 8);
              ctx.stroke();
            }
          } else {
            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = parts.airFilter === 'sport_panel' ? '#ef4444' : '#475569';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.roundRect(fx - 4, tbY - 11, 22, 22, 3);
            ctx.fill();
            ctx.stroke();
          }
        }
      }

      // Animated blue intake suction particles rushing left-to-right into intake
      const ts = physics.timeScale !== undefined ? Math.max(0.02, physics.timeScale) : 1.0;
      if (physics.ignitionOn && physics.rpm > 180) {
        if (Math.random() < (0.35 + physics.effectiveThrottle * 0.55) * ts) {
          this.intakeParticles.push({
            x: Math.max(8, plenumX - 26),
            y: pipeY + (Math.random() - 0.5) * 10,
            vx: 1.8 + physics.effectiveThrottle * 3.8 + physics.boostBar * 1.5,
            life: 1.0
          });
        }
      }
      this._updateParticles(ctx, this.intakeParticles, 'rgba(56, 189, 248, ', 0.055, 45, ts);
      this._addHitZone('intake', 'Ansaugung & Luftfilter', Math.max(4, plenumX - 38), pipeY - 22, 68, 44);

      // 6. Supercharger (Kompressor) with architecture-accurate housing, rotors/scoop & belt
      const scX = Math.max(26, plenumX + 8);
      const scY = Math.max(46, pipeY - 36);
      if (hw.hasSuper) {
        const sKind = hw.superKind || 'roots';

        // Ribbed drive belt from crank pulley to supercharger pulley
        ctx.strokeStyle = sKind === 'blower' ? '#1e293b' : '#334155';
        ctx.lineWidth = sKind === 'blower' ? 4.5 : 3;
        ctx.beginPath();
        ctx.moveTo(scX - 6, scY);
        ctx.lineTo(inX - 8, crankY);
        ctx.stroke();

        if (sKind === 'centrifugal') {
          // ProCharger snail volute + spinning impeller wheel
          ctx.fillStyle = '#334155';
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(scX, scY, 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          this._drawGearWheel(ctx, scX, scY, 10, crankRad * 2.8, '#38bdf8');
        } else {
          // Roots / Twin-Screw / 14-71 Blower housing with visible meshing rotors
          ctx.fillStyle = sKind === 'blower' ? '#475569' : '#334155';
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.roundRect(scX - 18, scY - 12, 36, 22, 5);
          ctx.fill();
          ctx.stroke();

          // Optional Chrome Blower Bug-Catcher Hat with 3 red butterflies for 14-71 Drag Blower
          if (sKind === 'blower') {
            ctx.fillStyle = '#cbd5e1';
            ctx.beginPath();
            ctx.roundRect(scX - 21, scY - 22, 26, 11, 3);
            ctx.fill();
            const bAng = (1 - physics.effectiveThrottle) * (Math.PI * 0.42);
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 2;
            for (let b = 0; b < 3; b++) {
              const bx = scX - 17 + b * 6;
              const by = scY - 17;
              ctx.beginPath();
              ctx.moveTo(bx - Math.cos(bAng) * 2.5, by - Math.sin(bAng) * 2.5);
              ctx.lineTo(bx + Math.cos(bAng) * 2.5, by + Math.sin(bAng) * 2.5);
              ctx.stroke();
            }
          }

          // Twin meshing rotor lobes inside compressor housing
          this._drawGearWheel(ctx, scX - 7, scY - 1, 7, crankRad * 1.8, '#f59e0b');
          this._drawGearWheel(ctx, scX + 7, scY - 1, 7, -crankRad * 1.8 + 0.78, '#cbd5e1');
        }
        this._addHitZone('supercharger', 'Kompressor-System', scX - 22, scY - 24, 44, 38);
      }

      // 7. Exhaust Header -> Turbo -> Intercooler -> Downpipe/Cat -> Muffler -> Tailpipe Flames
      const headerColor = glow > 0.05
        ? `rgb(${Math.round(125 + glow * 130)}, ${Math.round(115 - glow * 35 + glow * 65)}, ${Math.round(125 - glow * 105)})`
        : parts.header === 'hdr_cast'
        ? '#475569'
        : '#94a3b8';

      const hdrY = headY + 18;
      const colX = Math.min(w - 72, exX + 34);
      const colY = hdrY + 14;

      if (glow > 0.15) {
        ctx.shadowColor = `rgba(249, 115, 22, ${glow * 0.85})`;
        ctx.shadowBlur = 14 * glow;
      }

      // Header runners (4-Stroke tubular vs cast) OR Segmented Resonance Expansion Chamber (2-Stroke!)
      if (physics.preset.isTwoStroke) {
        const pipeColor =
          parts.twoStrokePipe === 'pipe_gp_cone'
            ? '#c084fc'
            : parts.twoStrokePipe === 'pipe_hydro'
            ? '#cbd5e1'
            : '#64748b';
        ctx.fillStyle = glow > 0.12 ? headerColor : '#1e293b';
        ctx.strokeStyle = glow > 0.2 ? '#fb923c' : pipeColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(exX, hdrY - 4);
        ctx.lineTo(exX + 18, hdrY - 8);
        ctx.lineTo(exX + 42, hdrY - 14);
        ctx.lineTo(colX + 6, colY - 2);
        ctx.lineTo(colX + 6, colY + 6);
        ctx.lineTo(exX + 42, hdrY + 14);
        ctx.lineTo(exX + 18, hdrY + 6);
        ctx.lineTo(exX, hdrY + 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Hand-welded cone rings on GP/Hydro expansion chamber
        if (parts.twoStrokePipe === 'pipe_gp_cone' || parts.twoStrokePipe === 'pipe_hydro') {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
          ctx.lineWidth = 1;
          for (const rx of [12, 24, 34, 42]) {
            const xWeld = exX + rx;
            const halfH = rx < 28 ? 6 + rx * 0.18 : 13 - (rx - 28) * 0.28;
            ctx.beginPath();
            ctx.moveTo(xWeld, hdrY - halfH);
            ctx.lineTo(xWeld, hdrY + halfH);
            ctx.stroke();
          }
        }
      } else {
        ctx.strokeStyle = headerColor;
        ctx.lineWidth = parts.header === 'hdr_cast' ? 10 : 5.5;
        ctx.lineCap = 'round';
        if (parts.header === 'hdr_cast') {
          ctx.beginPath();
          ctx.moveTo(exX, hdrY);
          ctx.lineTo(colX, colY);
          ctx.stroke();
        } else {
          for (let r = 0; r < 2; r++) {
            ctx.beginPath();
            ctx.moveTo(exX, hdrY - 5 + r * 10);
            ctx.bezierCurveTo(exX + 18, hdrY - 12 + r * 16, colX - 10, colY - 8 + r * 8, colX, colY);
            ctx.stroke();
          }
        }
      }
      ctx.shadowBlur = 0;

      // Turbocharger(s) bolted right onto exhaust collector!
      let downpipeStartX = colX;
      let downpipeStartY = colY;
      let turboOutletX = colX + 4;
      let turboOutletY = colY + 6;

      if (hw.hasTurbo) {
        if (physics.rpm > 10 || physics.turboSpool > 0.005) {
          this.turboSpinAngle += (Math.min(0.08, physics.rpm / 12000) + physics.turboSpool * 0.95) * ts;
        }
        const isBig = hw.turboId === 'big_turbo' || hw.turboId === 'single_gtx35';
        const tcOpt = hw.turboId && EngineSim.findPartOption ? EngineSim.findPartOption('turboCharger', hw.turboId) : null;
        const isTwin = Boolean(hw.isTwinTurbo || hw.turboVisual === 'twin' || (tcOpt && tcOpt.visualKind === 'twin'));
        const turboR = isBig ? 21 : 16;
        const tX = colX + 4;
        const tY = colY - 4;
        turboOutletX = tX;
        turboOutletY = tY + turboR * 0.6;

        // Draw primary (and second snail if Twin-Turbo) with volute, V-band, and 8 billet blades
        const snails = isTwin ? [{ x: tX, y: tY - 12, r: 13 }, { x: tX + 6, y: tY + 14, r: 13 }] : [{ x: tX, y: tY, r: turboR }];
        for (const sn of snails) {
          // Hot cast-iron turbine scroll behind compressor
          const turbGrad = ctx.createRadialGradient(sn.x - 5, sn.y + 4, 2, sn.x - 5, sn.y + 4, sn.r);
          turbGrad.addColorStop(0, glow > 0.15 ? `rgba(251, 146, 60, ${0.65 + glow * 0.35})` : '#475569');
          turbGrad.addColorStop(1, glow > 0.15 ? `rgba(154, 52, 18, ${0.7 + glow * 0.3})` : '#1e293b');
          ctx.fillStyle = turbGrad;
          ctx.beginPath();
          ctx.arc(sn.x - 5, sn.y + 3, sn.r * 0.92, 0, Math.PI * 2);
          ctx.fill();

          // Machined aluminum compressor housing gradient
          const compGrad = ctx.createRadialGradient(sn.x - 3, sn.y - 3, 2, sn.x, sn.y, sn.r);
          compGrad.addColorStop(0, '#334155');
          compGrad.addColorStop(0.7, '#1e293b');
          compGrad.addColorStop(1, '#475569');
          ctx.fillStyle = compGrad;
          ctx.strokeStyle = glow > 0.25 ? '#fb923c' : '#cbd5e1';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sn.x, sn.y, sn.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Inner compressor inlet shroud + 8 curved billet impeller blades
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(sn.x, sn.y, sn.r * 0.7, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.4;
          for (let b = 0; b < 8; b++) {
            const ang = this.turboSpinAngle + (b * Math.PI) / 4;
            const midAng = ang + 0.32;
            const rIn = sn.r * 0.68;
            ctx.beginPath();
            ctx.moveTo(sn.x, sn.y);
            ctx.quadraticCurveTo(
              sn.x + Math.cos(midAng) * (rIn * 0.55),
              sn.y + Math.sin(midAng) * (rIn * 0.55),
              sn.x + Math.cos(ang) * rIn,
              sn.y + Math.sin(ang) * rIn
            );
            ctx.stroke();
          }
          // Billet hub nut
          ctx.fillStyle = '#e2e8f0';
          ctx.beginPath();
          ctx.arc(sn.x, sn.y, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        this._addHitZone('turbo', 'Turbolader & Wastegate', tX - turboR - 14, tY - turboR - 14, turboR * 2 + 24, turboR * 2 + 30);

        // Braided stainless oil-feed line into turbo CHRA
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(tX - 4, tY - turboR);
        ctx.lineTo(tX - 10, tY - turboR - 12);
        ctx.stroke();
        ctx.setLineDash([]);

        // Wastegate actuator diaphragm canister + linkage rod
        ctx.fillStyle = '#475569';
        ctx.fillRect(tX - 14, tY - turboR - 12, 10, 7);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(tX - 9, tY - turboR - 5);
        ctx.lineTo(tX - 4, tY - 2);
        ctx.stroke();

        downpipeStartX = tX + 4;
        downpipeStartY = tY + (isTwin ? 22 : turboR);

        // External Wastegate Screamer Pipe puffing flame/exhaust
        if (hw.screamerPipe > 0.1) {
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(colX - 4, colY - 12);
          ctx.lineTo(colX + 16, colY - 28);
          ctx.stroke();
          if (physics.wastegateOpen > 0.08) {
            ctx.fillStyle = `rgba(251, 146, 60, ${physics.wastegateOpen * 0.9})`;
            ctx.beginPath();
            ctx.arc(colX + 18, colY - 30, Math.max(0.5, 4 + physics.wastegateOpen * 6), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Charge pipe + Intercooler (Ladeluftkühler) + WMI routing for BOTH Turbo & Supercharger
      if (hw.hasTurbo || hw.hasSuper) {
        const icActive = parts.intercooler !== 'none';
        const icY = Math.min(h - 30, Math.max(crankY + 26, blockBottomY + 6));
        const icX1 = Math.max(10, plenumX - 8);
        const icX2 = hw.hasTurbo
          ? turboOutletX
          : Math.min(w - 28, Math.max(icX1 + 84, exX - 4));
        const icW = Math.min(130, Math.max(54, (icX2 - icX1) * 0.55));
        const icCenterX = (icX1 + icX2) * 0.5;
        const icLeft = icCenterX - icW / 2;
        const icRight = icCenterX + icW / 2;

        // Warm charge pipe from turbo or supercharger outlet to LLK
        ctx.strokeStyle = physics.boostBar > 0.25 ? '#fb923c' : '#64748b';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        if (hw.hasTurbo) {
          ctx.moveTo(turboOutletX, turboOutletY);
          ctx.lineTo(icX2, icY);
          ctx.lineTo(icActive ? icRight : icX1, icY);
        } else {
          // Route from supercharger outlet down along intake side (clear of cylinders) into LLK right end-tank
          const warmPipeX = Math.max(icX1 + 10, Math.min(inX - 12, scX + 14));
          ctx.moveTo(scX + 12, scY + 10);
          ctx.lineTo(warmPipeX, scY + 10);
          if (icActive) {
            ctx.lineTo(warmPipeX, icY - 10);
            ctx.lineTo(icRight + 8, icY - 10);
            ctx.lineTo(icRight + 8, icY);
            ctx.lineTo(icRight, icY);
          } else {
            ctx.lineTo(warmPipeX, icY);
            ctx.lineTo(icX1, icY);
          }
        }
        ctx.stroke();

        // Cool return pipe from LLK up to Throttle Body / Plenum
        ctx.strokeStyle = physics.boostBar > 0.25 ? '#38bdf8' : '#64748b';
        ctx.beginPath();
        ctx.moveTo(icActive ? icLeft : icX1, icY);
        ctx.lineTo(icX1, icY);
        ctx.lineTo(icX1, pipeY + 4);
        ctx.lineTo(plenumX, pipeY);
        ctx.stroke();

        if (icActive) {
          ctx.fillStyle = parts.intercooler === 'water_air' ? '#0c4a6e' : '#1e293b';
          ctx.strokeStyle = parts.intercooler === 'fmic_race' ? '#38bdf8' : '#64748b';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(icLeft, icY - 8, icW, 16, 3);
          ctx.fill();
          ctx.stroke();

          // Silicone couplers + T-bolt clamps on both LLK end tanks
          ctx.fillStyle = '#0284c7';
          ctx.fillRect(icLeft - 6, icY - 4, 6, 8);
          ctx.fillStyle = '#ea580c';
          ctx.fillRect(icLeft + icW, icY - 4, 6, 8);

          // Cooling fins & horizontal bar-and-plate bars
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = 1;
          for (let fx = icLeft + 6; fx < icLeft + icW - 4; fx += 6) {
            ctx.beginPath();
            ctx.moveTo(fx, icY - 6);
            ctx.lineTo(fx, icY + 6);
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.moveTo(icLeft + 4, icY);
          ctx.lineTo(icLeft + icW - 4, icY);
          ctx.stroke();
          this._addHitZone('intercooling', 'Ladeluftkühlung & WMI', icLeft - 8, icY - 10, icW + 16, 20);

          // WMI Water-Methanol spray cone injected into cool pipe before throttle body
          if (parts.intercooler === 'wmi_meth' && physics.boostBar > 0.35 && physics.ignitionOn) {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
            ctx.beginPath();
            ctx.moveTo(icX1 + 2, pipeY + 14);
            ctx.lineTo(icX1 - 6, pipeY + 2);
            ctx.lineTo(icX1 + 8, pipeY + 2);
            ctx.closePath();
            ctx.fill();
          }
        } else {
          this._addHitZone('intercooling', 'Ladeluftkühlung & WMI', icLeft - 8, icY - 8, icW + 16, 16);
        }

        // BOV / bypass puff ring on cool pipe
        if (physics.bovPulse > 0.1) {
          ctx.strokeStyle = `rgba(125, 211, 252, ${physics.bovPulse * 0.9})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(icX1, pipeY - 14, Math.max(1, 5 + (1 - physics.bovPulse) * 14), 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 8. Downpipe -> Catalytic Converter -> Muffler -> Tailpipe (or 2T Stinger -> 2T Silencer)
      const isTwoStroke = Boolean(physics.preset.isTwoStroke);
      const exhEndX = Math.min(w - 18, downpipeStartX + 36);
      const exhMidY = Math.min(h - 42, Math.max(downpipeStartY + 34, crankY - 6));
      const exhEndY = exhMidY + 10;

      ctx.strokeStyle = glow > 0.1 ? headerColor : '#64748b';
      ctx.lineWidth = isTwoStroke ? 4 : 6;
      ctx.beginPath();
      ctx.moveTo(downpipeStartX, downpipeStartY);
      ctx.lineTo(downpipeStartX + 10, exhMidY);
      ctx.lineTo(exhEndX, exhEndY);
      ctx.stroke();

      // Catalytic Converter honeycomb cutaway (only when engine supports downpipe/cat, unless catless)
      const hasDownpipeSlot = !EngineSim.isSlotCompatible || EngineSim.isSlotCompatible('downpipe', physics.preset, parts);
      const hasMufflerSlot = !EngineSim.isSlotCompatible || EngineSim.isSlotCompatible('muffler', physics.preset, parts);
      if (!isTwoStroke && hasDownpipeSlot && parts.downpipe !== 'dp_catless') {
        const catW = parts.downpipe === 'dp_stock' ? 14 : 10;
        const catX = downpipeStartX + 3;
        const catY = (downpipeStartY + exhMidY) * 0.5 - 8;
        ctx.fillStyle = parts.downpipe === 'dp_stock' ? '#334155' : '#64748b';
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(catX, catY, catW, 16, 4);
        ctx.fill();
        ctx.stroke();
        // Honeycomb cells inside cat cutaway
        ctx.strokeStyle = glow > 0.25 ? 'rgba(251, 146, 60, 0.7)' : 'rgba(203, 213, 225, 0.45)';
        ctx.lineWidth = 0.8;
        for (let cyLine = catY + 3; cyLine < catY + 14; cyLine += 3) {
          ctx.beginPath();
          ctx.moveTo(catX + 2, cyLine);
          ctx.lineTo(catX + catW - 2, cyLine);
          ctx.stroke();
        }
      }

      // Silencer / Muffler canister cutaway (2-Stroke ESD vs 4-Stroke Muffler — fixes #140)
      const mufX = exhEndX - 24;
      const mufY = exhEndY - 5;
      if (isTwoStroke) {
        const silId = parts.twoStrokeSilencer || '2t_esd_stock';
        if (silId === '2t_esd_shorty') {
          // Shorty Titanium GP-Stinger with rainbow heat-tint & TIG welds
          const tiGrad = ctx.createLinearGradient(exhEndX - 15, exhEndY, exhEndX + 4, exhEndY);
          tiGrad.addColorStop(0, '#94a3b8');
          tiGrad.addColorStop(0.5, '#a855f7');
          tiGrad.addColorStop(1, '#38bdf8');
          ctx.strokeStyle = tiGrad;
          ctx.lineWidth = 5.5;
          ctx.beginPath();
          ctx.moveTo(exhEndX - 15, exhEndY);
          ctx.lineTo(exhEndX + 3, exhEndY);
          ctx.stroke();
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1;
          for (let wx = exhEndX - 11; wx < exhEndX; wx += 4.5) {
            ctx.beginPath();
            ctx.moveTo(wx, exhEndY - 3);
            ctx.lineTo(wx + 1, exhEndY + 3);
            ctx.stroke();
          }
        } else {
          const isCarbon = silId === '2t_esd_carbon';
          const isAlu = silId === '2t_esd_alu';
          const silW = isCarbon ? 18 : isAlu ? 21 : 23;
          const silH = isCarbon ? 11 : isAlu ? 12 : 14;
          const silLeft = exhEndX - silW - 1;
          const silTop = exhEndY - silH / 2;
          ctx.fillStyle = isCarbon ? '#111827' : isAlu ? '#64748b' : '#1e293b';
          ctx.strokeStyle = isCarbon ? '#cbd5e1' : isAlu ? '#e2e8f0' : '#94a3b8';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(silLeft, silTop, silW, silH, 3);
          ctx.fill();
          ctx.stroke();

          if (isCarbon) {
            // Subtle diagonal carbon-fiber weave pattern
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
            ctx.lineWidth = 0.8;
            for (let cxLine = silLeft + 3; cxLine < silLeft + silW - 2; cxLine += 4) {
              ctx.beginPath();
              ctx.moveTo(cxLine, silTop + 1);
              ctx.lineTo(cxLine + 2.5, silTop + silH - 1);
              ctx.stroke();
            }
          } else if (isAlu) {
            // Sport band on Alu ESD
            ctx.fillStyle = '#f97316';
            ctx.fillRect(silLeft + 5, silTop + 1, 3, silH - 2);
          }

          // Perforated 2T stinger core pipe
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1.1;
          ctx.setLineDash([2, 2]);
          ctx.beginPath();
          ctx.moveTo(silLeft + 2, exhEndY);
          ctx.lineTo(silLeft + silW - 2, exhEndY);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      } else if (hasMufflerSlot && (parts.muffler === 'muf_titanium' || parts.muffler === 'muf_hoodstack')) {
        // Pie-cut TIG titanium straight pipe with rainbow heat-tint tip
        const tiGrad = ctx.createLinearGradient(exhEndX - 18, exhEndY, exhEndX + 4, exhEndY);
        tiGrad.addColorStop(0, '#94a3b8');
        tiGrad.addColorStop(0.45, '#a855f7');
        tiGrad.addColorStop(1, '#38bdf8');
        ctx.strokeStyle = tiGrad;
        ctx.lineWidth = 7.5;
        ctx.beginPath();
        ctx.moveTo(exhEndX - 18, exhEndY);
        ctx.lineTo(exhEndX + 3, exhEndY);
        ctx.stroke();
        // Pie-cut weld rings
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1;
        for (let wx = exhEndX - 13; wx < exhEndX; wx += 5) {
          ctx.beginPath();
          ctx.moveTo(wx, exhEndY - 4);
          ctx.lineTo(wx + 1.5, exhEndY + 4);
          ctx.stroke();
        }
      } else if (hasMufflerSlot && parts.muffler === 'muf_tdi_owl') {
        // Open 3" straight-pipe "TDI Eule" with slash-cut soot-rimmed tip
        const owlGrad = ctx.createLinearGradient(exhEndX - 20, exhEndY, exhEndX + 4, exhEndY);
        owlGrad.addColorStop(0, '#64748b');
        owlGrad.addColorStop(0.75, '#94a3b8');
        owlGrad.addColorStop(1, '#334155');
        ctx.strokeStyle = owlGrad;
        ctx.lineWidth = 7.5;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(exhEndX - 20, exhEndY);
        ctx.lineTo(exhEndX + 4, exhEndY);
        ctx.stroke();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(exhEndX + 2, exhEndY - 4);
        ctx.lineTo(exhEndX + 5, exhEndY + 4);
        ctx.stroke();
      } else if (hasMufflerSlot && parts.muffler === 'muf_dual_stacks') {
        // Dual 5" Chrome Big-Rig Diesel Stacks
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 5;
        ctx.lineCap = 'butt';
        for (const dy of [-4.5, 4.5]) {
          ctx.beginPath();
          ctx.moveTo(exhEndX - 18, exhEndY + dy * 0.6);
          ctx.lineTo(exhEndX + 4, exhEndY + dy);
          ctx.stroke();
        }
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(exhEndX - 14, exhEndY - 6);
        ctx.lineTo(exhEndX - 14, exhEndY + 6);
        ctx.stroke();
      } else if (hasMufflerSlot && parts.muffler === 'muf_sidepipes') {
        // Straight Side-Pipe with perforated heat shield
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 7;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(exhEndX - 22, exhEndY);
        ctx.lineTo(exhEndX + 4, exhEndY);
        ctx.stroke();
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([2, 2.5]);
        ctx.beginPath();
        ctx.moveTo(exhEndX - 20, exhEndY - 4.5);
        ctx.lineTo(exhEndX - 2, exhEndY - 4.5);
        ctx.moveTo(exhEndX - 20, exhEndY + 4.5);
        ctx.lineTo(exhEndX - 2, exhEndY + 4.5);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (hasMufflerSlot) {
        const mufH = parts.muffler === 'muf_stock' ? 18 : 14;
        const topMuf = mufY - mufH / 2 + 5;
        ctx.fillStyle = parts.muffler === 'muf_stock' ? '#1e293b' : '#334155';
        ctx.strokeStyle = parts.muffler === 'muf_valve_open' ? '#f97316' : '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(mufX, topMuf, 22, mufH, 4);
        ctx.fill();
        ctx.stroke();

        // Perforated inner core pipe
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(mufX + 2, exhEndY);
        ctx.lineTo(mufX + 20, exhEndY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Open butterfly flap indicator on Klappenauspuff
        if (parts.muffler === 'muf_valve_open') {
          ctx.strokeStyle = '#f97316';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(mufX + 16, exhEndY - 3);
          ctx.lineTo(mufX + 21, exhEndY - 7);
          ctx.stroke();
        }
      }
      const exhHitLeft = Math.min(exX, colX, downpipeStartX, exhEndX);
      const exhHitRight = Math.max(exX, colX, downpipeStartX, exhEndX) + 10;
      const exhHitTop = Math.min(hdrY - 14, exhEndY - 14);
      const exhHitBot = Math.max(hdrY + 14, exhEndY + 14);
      this._addHitZone('exhaust', 'Abgasanlage & Krümmer', exhHitLeft, exhHitTop, exhHitRight - exhHitLeft, exhHitBot - exhHitTop);

      // Exhaust puffs, Diesel Rolling Coal soot clouds, & Two-Stroke blue oil smoke
      const smoke = physics.smokeLevel || 0;
      const tint = physics.smokeTint || 'steam';
      if (physics.ignitionOn && physics.rpm > 140 && (physics.fuelEnabled || smoke > 0.04)) {
        const isHeavyCoal = tint === 'coal' && smoke > 0.14;
        const spawnCount = isHeavyCoal ? Math.min(5, 1 + Math.floor(smoke * 4.5)) : 1;
        const spawnProb = (isHeavyCoal ? Math.min(1, 0.45 + smoke * 0.65) : Math.min(1, 0.22 + physics.effectiveThrottle * 0.55 + smoke * 0.45)) * ts;
        for (let s = 0; s < spawnCount; s++) {
          if (Math.random() < spawnProb) {
            let colorRgb = '203, 213, 225';
            let baseAlpha = 0.48;
            let baseSize = 2.4;
            let growSize = 3.8;
            let fade = 0.045;
            if (tint === 'coal') {
              const sootDark = smoke > 0.45 ? 10 : smoke > 0.2 ? 32 : 78;
              const j = Math.round(Math.random() * 14);
              colorRgb = `${sootDark + j}, ${sootDark + 2 + j}, ${sootDark + 6 + j}`;
              baseAlpha = Math.min(0.92, 0.42 + smoke * 0.52);
              baseSize = 3.2 + smoke * 5.2;
              growSize = 6.5 + smoke * 19.0;
              fade = 0.017 + (1 - smoke) * 0.022;
            } else if (tint === 'blue') {
              colorRgb = '155, 195, 235';
              baseAlpha = Math.min(0.72, 0.34 + smoke * 0.42);
              baseSize = 2.8 + smoke * 2.5;
              growSize = 4.5 + smoke * 7.5;
              fade = 0.028;
            }
            this.exhaustParticles.push({
              x: exhEndX + 4 + (Math.random() - 0.5) * 4,
              y: exhEndY + (Math.random() - 0.5) * (4 + smoke * 6),
              vx: 1.5 + physics.effectiveThrottle * 2.8 + smoke * 2.4 + (physics.rpm / 6000) * 1.4,
              vy: (Math.random() - 0.5) * (0.6 + smoke * 1.2) - smoke * 0.35,
              life: 1.0,
              fade,
              colorRgb,
              alphaScale: baseAlpha,
              baseSize,
              growSize
            });
          }
        }
      }
      this._updateParticles(ctx, this.exhaustParticles, 'rgba(203, 213, 225, ', 0.045, 140, ts);

      // Tailpipe Exhaust Flame! (multi-layered core + flickering outer plume + pop sparks)
      if (physics.exhaustFlame > 0.05) {
        const f = Math.min(1.4, physics.exhaustFlame);
        const fx = exhEndX + 3;
        const fy = exhEndY;
        const flameLen = 22 + f * 44;
        const jitterY = (Math.random() - 0.5) * (5 + f * 6);

        ctx.save();
        // Ambient orange bounce glow around tailpipe tip
        const glowRad = ctx.createRadialGradient(fx + 6, fy, 2, fx + 8, fy, 16 + f * 24);
        glowRad.addColorStop(0, `rgba(251, 146, 60, ${Math.min(0.65, f * 0.55)})`);
        glowRad.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = glowRad;
        ctx.beginPath();
        ctx.arc(fx + 8, fy, 16 + f * 24, 0, Math.PI * 2);
        ctx.fill();

        // Outer crimson-orange flame envelope
        const grad = ctx.createLinearGradient(fx, fy, fx + flameLen, fy);
        grad.addColorStop(0, `rgba(56, 189, 248, ${Math.min(1, f * 1.15)})`);
        grad.addColorStop(0.28, `rgba(253, 224, 71, ${Math.min(1, f * 1.05)})`);
        grad.addColorStop(0.62, `rgba(249, 115, 22, ${Math.min(0.95, f * 0.9)})`);
        grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(fx, fy - 5 - f * 3);
        ctx.quadraticCurveTo(fx + flameLen * 0.45, fy - 4 - Math.random() * 3, fx + flameLen, fy + jitterY);
        ctx.quadraticCurveTo(fx + flameLen * 0.45, fy + 4 + Math.random() * 3, fx, fy + 5 + f * 3);
        ctx.closePath();
        ctx.fill();

        // Crisp hot blue-white Mach shock diamonds inside core
        const coreLen = flameLen * 0.52;
        const coreGrad = ctx.createLinearGradient(fx, fy, fx + coreLen, fy);
        coreGrad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, f * 1.1)})`);
        coreGrad.addColorStop(0.55, `rgba(96, 165, 250, ${Math.min(0.95, f)})`);
        coreGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.moveTo(fx, fy - 2.6 - f * 1.2);
        ctx.lineTo(fx + coreLen, fy + jitterY * 0.4);
        ctx.lineTo(fx, fy + 2.6 + f * 1.2);
        ctx.closePath();
        ctx.fill();

        // Hot unburned carbon spark embers ejected on pops/bangs
        if (f > 0.25 && Math.random() < Math.min(0.95, f * 0.85)) {
          this.exhaustParticles.push({
            x: fx + 4 + Math.random() * 8,
            y: fy + (Math.random() - 0.5) * 6,
            vx: 5.5 + Math.random() * 5.5 + f * 3.0,
            vy: (Math.random() - 0.5) * 2.8,
            life: 0.75 + Math.random() * 0.25,
            fade: 0.08 + Math.random() * 0.05,
            colorRgb: Math.random() < 0.5 ? '253, 224, 71' : '251, 146, 60',
            alphaScale: 0.98,
            baseSize: 1.4,
            growSize: -0.6
          });
        }
        ctx.restore();
      }

      ctx.restore();
    }

    _drawGearWheel(ctx, cx, cy, r, angle, color) {
      const safeR = Math.max(1, r);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, safeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      for (let s = 0; s < 4; s++) {
        const a = angle + (s * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * Math.max(0.5, safeR - 1.5), cy + Math.sin(a) * Math.max(0.5, safeR - 1.5));
        ctx.stroke();
      }
      ctx.restore();
    }

    _updateParticles(ctx, list, colorPrefix, fadeRate, maxCount = 45, timeScale = 1.0) {
      for (let i = list.length - 1; i >= 0; i--) {
        const pt = list[i];
        pt.x += pt.vx * timeScale;
        pt.y += (pt.vy || 0) * timeScale;
        if (pt.vx > 0.6) pt.vx *= 1 - 0.008 * timeScale;
        pt.life -= (pt.fade || fadeRate) * timeScale;
        if (pt.life <= 0) {
          list.splice(i, 1);
          continue;
        }
        const a = Math.max(0, Math.min(0.95, pt.life * (pt.alphaScale || 0.55)));
        ctx.fillStyle = pt.colorRgb ? `rgba(${pt.colorRgb}, ${a})` : `${colorPrefix}${a})`;
        const r = Math.max(0.4, (pt.baseSize || 2.2) + (1 - pt.life) * (pt.growSize || 3.5));
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (list.length > maxCount) list.splice(0, list.length - maxCount);
    }

    _drawInline(ctx, w, h, physics) {
      const p = physics.preset;
      const count = p.cylinders;
      const boreStrokeRatio = Math.max(0.45, Math.min(2.2, p.boreMm / Math.max(5, p.strokeMm)));
      const strokeScale = Math.max(0.42, Math.min(1.38, Math.pow(1 / boreStrokeRatio, 0.38)));
      const boreScale = Math.max(0.65, Math.min(1.48, Math.pow(boreStrokeRatio, 0.32)));

      const crankY = h * 0.72;
      const baseCrankR = Math.max(16, Math.min(36, h * 0.095, (w - 190) / Math.max(count * 2.5, 3.2)));
      const crankR = Math.max(7, Math.min(44, baseCrankR * strokeScale));
      const rodLen = Math.max(crankR * 1.4, baseCrankR * 2.35);
      const cylW = Math.max(14, Math.min(92, ((w - 180) / Math.max(count * 1.25, 1.8)) * boreScale, (w - 170) / Math.max(count, 1) - 6));
      const spacing = Math.min(104, Math.max(cylW + 6, (w - 170) / Math.max(count, 1)));
      const startX = w / 2 - ((count - 1) * spacing) / 2;
      const cylXs = [];
      let topHeadY = h;
      let bottomBlockY = 0;

      // Crankshaft main line
      ctx.save();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(startX - cylW * 0.6, crankY);
      ctx.lineTo(startX + (count - 1) * spacing + cylW * 0.6, crankY);
      ctx.stroke();

      for (let i = 0; i < count; i++) {
        const cx = startX + i * spacing;
        cylXs.push(cx);
        const st = physics.cylinderStates[i];
        const fireOffset = p.firingOffsetsDeg[i];
        const rad = ((physics.crankAngleDeg - fireOffset) * Math.PI) / 180;

        // Crankpin relative to crank center (TDC = -PI/2 up)
        const pinX = cx + Math.sin(rad) * crankR;
        const pinY = crankY - Math.cos(rad) * crankR;

        // Piston wrist pin Y solved strictly along vertical cylinder axis
        const dx = pinX - cx;
        const pistonPinY = pinY - Math.sqrt(Math.max(1, rodLen * rodLen - dx * dx));
        const pistonH = crankR * 1.15;
        const tdcTopY = crankY - crankR - rodLen - pistonH * 0.55 - 24;
        const bdcBottomY = crankY + crankR - rodLen + pistonH * 0.45 + 6;
        if (tdcTopY < topHeadY) topHeadY = tdcTopY;
        if (bdcBottomY > bottomBlockY) bottomBlockY = bdcBottomY;

        // Cylinder block walls + honed bore cross-hatch + coolant jackets
        const wallX = cx - cylW * 0.5;
        ctx.fillStyle = '#0b1120';
        ctx.fillRect(wallX, tdcTopY, cylW, bdcBottomY - tdcTopY);
        // Subtle 45-degree cylinder wall honing crosshatch
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 0.8;
        const cylH = bdcBottomY - tdcTopY;
        ctx.save();
        ctx.beginPath();
        ctx.rect(wallX + 1, tdcTopY + 1, cylW - 2, cylH - 2);
        ctx.clip();
        for (let hy = tdcTopY - cylW; hy < bdcBottomY + cylW; hy += 9) {
          ctx.beginPath();
          ctx.moveTo(wallX, hy);
          ctx.lineTo(wallX + cylW, hy + cylW * 0.7);
          ctx.moveTo(wallX + cylW, hy);
          ctx.lineTo(wallX, hy + cylW * 0.7);
          ctx.stroke();
        }
        ctx.restore();

        this._drawCylinderJackets(ctx, wallX, tdcTopY, cylW, cylH, physics);

        // Combustion chamber gas fill above piston crown (pressure-graded + glow gradient)
        const crownY = pistonPinY - pistonH * 0.45;
        const chamberH = Math.max(4, crownY - tdcTopY);
        ctx.fillStyle = strokeColor(st.stroke, st.flameIntensity, st.pressureBar);
        ctx.fillRect(wallX + 2, tdcTopY + 2, cylW - 4, chamberH);

        // Hot combustion reflection glow directly on top of piston crown
        if (st.flameIntensity > 0.06) {
          const cg = ctx.createLinearGradient(0, tdcTopY + 2, 0, crownY);
          cg.addColorStop(0, `rgba(254, 240, 138, ${Math.min(0.65, st.flameIntensity * 0.7)})`);
          cg.addColorStop(1, `rgba(249, 115, 22, ${Math.min(0.28, st.flameIntensity * 0.35)})`);
          ctx.fillStyle = cg;
          ctx.fillRect(wallX + 2, tdcTopY + 2, cylW - 4, chamberH);
        }

        // Intake air/fuel swirl stream entering combustion chamber
        if (st.intakeLift > 0.14 && (physics.ignitionOn || physics.starterActive)) {
          const phaseSwirl = (physics.crankAngleDeg * 0.12) % 1;
          ctx.strokeStyle = `rgba(125, 211, 252, ${Math.min(0.72, st.intakeLift * 0.85)})`;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 4]);
          ctx.lineDashOffset = -phaseSwirl * 8;
          ctx.beginPath();
          ctx.moveTo(cx - cylW * 0.25, tdcTopY + 3);
          ctx.quadraticCurveTo(cx - cylW * 0.12, tdcTopY + chamberH * 0.48, cx + cylW * 0.18, tdcTopY + chamberH * 0.72);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        // Exhaust scavenging gas stream rushing up toward exhaust valve
        if (st.exhaustLift > 0.14 && (physics.ignitionOn || physics.starterActive)) {
          const phaseExh = (physics.crankAngleDeg * 0.14) % 1;
          ctx.strokeStyle = `rgba(251, 146, 60, ${Math.min(0.68, st.exhaustLift * 0.78)})`;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 4]);
          ctx.lineDashOffset = -phaseExh * 8;
          ctx.beginPath();
          ctx.moveTo(cx - cylW * 0.12, tdcTopY + chamberH * 0.82);
          ctx.quadraticCurveTo(cx + cylW * 0.16, tdcTopY + chamberH * 0.42, cx + cylW * 0.24, tdcTopY + 3);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Subtle vertical oil-film specular sheen along inner honed cylinder walls
        const wallSheen = ctx.createLinearGradient(wallX, 0, wallX + cylW, 0);
        wallSheen.addColorStop(0, 'rgba(226, 232, 240, 0.12)');
        wallSheen.addColorStop(0.18, 'rgba(226, 232, 240, 0)');
        wallSheen.addColorStop(0.82, 'rgba(226, 232, 240, 0)');
        wallSheen.addColorStop(1, 'rgba(226, 232, 240, 0.12)');
        ctx.fillStyle = wallSheen;
        ctx.fillRect(wallX + 1, tdcTopY + 1, cylW - 2, cylH - 2);

        // Cylinder outline + block material sheen + chamfered head stud nuts
        ctx.strokeStyle = physics.hw && physics.hw.blockColor ? physics.hw.blockColor : '#475569';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(wallX, tdcTopY, cylW, cylH);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(wallX - 2, tdcTopY - 4, 4, 4);
        ctx.fillRect(wallX + cylW - 2, tdcTopY - 4, 4, 4);

        // Valves (Intake left, Exhaust right) or 2-stroke side ports
        const isTwoStroke = Boolean(physics.preset.isTwoStroke);
        if (isTwoStroke) {
          const portY = bdcBottomY - pistonH * 0.65;
          ctx.fillStyle = st.intakeLift > 0.1 ? 'rgba(56, 189, 248, 0.85)' : '#1e293b';
          ctx.fillRect(wallX - 6, portY, 8, 12);
          ctx.fillStyle = st.exhaustLift > 0.1 ? 'rgba(251, 146, 60, 0.85)' : '#1e293b';
          ctx.fillRect(wallX + cylW - 2, portY - 8, 8, 14);
        }
        this._drawValvesAndPlug(ctx, cx, tdcTopY, cylW, st, physics.preset.fuelType === 'diesel', isTwoStroke, physics);

        // Detailed Counterweight, H-Beam Connecting Rod, Bearing Cap & 3-Ring Piston
        this._drawPistonAndRod(ctx, cx, cx, crankY, crankR, rad, pinX, pinY, cx, pistonPinY, cylW, pistonH, true, physics);

        // Label below crank
        const compactLabel = count >= 5 && w < 480;
        ctx.fillStyle = st.flameIntensity > 0.2 ? '#fb923c' : '#94a3b8';
        ctx.font = compactLabel ? '600 8.5px Inter, system-ui, sans-serif' : '600 10px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          compactLabel ? `Z${i + 1}:${STROKE_LABELS[st.stroke] || ''}` : `Z${i + 1} • ${STROKE_LABELS[st.stroke] || ''}`,
          cx,
          h - 14
        );
      }
      ctx.restore();

      const blockLeft = startX - cylW * 0.55;
      const blockRight = startX + (count - 1) * spacing + cylW * 0.55;
      return {
        inX: blockLeft,
        inY: topHeadY + 18,
        exX: blockRight,
        exY: topHeadY + 18,
        crankX: w * 0.5,
        crankY,
        headY: topHeadY,
        blockBottomY: bottomBlockY,
        cylXs
      };
    }

    _drawCylinderJackets(ctx, wallX, topY, cylW, cylH, physics) {
      const jacketH = cylH * 0.54;
      const tempC = physics ? physics.coolantTempC : 88;
      const hotFrac = Math.max(0, Math.min(1, (tempC - 94) / 22));
      ctx.fillStyle = hotFrac > 0.35
        ? `rgba(249, ${Math.round(145 - hotFrac * 60)}, 22, ${(0.28 + hotFrac * 0.25).toFixed(2)})`
        : 'rgba(14, 165, 233, 0.28)';
      ctx.fillRect(wallX - 4, topY + 6, 4, jacketH);
      ctx.fillRect(wallX + cylW, topY + 6, 4, jacketH);
      // Multi-Layer Steel / Copper Head Gasket seam line
      ctx.fillStyle = '#d97706';
      ctx.fillRect(wallX - 4, topY, cylW + 8, 2.2);
    }

    _drawPistonAndRod(ctx, cx, crankCx, crankCy, crankR, rad, pinX, pinY, pistonX, pistonY, cylW, pistonH, drawCounterweight, physics) {
      if (drawCounterweight) {
        // Shaped counterweight lobe + crank web + oil drilling
        ctx.save();
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(crankCx, crankCy, crankR * 0.72, rad + Math.PI * 0.15, rad + Math.PI * 0.85);
        ctx.lineTo(pinX, pinY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = Math.max(7, cylW * 0.15);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(crankCx - Math.sin(rad) * crankR * 0.55, crankCy + Math.cos(rad) * crankR * 0.55);
        ctx.lineTo(pinX, pinY);
        ctx.stroke();
        ctx.restore();
      }

      // Tapered H-Beam Connecting Rod
      const rodW = Math.max(5, cylW * 0.13);
      ctx.save();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = rodW;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pinX, pinY);
      ctx.lineTo(pistonX, pistonY);
      ctx.stroke();

      // Recessed dark H-beam inner web channel
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(2, rodW * 0.42);
      ctx.beginPath();
      ctx.moveTo(pinX + (pistonX - pinX) * 0.16, pinY + (pistonY - pinY) * 0.16);
      ctx.lineTo(pinX + (pistonX - pinX) * 0.82, pinY + (pistonY - pinY) * 0.82);
      ctx.stroke();

      // Big-end bearing cap + twin ARP rod bolts
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(pinX, pinY, Math.max(5, rodW * 0.78), 0, Math.PI * 2);
      ctx.fill();
      const perpAngle = Math.atan2(pistonY - pinY, pistonX - pinX) + Math.PI / 2;
      const boltDist = Math.max(4, rodW * 0.62);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(pinX + Math.cos(perpAngle) * boltDist, pinY + Math.sin(perpAngle) * boltDist, 1.5, 0, Math.PI * 2);
      ctx.arc(pinX - Math.cos(perpAngle) * boltDist, pinY - Math.sin(perpAngle) * boltDist, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(pinX, pinY, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Contoured 3-Ring Piston (Diesel Omega-Bowl vs High-CR Dome vs Forged Flat-Top)
      const pW = Math.max(4, cylW - 6);
      const crownY = pistonY - pistonH * 0.45;
      const pGrad = ctx.createLinearGradient(cx - pW / 2, crownY, cx + pW / 2, crownY);
      pGrad.addColorStop(0, '#475569');
      pGrad.addColorStop(0.25, '#94a3b8');
      pGrad.addColorStop(0.5, '#e2e8f0');
      pGrad.addColorStop(0.75, '#94a3b8');
      pGrad.addColorStop(1, '#475569');

      ctx.save();
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.roundRect(cx - pW / 2, crownY, pW, pistonH * 0.82, [2, 2, 4, 4]);
      ctx.fill();

      const isDieselP = physics && physics.preset.fuelType === 'diesel';
      const isDomed = physics && physics.parts && (physics.parts.compression === 'cr_high' || physics.parts.compression === 'cr_race_high');
      if (isDieselP) {
        // Recessed Diesel combustion bowl in crown
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.ellipse(cx, crownY + 1.5, Math.max(0.5, pW * 0.28), 3.2, 0, 0, Math.PI);
        ctx.fill();
      } else if (isDomed) {
        // High-compression forged piston dome
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.moveTo(cx - pW * 0.34, crownY);
        ctx.lineTo(cx - pW * 0.16, crownY - 4.5);
        ctx.lineTo(cx + pW * 0.16, crownY - 4.5);
        ctx.lineTo(cx + pW * 0.34, crownY);
        ctx.closePath();
        ctx.fill();
      }

      // Piston skirt tabs (lower left/right)
      ctx.fillRect(cx - pW / 2, crownY + pistonH * 0.75, pW * 0.28, pistonH * 0.25);
      ctx.fillRect(cx + pW / 2 - pW * 0.28, crownY + pistonH * 0.75, pW * 0.28, pistonH * 0.25);

      // 2 Chrome Compression Rings + 1 Dark Oil Control Ring
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#e2e8f0';
      for (let r = 1; r <= 2; r++) {
        ctx.beginPath();
        ctx.moveTo(cx - pW / 2, crownY + r * 4);
        ctx.lineTo(cx + pW / 2, crownY + r * 4);
        ctx.stroke();
      }
      ctx.strokeStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(cx - pW / 2, crownY + 12);
      ctx.lineTo(cx + pW / 2, crownY + 12);
      ctx.stroke();

      // Wrist pin boss & steel pin
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(cx, pistonY, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(cx, pistonY, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawValvesAndPlug(ctx, cx, topY, cylW, st, isDiesel, isTwoStroke, physics) {
      const vtKind = physics && physics.hw ? physics.hw.valvetrainKind : 'dohc';
      const vtecBoost = physics && physics.vtecActive ? 1.28 : 1.0;
      if (!isTwoStroke) {
        const drawValveWithSpring = (vx, lift, activeColor, phaseOffsetDeg, isIntake) => {
          const drop = lift * 10 * (isIntake ? vtecBoost : 1.0);
          const stemTop = topY - 15 + drop;
          const headY = topY + 2 + drop;

          // Compressing zigzag coil valve spring (or pneumatic cylinder for Freevalve)
          if (vtKind === 'freevalve') {
            ctx.fillStyle = lift > 0.08 ? '#38bdf8' : '#334155';
            ctx.fillRect(vx - 3.5, topY - 18, 7, 13);
          } else {
            const springTop = topY - 15;
            const springBot = topY - 2;
            const springH = Math.max(4, springBot - springTop - drop * 0.55);
            ctx.strokeStyle = vtKind === 'desmo' ? '#f87171' : '#94a3b8';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            for (let c = 0; c <= 4; c++) {
              const sy = topY - 2 - (springH * c) / 4;
              const sx = vx + (c % 2 === 0 ? -3.5 : 3.5);
              if (c === 0) ctx.moveTo(vx, sy);
              else ctx.lineTo(sx, sy);
            }
            ctx.stroke();

            if (vtKind === 'ohv') {
              // Pivoting OHV rocker arm pushing valve stem
              ctx.strokeStyle = '#cbd5e1';
              ctx.lineWidth = 2.2;
              ctx.beginPath();
              ctx.moveTo(vx - 5, topY - 18 - lift * 3);
              ctx.lineTo(vx + 4, stemTop);
              ctx.stroke();
            } else {
              // Rotating overhead cam lobe (highlights gold when VTEC high-cam engages!)
              const camAng = (((st.phaseDeg - phaseOffsetDeg) * 0.5) * Math.PI) / 180;
              ctx.save();
              ctx.translate(vx, topY - 19);
              ctx.rotate(camAng);
              ctx.fillStyle = physics && physics.vtecActive && isIntake ? '#f59e0b' : '#64748b';
              ctx.beginPath();
              ctx.ellipse(0, 1.5, 3.4, physics && physics.vtecActive && isIntake ? 6.4 : 5.2, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }

          // Valve stem & tulip head
          ctx.strokeStyle = lift > 0.08 ? activeColor : '#94a3b8';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(vx, stemTop);
          ctx.lineTo(vx, headY);
          ctx.moveTo(vx - cylW * 0.1, headY);
          ctx.lineTo(vx + cylW * 0.1, headY);
          ctx.stroke();
        };

        drawValveWithSpring(cx - cylW * 0.24, st.intakeLift, '#38bdf8', 450, true);
        drawValveWithSpring(cx + cylW * 0.24, st.exhaustLift, '#fb923c', 245, false);
      }

      // Spark plug / diesel injector center with ceramic insulator
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(cx, topY - 15);
      ctx.lineTo(cx, topY - 4);
      ctx.stroke();
      ctx.strokeStyle = isDiesel ? '#34d399' : '#64748b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx, topY - 4);
      ctx.lineTo(cx, topY + 4);
      ctx.stroke();

      // Jagged electric spark arc (Gasoline) or 6-jet high-pressure spray fan (Diesel) + radial flame front
      if (st.combustionFlash > 0.05) {
        ctx.save();
        const f = st.combustionFlash;
        if (isDiesel) {
          ctx.strokeStyle = `rgba(52, 211, 153, ${Math.min(0.9, f * 1.1)})`;
          ctx.lineWidth = 1.2;
          for (let j = -2; j <= 2; j++) {
            ctx.beginPath();
            ctx.moveTo(cx, topY + 4);
            ctx.lineTo(cx + j * (cylW * 0.11), topY + 12 + f * 6);
            ctx.stroke();
          }
        }
        const sparkRadius = Math.max(1, 8 + f * (cylW * 0.5));
        const grad = ctx.createRadialGradient(cx, topY + 6, 1, cx, topY + 8, sparkRadius);
        grad.addColorStop(0, `rgba(255, 255, 255, ${f})`);
        grad.addColorStop(0.35, `rgba(253, 224, 71, ${f * 0.92})`);
        grad.addColorStop(0.75, `rgba(249, 115, 22, ${f * 0.55})`);
        grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, topY + 8, sparkRadius, 0, Math.PI * 2);
        ctx.fill();

        if (!isDiesel && f > 0.32) {
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 1.7;
          ctx.beginPath();
          ctx.moveTo(cx, topY + 3);
          ctx.lineTo(cx + (Math.random() - 0.5) * 6, topY + 6);
          ctx.lineTo(cx + (Math.random() - 0.5) * 5, topY + 9);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    _drawVEngine(ctx, w, h, physics) {
      const p = physics.preset;
      const halfBankRad = ((p.bankAngleDeg * 0.5) * Math.PI) / 180;
      const boreStrokeRatio = Math.max(0.45, Math.min(2.2, p.boreMm / Math.max(5, p.strokeMm)));
      const strokeScale = Math.max(0.42, Math.min(1.38, Math.pow(1 / boreStrokeRatio, 0.38)));
      const boreScale = Math.max(0.65, Math.min(1.48, Math.pow(boreStrokeRatio, 0.32)));

      const crankX = w * 0.5;
      const crankY = h * 0.72;
      const baseCrankR = Math.min(36, h * 0.10);
      const crankR = Math.max(7, Math.min(42, baseCrankR * strokeScale));
      const rodLen = Math.max(crankR * 1.4, baseCrankR * 2.7);
      const cylW = Math.max(14, Math.min(92, w * 0.16 * boreScale));
      const pistonH = crankR * 1.05;
      const wallTop = -(rodLen + crankR) - pistonH * 0.45 - 24;
      const wallBottom = Math.min(-2, -(rodLen - crankR) + pistonH * 0.55 + Math.min(6, crankR * 0.25));
      const wallH = wallBottom - wallTop;
      const headReach = -wallTop;

      // Draw representative front V-pair (Left Bank cyl 0, Right Bank cyl half)
      const halfCount = Math.floor(p.cylinders / 2);
      const pairs = [
        { idx: 0, angle: -halfBankRad },
        { idx: halfCount, angle: halfBankRad }
      ];

      // World crankpin angles aligned with each bank's rotated conrod big-end
      const leadRad = ((physics.crankAngleDeg - (p.firingOffsetsDeg[0] || 0)) * Math.PI) / 180;
      const leadPinRad = leadRad - halfBankRad;
      const pinX = crankX + Math.sin(leadPinRad) * crankR;
      const pinY = crankY - Math.cos(leadPinRad) * crankR;

      const bank1Rad = ((physics.crankAngleDeg - (p.firingOffsetsDeg[halfCount] || 0)) * Math.PI) / 180;
      const bank1PinRad = bank1Rad + halfBankRad;
      const pinAngleDiff = (((bank1PinRad - leadPinRad) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      const hasSeparateBank1Pin = Math.abs(pinAngleDiff) > 0.05;

      ctx.save();
      // Sculpted V-block crankcase skirt + central valley casting
      const blkCol = physics.hw && physics.hw.blockColor ? physics.hw.blockColor : '#475569';
      const valleyReach = crankR + rodLen * 0.55;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.strokeStyle = blkCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(crankX, crankY, crankR + 22, Math.PI * 0.12, Math.PI * 0.88);
      ctx.lineTo(crankX - Math.sin(halfBankRad) * valleyReach - 14, crankY - Math.cos(halfBankRad) * valleyReach);
      ctx.lineTo(crankX, crankY - crankR * 1.45);
      ctx.lineTo(crankX + Math.sin(halfBankRad) * valleyReach + 14, crankY - Math.cos(halfBankRad) * valleyReach);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Timing chains from crankshaft up toward both cylinder heads (4-stroke only)
      if (!p.isTwoStroke) {
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 3]);
        for (const bAng of [-halfBankRad, halfBankRad]) {
          ctx.beginPath();
          ctx.moveTo(crankX, crankY);
          ctx.lineTo(crankX + Math.sin(bAng) * headReach, crankY - Math.cos(bAng) * headReach);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }

      // Central V-valley intake plenum manifold box
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(crankX - 24, crankY - crankR * 2.55 - 12, 48, 22, 6);
      ctx.fill();
      ctx.stroke();

      for (const bank of pairs) {
        const st = physics.cylinderStates[bank.idx];
        const ux = Math.sin(bank.angle);
        const uy = -Math.cos(bank.angle);

        ctx.save();
        ctx.translate(crankX, crankY);
        ctx.rotate(bank.angle);

        // Cylinder cavity + subtle honing crosshatch
        ctx.fillStyle = '#0b1120';
        ctx.fillRect(-cylW / 2, wallTop, cylW, wallH);
        ctx.save();
        ctx.beginPath();
        ctx.rect(-cylW / 2 + 1, wallTop + 1, cylW - 2, wallH - 2);
        ctx.clip();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 0.8;
        for (let hy = wallTop - cylW; hy < wallBottom + cylW; hy += 9) {
          ctx.beginPath();
          ctx.moveTo(-cylW / 2, hy);
          ctx.lineTo(cylW / 2, hy + cylW * 0.7);
          ctx.moveTo(cylW / 2, hy);
          ctx.lineTo(-cylW / 2, hy + cylW * 0.7);
          ctx.stroke();
        }
        ctx.restore();

        // Local piston position along rotated bank axis
        const cylAngle = (physics.crankAngleDeg - (p.firingOffsetsDeg[bank.idx] || 0)) * (Math.PI / 180);
        const localPinX = Math.sin(cylAngle) * crankR;
        const localPinY = -Math.cos(cylAngle) * crankR;
        const pistonDist = -(crankR * Math.cos(cylAngle) + Math.sqrt(Math.max(1, rodLen * rodLen - localPinX * localPinX)));
        const crownY = pistonDist - pistonH * 0.45;
        const vChamberH = Math.max(4, crownY - wallTop);

        ctx.fillStyle = strokeColor(st.stroke, st.flameIntensity, st.pressureBar);
        ctx.fillRect(-cylW / 2 + 2, wallTop + 2, cylW - 4, vChamberH);

        // Animated intake / exhaust swirl arrows inside V-bank cylinders
        if (st.intakeLift > 0.14 && (physics.ignitionOn || physics.starterActive)) {
          ctx.strokeStyle = `rgba(125, 211, 252, ${Math.min(0.68, st.intakeLift * 0.8)})`;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([3, 3]);
          ctx.lineDashOffset = -((physics.crankAngleDeg * 0.12) % 6);
          ctx.beginPath();
          ctx.moveTo(-cylW * 0.24, wallTop + 3);
          ctx.quadraticCurveTo(-cylW * 0.1, wallTop + vChamberH * 0.5, cylW * 0.15, wallTop + vChamberH * 0.72);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (st.exhaustLift > 0.14 && (physics.ignitionOn || physics.starterActive)) {
          ctx.strokeStyle = `rgba(251, 146, 60, ${Math.min(0.68, st.exhaustLift * 0.8)})`;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([3, 3]);
          ctx.lineDashOffset = -((physics.crankAngleDeg * 0.14) % 6);
          ctx.beginPath();
          ctx.moveTo(-cylW * 0.12, wallTop + vChamberH * 0.78);
          ctx.quadraticCurveTo(cylW * 0.14, wallTop + vChamberH * 0.42, cylW * 0.24, wallTop + 3);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        this._drawCylinderJackets(ctx, -cylW / 2, wallTop, cylW, wallH, physics);

        ctx.strokeStyle = physics.hw && physics.hw.blockColor ? physics.hw.blockColor : '#475569';
        ctx.lineWidth = 2;
        ctx.strokeRect(-cylW / 2, wallTop, cylW, wallH);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(-cylW / 2 - 2, wallTop - 4, 4, 4);
        ctx.fillRect(cylW / 2 - 2, wallTop - 4, 4, 4);

        if (p.isTwoStroke) {
          const portY = Math.max(wallTop + 14, wallBottom - pistonH * 0.75);
          ctx.fillStyle = st.intakeLift > 0.1 ? 'rgba(56, 189, 248, 0.85)' : '#1e293b';
          ctx.fillRect(-cylW / 2 - 6, portY, 8, 12);
          ctx.fillStyle = st.exhaustLift > 0.1 ? 'rgba(251, 146, 60, 0.85)' : '#1e293b';
          ctx.fillRect(cylW / 2 - 2, portY - 8, 8, 14);
        }
        this._drawValvesAndPlug(ctx, 0, wallTop, cylW, st, physics.preset.fuelType === 'diesel', Boolean(p.isTwoStroke), physics);
        this._drawPistonAndRod(ctx, 0, 0, 0, crankR, cylAngle, localPinX, localPinY, 0, pistonDist, cylW, pistonH, false, physics);

        ctx.restore();

        // Subtle crank throw indicator
        ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.beginPath();
        ctx.arc(crankX + ux * 10, crankY + uy * 10, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Secondary crank web & pin for Bank 1 when split-pin / cross-plane offsets differ
      if (hasSeparateBank1Pin) {
        const pin1X = crankX + Math.sin(bank1PinRad) * crankR;
        const pin1Y = crankY - Math.cos(bank1PinRad) * crankR;
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(crankX - Math.sin(bank1PinRad) * crankR * 0.58, crankY + Math.cos(bank1PinRad) * crankR * 0.58);
        ctx.lineTo(pin1X, pin1Y);
        ctx.stroke();

        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(pin1X, pin1Y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Main crank counterweight & pin (aligned with Bank 0)
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(crankX - Math.sin(leadPinRad) * crankR * 0.65, crankY + Math.cos(leadPinRad) * crankR * 0.65);
      ctx.lineTo(pinX, pinY);
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(crankX, crankY, 7, 0, Math.PI * 2);
      ctx.arc(pinX, pinY, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      return {
        inX: crankX - Math.sin(halfBankRad) * headReach - cylW * 0.4,
        inY: crankY - Math.cos(halfBankRad) * headReach,
        exX: crankX + Math.sin(halfBankRad) * headReach + cylW * 0.4,
        exY: crankY - Math.cos(halfBankRad) * headReach,
        crankX,
        crankY,
        headY: crankY - Math.cos(halfBankRad) * headReach,
        blockBottomY: crankY + 24,
        cylXs: []
      };
    }

    _drawBoxer(ctx, w, h, physics) {
      const p = physics.preset;
      const crankX = w * 0.5;
      const crankY = h * 0.52;
      const crankR = Math.max(8, Math.min(34, h * 0.1, (w - 210) / 7));
      const rodLen = crankR * 2.5;
      const cylW = Math.max(14, Math.min(68, h * 0.22));
      const pistonH = crankR * 1.05;
      const wallTop = -(rodLen + crankR) - pistonH * 0.45 - 24;
      const wallBottom = Math.min(-2, -(rodLen - crankR) + pistonH * 0.55 + Math.min(6, crankR * 0.25));
      const reach = -wallTop;

      ctx.save();
      // Split bolted Boxer crankcase halves (classic center seam)
      const blkColBox = physics.hw && physics.hw.blockColor ? physics.hw.blockColor : '#475569';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.strokeStyle = blkColBox;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(crankX - crankR - 22, crankY - crankR - 14, (crankR + 22) * 2, (crankR + 14) * 2, 10);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(crankX, crankY - crankR - 14);
      ctx.lineTo(crankX, crankY + crankR + 14);
      ctx.stroke();
      ctx.setLineDash([]);

      // Horizontal timing belt runs out to both left & right cylinder heads (4-stroke only)
      if (!p.isTwoStroke) {
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 3;
        const headDist = reach - 6;
        ctx.beginPath();
        ctx.moveTo(crankX, crankY - 6);
        ctx.lineTo(crankX - headDist, crankY - 6);
        ctx.moveTo(crankX, crankY + 6);
        ctx.lineTo(crankX + headDist, crankY + 6);
        ctx.stroke();
      }

      const banks = [
        { idx: 0, dir: -1, yOff: -16 },
        { idx: Math.floor(p.cylinders / 2), dir: 1, yOff: 16 }
      ];

      for (const b of banks) {
        const st = physics.cylinderStates[b.idx];
        const angle = ((physics.crankAngleDeg - (p.firingOffsetsDeg[b.idx] || 0)) * Math.PI) / 180;
        const rot = b.dir < 0 ? -Math.PI / 2 : Math.PI / 2;

        ctx.save();
        ctx.translate(crankX, crankY + b.yOff * 0.4);
        ctx.rotate(rot);

        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-cylW / 2, wallTop, cylW, wallBottom - wallTop);

        const pinX = Math.sin(angle) * crankR;
        const pinY = -Math.cos(angle) * crankR;
        const pistonY = -(crankR * Math.cos(angle) + Math.sqrt(Math.max(1, rodLen * rodLen - pinX * pinX)));
        const crownY = pistonY - pistonH * 0.45;

        ctx.fillStyle = strokeColor(st.stroke, st.flameIntensity, st.pressureBar);
        ctx.fillRect(-cylW / 2 + 2, wallTop + 2, cylW - 4, Math.max(4, crownY - wallTop));
        this._drawCylinderJackets(ctx, -cylW / 2, wallTop, cylW, wallBottom - wallTop, physics);

        ctx.strokeStyle = physics.hw && physics.hw.blockColor ? physics.hw.blockColor : '#475569';
        ctx.lineWidth = 2;
        ctx.strokeRect(-cylW / 2, wallTop, cylW, wallBottom - wallTop);

        if (p.isTwoStroke) {
          const portY = Math.max(wallTop + 14, wallBottom - pistonH * 0.75);
          ctx.fillStyle = st.intakeLift > 0.1 ? 'rgba(56, 189, 248, 0.85)' : '#1e293b';
          ctx.fillRect(-cylW / 2 - 6, portY, 8, 12);
          ctx.fillStyle = st.exhaustLift > 0.1 ? 'rgba(251, 146, 60, 0.85)' : '#1e293b';
          ctx.fillRect(cylW / 2 - 2, portY - 8, 8, 14);
        }
        this._drawValvesAndPlug(ctx, 0, wallTop, cylW, st, physics.preset.fuelType === 'diesel', Boolean(p.isTwoStroke), physics);
        this._drawPistonAndRod(ctx, 0, 0, 0, crankR, angle, pinX, pinY, 0, pistonY, cylW, pistonH, false, physics);
        ctx.restore();
      }

      // Kurbelwangen zwischen Hauptlager und Hubzapfen (exakt zu den ±90°-Bankachsen ausgerichtet)
      for (const b of banks) {
        const angle = ((physics.crankAngleDeg - (p.firingOffsetsDeg[b.idx] || 0)) * Math.PI) / 180;
        const cyBank = crankY + b.yOff * 0.4;
        const bx = crankX + b.dir * Math.cos(angle) * crankR;
        const by = cyBank + b.dir * Math.sin(angle) * crankR;
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(crankX, cyBank);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(crankX, crankY, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      return {
        inX: crankX - reach,
        inY: crankY - cylW * 0.4,
        exX: crankX + reach,
        exY: crankY - cylW * 0.4,
        crankX,
        crankY,
        headY: crankY - cylW * 0.4,
        blockBottomY: crankY + 24,
        cylXs: []
      };
    }

    _drawRadial(ctx, w, h, physics) {
      const p = physics.preset;
      const cx = w * 0.5;
      const cy = h * 0.48;
      const crankR = Math.max(8, Math.min(25, Math.min(w, h) * 0.065));
      const rodLen = crankR * 2.65;
      const cylW = Math.max(14, Math.min(44, Math.min(w, h) * 0.12));
      const pistonH = crankR * 0.95;
      const radialPadTop = Math.max(14, Math.min(22, crankR * 0.85));
      const radialPadBot = Math.min(4, crankR * 0.12);
      const wallTop = -(rodLen + crankR) - pistonH * 0.45 - radialPadTop;
      const wallBottom = Math.min(-crankR, -(rodLen - crankR) + pistonH * 0.55 + radialPadBot);
      const reach = -wallTop;
      const count = p.cylinders;

      const crankRad = (physics.crankAngleDeg * Math.PI) / 180;
      const pinX = cx + Math.sin(crankRad) * crankR;
      const pinY = cy - Math.cos(crankRad) * crankR;

      // Match each cylinder's geometric radial angle to firingOffsetsDeg[i] % 360 so TDC
      // coincides exactly with phaseDeg === 0 (ignition spark), unless custom offsets collide mod 360.
      const firingDegs = [];
      let canUseFiringAngles = Array.isArray(p.firingOffsetsDeg) && p.firingOffsetsDeg.length >= count;
      if (canUseFiringAngles) {
        for (let i = 0; i < count; i++) {
          const v = p.firingOffsetsDeg[i];
          if (!Number.isFinite(v)) {
            canUseFiringAngles = false;
            break;
          }
          firingDegs.push(((v % 360) + 360) % 360);
        }
      }
      if (canUseFiringAngles) {
        for (let i = 0; i < count && canUseFiringAngles; i++) {
          for (let j = i + 1; j < count; j++) {
            const diff = Math.abs(firingDegs[i] - firingDegs[j]);
            if (Math.min(diff, 360 - diff) < 4) {
              canUseFiringAngles = false;
              break;
            }
          }
        }
      }

      ctx.save();
      // Circular rear exhaust collector ring behind radial engine
      ctx.strokeStyle = physics.headerGlow > 0.15 ? 'rgba(251, 146, 60, 0.78)' : '#475569';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(cx, cy, crankR + rodLen + 20, 0, Math.PI * 2);
      ctx.stroke();

      // Master crankcase hub ring
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, crankR + 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      for (let i = 0; i < count; i++) {
        const bankAngle = canUseFiringAngles
          ? (firingDegs[i] * Math.PI) / 180
          : (i * 2 * Math.PI) / count;
        const st = physics.cylinderStates[i];
        const relAngle = crankRad - bankAngle;
        const localPinX = Math.sin(relAngle) * crankR;
        const localPinY = -Math.cos(relAngle) * crankR;
        const pistonDist = -(crankR * Math.cos(relAngle) + Math.sqrt(Math.max(1, rodLen * rodLen - localPinX * localPinX)));

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(bankAngle);

        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-cylW / 2, wallTop, cylW, wallBottom - wallTop);

        const crownY = pistonDist - pistonH * 0.45;
        ctx.fillStyle = strokeColor(st.stroke, st.flameIntensity, st.pressureBar);
        ctx.fillRect(-cylW / 2 + 2, wallTop + 2, cylW - 4, Math.max(4, crownY - wallTop));

        ctx.strokeStyle = physics.hw && physics.hw.blockColor ? physics.hw.blockColor : '#475569';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(-cylW / 2, wallTop, cylW, wallBottom - wallTop);

        // Air-cooling aluminum barrel fins along both sides of each radial cylinder
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.2;
        for (let fy = wallTop + 8; fy < wallBottom - 6; fy += 7) {
          ctx.beginPath();
          ctx.moveTo(-cylW / 2 - 5, fy);
          ctx.lineTo(-cylW / 2, fy);
          ctx.moveTo(cylW / 2, fy);
          ctx.lineTo(cylW / 2 + 5, fy);
          ctx.stroke();
        }
        if (p.isTwoStroke) {
          const portH = Math.max(6, Math.min(11, pistonH * 0.48));
          const portY = Math.max(wallTop + 10, wallBottom - pistonH * 0.75);
          ctx.fillStyle = st.intakeLift > 0.1 ? 'rgba(56, 189, 248, 0.85)' : '#1e293b';
          ctx.fillRect(-cylW / 2 - 5, portY, 6, portH);
          ctx.fillStyle = st.exhaustLift > 0.1 ? 'rgba(251, 146, 60, 0.85)' : '#1e293b';
          ctx.fillRect(cylW / 2 - 1, portY - portH * 0.5, 6, portH + 2);
        }
        this._drawValvesAndPlug(ctx, 0, wallTop, cylW, st, physics.preset.fuelType === 'diesel', Boolean(p.isTwoStroke), physics);
        this._drawPistonAndRod(ctx, 0, 0, 0, crankR, relAngle, localPinX, localPinY, 0, pistonDist, cylW, pistonH, false, physics);
        ctx.restore();
      }

      // Master crankpin hub
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(pinX, pinY);
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(pinX, pinY, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      return {
        inX: cx - reach * 0.75,
        inY: cy - reach * 0.55,
        exX: cx + reach * 0.75,
        exY: cy - reach * 0.55,
        crankX: cx,
        crankY: cy,
        headY: cy - reach * 0.55,
        blockBottomY: cy + reach,
        cylXs: []
      };
    }

    _drawRotary(ctx, w, h, physics) {
      const cx = w * 0.5;
      const cy = h * 0.53;
      const R = Math.min(w, h) * 0.31;
      const e = R * 0.145; // Eccentricity

      // Continuous forward-only unwrapped eccentric shaft angle (mod 1080° = 1 full rotor turn)
      const presetId = physics.preset ? physics.preset.id : null;
      const rawCrankDeg = ((physics.crankAngleDeg % 360) + 360) % 360;
      if (this._wankelPhysics !== physics || this._wankelPresetId !== presetId || this._wankelPrevCrankDeg === null) {
        this._wankelPhysics = physics;
        this._wankelPresetId = presetId;
        this._wankelPrevCrankDeg = rawCrankDeg;
        this._wankelContDeg = rawCrankDeg;
      } else {
        const delta = (((rawCrankDeg - this._wankelPrevCrankDeg) % 360) + 360) % 360;
        this._wankelContDeg = (this._wankelContDeg + delta) % 1080;
        this._wankelPrevCrankDeg = rawCrankDeg;
      }

      ctx.save();
      // Outer machined aluminum epitrochoid water-cooling jacket housing (waists at left/right: R - e)
      ctx.beginPath();
      const steps = 120;
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * Math.PI * 2;
        const x = cx + (R + 10) * Math.cos(t) - e * Math.cos(3 * t);
        const y = cy + (R + 10) * Math.sin(t) - e * Math.sin(3 * t);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = physics.hw && physics.hw.blockColor ? physics.hw.blockColor : '#475569';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner epitrochoid rotor chamber (waists at left/right: cx ± (R - e), lobes top/bottom: cy ± (R + e))
      const traceChamber = () => {
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const t = (i / steps) * Math.PI * 2;
          const x = cx + R * Math.cos(t) - e * Math.cos(3 * t);
          const y = cy + R * Math.sin(t) - e * Math.sin(3 * t);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
      };
      traceChamber();
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#64748b';
      ctx.stroke();

      // Glowing Intake (upper-left waist) & Exhaust (lower-left waist) ports scaled to selected rotaryPorting
      const rPortId = physics.hw ? physics.hw.rotaryPortId : 'rport_stock';
      const portSize = rPortId === 'rport_peripheral' ? 14 : rPortId === 'rport_full_bridge' ? 11 : rPortId === 'rport_half_bridge' ? 9 : 6;
      const leftWaistX = cx - R + e;
      const rightWaistX = cx + R - e;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.beginPath();
      ctx.roundRect(leftWaistX - 8, cy - portSize * 0.5 - 14, 10, portSize, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(251, 146, 60, 0.78)';
      ctx.beginPath();
      ctx.roundRect(leftWaistX - 8, cy + 14 - portSize * 0.5, 10, portSize, 3);
      ctx.fill();

      // Combustion chamber glow at right waist (spark plug side)
      const st0 = physics.cylinderStates[0];
      if (st0 && st0.flameIntensity > 0.04) {
        traceChamber();
        const grad = ctx.createRadialGradient(rightWaistX - R * 0.14, cy, 4, rightWaistX - R * 0.14, cy, R * 0.52);
        grad.addColorStop(0, `rgba(255, 190, 50, ${st0.flameIntensity * 0.9})`);
        grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = grad;
        ctx.fill();
      }

      // Eccentric shaft & rotor rotation (1/3 shaft speed):
      // At contShaftRad = 0 (ignition TDC), rotor center shifts +e toward right waist and flat flank faces right waist,
      // while all 3 vertices at radius R satisfy v_k = (cx + R cos a_k - e cos 3a_k, cy + R sin a_k - e sin 3a_k) exactly!
      const contShaftRad = (this._wankelContDeg * Math.PI) / 180;
      const rotorCx = cx + e * Math.cos(contShaftRad);
      const rotorCy = cy + e * Math.sin(contShaftRad);
      const rotorAngle = contShaftRad / 3 + Math.PI / 3;

      // Reuleaux triangular rotor vertices touching the epitrochoid cleanly at radius R
      const verts = [];
      for (let k = 0; k < 3; k++) {
        const a = rotorAngle + (k * 2 * Math.PI) / 3;
        verts.push({
          x: rotorCx + R * Math.cos(a),
          y: rotorCy + R * Math.sin(a)
        });
      }

      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const v1 = verts[k];
        const v2 = verts[(k + 1) % 3];
        const midX = (v1.x + v2.x) * 0.5;
        const midY = (v1.y + v2.y) * 0.5;
        const ctrlX = rotorCx + (midX - rotorCx) * 1.42;
        const ctrlY = rotorCy + (midY - rotorCy) * 1.42;
        if (k === 0) ctx.moveTo(v1.x, v1.y);
        ctx.quadraticCurveTo(ctrlX, ctrlY, v2.x, v2.y);
      }
      ctx.closePath();
      ctx.fillStyle = '#334155';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#cbd5e1';
      ctx.stroke();

      // Apex seals riding along the epitrochoid inner wall
      ctx.fillStyle = '#f59e0b';
      for (const v of verts) {
        ctx.beginPath();
        ctx.arc(v.x, v.y, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rotor internal gear with machined teeth & eccentric shaft
      ctx.save();
      const gearR = R * 0.22;
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      const teeth = 16;
      for (let t = 0; t <= teeth * 2; t++) {
        const a = rotorAngle + (t / (teeth * 2)) * Math.PI * 2;
        const tr = t % 2 === 0 ? gearR + 2.5 : gearR - 1.5;
        const gx = rotorCx + Math.cos(a) * tr;
        const gy = rotorCy + Math.sin(a) * tr;
        if (t === 0) ctx.moveTo(gx, gy);
        else ctx.lineTo(gx, gy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Rotating eccentric shaft keyway line to clearly show 3:1 shaft speed!
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(contShaftRad) * 9, cy + Math.sin(contShaftRad) * 9);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();

      // Live continuously rotating chamber status indicators around housing
      const faceColors = ['rgba(56,189,248,0.52)', 'rgba(234,179,8,0.48)', 'rgba(249,115,22,0.58)'];
      for (let k = 0; k < 3; k++) {
        const a = rotorAngle + ((k + 0.5) * 2 * Math.PI) / 3;
        const fx = rotorCx + R * 0.62 * Math.cos(a);
        const fy = rotorCy + R * 0.62 * Math.sin(a);
        ctx.fillStyle = faceColors[k];
        ctx.beginPath();
        ctx.arc(fx, fy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Leading/Trailing spark plugs mounted at the right waist
      ctx.fillStyle = st0 && st0.combustionFlash > 0.1 ? '#fde047' : '#94a3b8';
      ctx.fillRect(rightWaistX - 2, cy - 16, 12, 5);
      ctx.fillRect(rightWaistX - 2, cy + 11, 12, 5);

      ctx.restore();
      return {
        inX: leftWaistX - 10,
        inY: cy - 18,
        exX: rightWaistX + 10,
        exY: cy - 18,
        crankX: cx,
        crankY: cy,
        headY: cy - R * 0.7,
        blockBottomY: cy + R + e + 10,
        cylXs: []
      };
    }

    _drawCylinderStrip(ctx, w, h, physics) {
      const states = physics.cylinderStates;
      const count = states.length;
      const twoRows = count >= 12 && w < 700;
      const perRow = twoRows ? Math.ceil(count / 2) : count;
      const pillW = Math.min(46, (w - 30) / perRow - 4);
      const compact = pillW < 38;

      ctx.save();
      ctx.font = compact ? '600 8.5px Inter, system-ui, sans-serif' : '600 9.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';

      for (let i = 0; i < count; i++) {
        const st = states[i];
        const row = twoRows ? Math.floor(i / perRow) : 0;
        const col = twoRows ? i % perRow : i;
        const rowCount = twoRows ? (row === 0 ? perRow : count - perRow) : count;
        const rowTotalW = rowCount * (pillW + 4) - 4;
        const rowStartX = (w - rowTotalW) / 2;

        const x = rowStartX + col * (pillW + 4);
        const y = twoRows ? h - 38 + row * 17 : h - 22;

        ctx.fillStyle = st.flameIntensity > 0.12 ? 'rgba(249, 115, 22, 0.35)' : 'rgba(15, 23, 42, 0.85)';
        ctx.strokeStyle = st.flameIntensity > 0.12 ? '#fb923c' : '#334155';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x, y, pillW, 14.5, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = st.flameIntensity > 0.12 ? '#fed7aa' : '#94a3b8';
        const label = physics.preset.type === 'rotary' ? `R${i + 1}` : `Z${i + 1}`;
        const strokeTxt = compact ? (STROKE_LABELS[st.stroke] || '').slice(0, 1) : STROKE_LABELS[st.stroke] || '';
        ctx.fillText(compact ? `${label}:${strokeTxt}` : `${label} ${strokeTxt}`, x + pillW / 2, y + 10.5);
      }
      ctx.restore();
    }
  }

  class GaugeRenderer {
    constructor(canvas) {
      this.canvas = canvas;
    }

    render(physics) {
      const { ctx, w, h } = fitCanvas(this.canvas);
      ctx.clearRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.54;
      const radius = Math.min(w, h) * 0.41;

      const redline = physics.ecu.revLimiterRpm;
      const maxScale = Math.ceil((Math.max(physics.preset.maxRpm, redline) + 500) / 1000) * 1000;
      const startAng = Math.PI * 0.78;
      const endAng = Math.PI * 2.22;
      const sweep = endAng - startAng;

      ctx.save();

      // Outer bezel
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAng, endAng);
      ctx.stroke();

      // Redline arc
      const redStart = startAng + (redline / maxScale) * sweep;
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, redStart, endAng);
      ctx.stroke();

      // Active RPM glow arc
      const rpmFrac = Math.min(1, Math.max(0, physics.rpm / maxScale));
      const rpmAng = startAng + rpmFrac * sweep;
      ctx.strokeStyle = physics.rpm >= redline - 250 ? '#ef4444' : '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 10, startAng, rpmAng);
      ctx.stroke();

      // Ticks & Numbers (x1000)
      const maxK = maxScale / 1000;
      const labelStep = maxK > 20 ? 4 : maxK > 12 ? 2 : 1;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let k = 0; k <= maxK * 2; k++) {
        const val = k * 500;
        const frac = val / maxScale;
        const ang = startAng + frac * sweep;
        const isMajor = k % 2 === 0;
        const kVal = k / 2;
        const showLabel = isMajor && (kVal % labelStep === 0);
        const r1 = radius - (isMajor ? 14 : 9);
        const r2 = radius + 4;
        ctx.strokeStyle = val >= redline ? '#ef4444' : isMajor ? '#e2e8f0' : '#64748b';
        ctx.lineWidth = isMajor ? 2.2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
        ctx.stroke();

        if (showLabel) {
          const tx = cx + Math.cos(ang) * (radius - 28);
          const ty = cy + Math.sin(ang) * (radius - 28);
          ctx.fillStyle = val >= redline ? '#f87171' : '#cbd5e1';
          ctx.font = '700 12px Inter, system-ui, sans-serif';
          ctx.fillText(String(kVal), tx, ty);
        }
      }

      // Needle
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(249, 115, 22, 0.7)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(rpmAng) * 14, cy - Math.sin(rpmAng) * 14);
      ctx.lineTo(cx + Math.cos(rpmAng) * (radius - 8), cy + Math.sin(rpmAng) * (radius - 8));
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Center hub
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Digital RPM readout
      const rpmFontSize = Math.max(16, Math.round(radius * 0.31));
      ctx.fillStyle = '#f8fafc';
      ctx.font = `700 ${rpmFontSize}px "JetBrains Mono", Consolas, monospace`;
      ctx.fillText(String(Math.round(physics.rpm)), cx, cy + radius * 0.42);
      ctx.fillStyle = '#64748b';
      ctx.font = '600 10px Inter, system-ui, sans-serif';
      ctx.fillText('U/MIN  (x1000)', cx, cy + radius * 0.62);

      // Gear indicator badge (shows shifting arrow during active shift, D for CVT)
      const isCvt = physics.hw && physics.hw.transmission && physics.hw.transmission.kind === 'cvt';
      let gearText = physics.gear === 0 ? 'N' : isCvt ? 'D' : String(physics.gear);
      if (physics.shiftState && physics.shiftState.active) {
        gearText = `${physics.shiftState.fromGear}→${physics.shiftState.toGear}`;
      } else if (physics.clutchPedal > 0.7 && physics.gear > 0) {
        gearText = 'K';
      }
      const shifting = physics.shiftState && physics.shiftState.active;
      ctx.fillStyle = shifting ? 'rgba(249, 115, 22, 0.25)' : 'rgba(56, 189, 248, 0.14)';
      ctx.strokeStyle = shifting ? '#f97316' : 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(cx - 20, cy - radius * 0.46, 40, 20, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = shifting ? '#fdba74' : '#38bdf8';
      ctx.font = '700 11.5px "JetBrains Mono", Consolas, monospace';
      ctx.fillText(gearText, cx, cy - radius * 0.46 + 10.5);

      ctx.restore();
    }
  }

  class DynoRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.hoverXNorm = null;
      if (canvas) {
        canvas.addEventListener('mousemove', (e) => {
          const rect = canvas.getBoundingClientRect();
          const padL = 42;
          const padR = 42;
          const plotW = Math.max(40, rect.width - padL - padR);
          const norm = (e.clientX - rect.left - padL) / plotW;
          this.hoverXNorm = norm >= 0 && norm <= 1 ? norm : null;
        });
        canvas.addEventListener('mouseleave', () => {
          this.hoverXNorm = null;
        });
      }
    }

    _sampleAtRpm(samples, targetRpm) {
      if (!samples || samples.length === 0) return null;
      if (targetRpm < samples[0].rpm || targetRpm > samples[samples.length - 1].rpm) return null;
      for (let i = 0; i < samples.length - 1; i++) {
        const a = samples[i];
        const b = samples[i + 1];
        if (targetRpm >= a.rpm && targetRpm <= b.rpm) {
          const t = (targetRpm - a.rpm) / Math.max(1, b.rpm - a.rpm);
          return {
            powerPs: a.powerPs + (b.powerPs - a.powerPs) * t,
            torqueNm: a.torqueNm + (b.torqueNm - a.torqueNm) * t
          };
        }
      }
      return samples[samples.length - 1];
    }

    render(physics) {
      const { ctx, w, h } = fitCanvas(this.canvas);
      ctx.clearRect(0, 0, w, h);

      const padL = 42;
      const padR = 42;
      const padT = 34;
      const padB = 26;
      const plotW = Math.max(40, w - padL - padR);
      const plotH = Math.max(40, h - padT - padB);

      const liveCurve = physics.getDynoCurve();
      const history = physics.dynoHistory || [];

      // Build ordered list of runs to render (up to 3 total: older -> newest)
      const runs = [];
      let peakPsLive = 0;
      let peakPsRpmLive = 0;
      let peakNmLive = 0;
      let peakNmRpmLive = 0;
      for (const pt of liveCurve) {
        if (pt.powerPs > peakPsLive) { peakPsLive = pt.powerPs; peakPsRpmLive = pt.rpm; }
        if (pt.torqueNm > peakNmLive) { peakNmLive = pt.torqueNm; peakNmRpmLive = pt.rpm; }
      }
      const liveHash = `${liveCurve.length}:${Math.round(peakPsLive)}:${peakPsRpmLive}:${Math.round(peakNmLive)}`;
      const liveAlreadySaved = liveHash === physics._lastArchivedHash && history.length > 0;

      if (liveCurve.length >= 2 && !liveAlreadySaved) {
        const pastRuns = history.slice(-2);
        for (const r of pastRuns) runs.push(r);
        runs.push({
          runNumber: (history.length > 0 ? history[history.length - 1].runNumber : 0) + 1,
          label: physics.dynoSweep.active ? 'Live-Lauf' : 'Aktuell',
          peakPs: peakPsLive,
          peakPsRpm: peakPsRpmLive,
          peakNm: peakNmLive,
          peakNmRpm: peakNmRpmLive,
          samples: liveCurve
        });
      } else {
        for (const r of history.slice(-3)) runs.push(r);
      }

      let maxRpm = Math.ceil(Math.max(physics.preset.maxRpm, physics.ecu.revLimiterRpm) / 1000) * 1000;
      let maxValY = Math.max(10, physics.preset.peakTorqueNm * 1.25);
      for (const r of runs) {
        for (const pt of r.samples) {
          if (pt.rpm > maxRpm) maxRpm = Math.ceil(pt.rpm / 1000) * 1000;
          if (pt.powerPs > maxValY) maxValY = pt.powerPs;
          if (pt.torqueNm > maxValY) maxValY = pt.torqueNm;
        }
      }
      const yStep =
        maxValY <= 16
          ? 2
          : maxValY <= 40
          ? 5
          : maxValY <= 80
          ? 10
          : maxValY <= 160
          ? 20
          : maxValY <= 400
          ? 50
          : 100;
      const estMaxScale = Math.max(10, Math.ceil(maxValY / yStep) * yStep);

      // Distinct comparison styles per slot (oldest dotted -> middle dashed -> newest solid bright)
      const styleSets = [
        // Latest / Active (index = runs.length - 1)
        { psCol: '#f97316', nmCol: '#38bdf8', dash: [], width: 2.6, alpha: 1.0 },
        // Previous (-1)
        { psCol: '#c084fc', nmCol: '#34d399', dash: [7, 4], width: 2.0, alpha: 0.86 },
        // Oldest (-2)
        { psCol: '#facc15', nmCol: '#f472b6', dash: [2, 4], width: 1.8, alpha: 0.78 }
      ];

      ctx.save();
      // Grid lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const y = padT + (plotH * i) / 4;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(padL + plotW, y);
        ctx.stroke();

        const rawVal = estMaxScale * (1 - i / 4);
        const valText = estMaxScale < 40 && rawVal % 1 !== 0 ? rawVal.toFixed(1) : String(Math.round(rawVal));
        ctx.fillStyle = '#64748b';
        ctx.font = '500 10px Inter, system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(valText, padL - 6, y + 3);
      }

      const steps = Math.max(2, Math.floor(maxRpm / 1000));
      const xStep = steps > 20 ? 4 : steps > 12 ? 2 : 1;
      ctx.textAlign = 'center';
      for (let k = 0; k <= steps; k++) {
        const rpm = k * 1000;
        const x = padL + (rpm / maxRpm) * plotW;
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + plotH);
        ctx.stroke();
        if (k % xStep === 0) {
          ctx.fillStyle = '#64748b';
          ctx.fillText(`${k}k`, x, padT + plotH + 15);
        }
      }

      if (runs.length > 0 && runs.some((r) => r.samples.length >= 2)) {
        for (let idx = 0; idx < runs.length; idx++) {
          const run = runs[idx];
          if (run.samples.length < 2) continue;
          const distFromLatest = runs.length - 1 - idx;
          const st = styleSets[Math.min(2, distFromLatest)];
          this._plotSeries(ctx, run.samples, 'torqueNm', st.nmCol, padL, padT, plotW, plotH, maxRpm, estMaxScale, st.dash, st.width, st.alpha);
          this._plotSeries(ctx, run.samples, 'powerPs', st.psCol, padL, padT, plotW, plotH, maxRpm, estMaxScale, st.dash, st.width, st.alpha);

          // Peak PS dot on each curve
          if (run.peakPs > 1) {
            const px = padL + Math.min(1, run.peakPsRpm / maxRpm) * plotW;
            const py = padT + plotH - Math.min(1, run.peakPs / estMaxScale) * plotH;
            ctx.fillStyle = st.psCol;
            ctx.beginPath();
            ctx.arc(px, py, distFromLatest === 0 ? 4 : 3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 11.5px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('„Dyno-Lauf“ oder Vollgas geben', padL + plotW / 2, padT + plotH / 2 - 8);
        ctx.fillText('Letzte 3 Läufe gespeichert', padL + plotW / 2, padT + plotH / 2 + 10);
      }

      // Live RPM vertical marker
      if (physics.rpm > 300) {
        const curX = padL + Math.min(1, physics.rpm / maxRpm) * plotW;
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.32)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(curX, padT);
        ctx.lineTo(curX, padT + plotH);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Interactive hover inspection crosshair & comparison tooltip
      if (this.hoverXNorm !== null && runs.length > 0) {
        const hRpm = Math.round((this.hoverXNorm * maxRpm) / 50) * 50;
        const hx = padL + this.hoverXNorm * plotW;
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(hx, padT);
        ctx.lineTo(hx, padT + plotH);
        ctx.stroke();

        const rows = [];
        for (let idx = 0; idx < runs.length; idx++) {
          const r = runs[idx];
          const val = this._sampleAtRpm(r.samples, hRpm);
          if (val) {
            const st = styleSets[Math.min(2, runs.length - 1 - idx)];
            rows.push({ label: r.label, ps: Math.round(val.powerPs), nm: Math.round(val.torqueNm), col: st.psCol });
          }
        }
        if (rows.length > 0) {
          const boxW = 148;
          const boxH = 18 + rows.length * 14;
          const bx = hx + boxW + 10 < w - padR ? hx + 8 : Math.max(padL + 2, hx - boxW - 8);
          const by = padT + 4;
          ctx.fillStyle = 'rgba(10, 16, 27, 0.9)';
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(bx, by, boxW, boxH, 5);
          ctx.fill();
          ctx.stroke();
          ctx.textAlign = 'left';
          ctx.font = '700 9.5px "JetBrains Mono", Consolas, monospace';
          ctx.fillStyle = '#e2e8f0';
          ctx.fillText(`@ ${hRpm} U/min`, bx + 6, by + 13);
          rows.forEach((rw, i) => {
            ctx.fillStyle = rw.col;
            ctx.fillText(`${rw.label.slice(0, 7)}: ${rw.ps}PS / ${rw.nm}Nm`, bx + 6, by + 26 + i * 14);
          });
        }
      }

      // Top Comparison Strip: Peak stats of latest + up to 2 prior runs + Delta
      const latest = runs[runs.length - 1];
      ctx.font = '600 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'left';
      if (latest && latest.peakPs > 1) {
        ctx.fillStyle = '#f97316';
        ctx.fillText(`● ${Math.round(latest.peakPs)} PS @ ${latest.peakPsRpm}`, padL, 12);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(`● ${Math.round(latest.peakNm)} Nm @ ${latest.peakNmRpm}`, padL + 112, 12);
      } else {
        ctx.fillStyle = '#f97316';
        ctx.fillText('● Leistung (PS)', padL, 12);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('● Drehmoment (Nm)', padL + 100, 12);
      }

      // Right-aligned delta & saved run chips
      ctx.textAlign = 'right';
      if (runs.length >= 2) {
        const prev = runs[runs.length - 2];
        const dPs = Math.round(latest.peakPs - prev.peakPs);
        const dNm = Math.round(latest.peakNm - prev.peakNm);
        ctx.fillStyle = dPs >= 0 ? '#4ade80' : '#f87171';
        ctx.fillText(`Δ ${dPs >= 0 ? '+' : ''}${dPs} PS / ${dNm >= 0 ? '+' : ''}${dNm} Nm`, w - padR, 12);
      }

      // Second header line: saved run legend markers (PS color + dash indicator)
      if (runs.length > 0) {
        let lx = padL;
        ctx.textAlign = 'left';
        ctx.font = '600 9.5px Inter, system-ui, sans-serif';
        for (let idx = 0; idx < runs.length; idx++) {
          const r = runs[idx];
          const st = styleSets[Math.min(2, runs.length - 1 - idx)];
          ctx.strokeStyle = st.psCol;
          ctx.lineWidth = 2;
          ctx.setLineDash(st.dash);
          ctx.beginPath();
          ctx.moveTo(lx, 23);
          ctx.lineTo(lx + 14, 23);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = st.psCol;
          const chipTxt = `${r.label}: ${Math.round(r.peakPs)}PS`;
          ctx.fillText(chipTxt, lx + 17, 26);
          lx += Math.max(78, chipTxt.length * 5.6 + 24);
          if (lx > w - 40) break;
        }
      }
      ctx.restore();
    }

    _plotSeries(ctx, curve, field, color, padL, padT, plotW, plotH, maxRpm, maxY, dash = [], width = 2.4, alpha = 1.0) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      curve.forEach((pt, idx) => {
        const x = padL + Math.min(1, pt.rpm / maxRpm) * plotW;
        const y = padT + plotH - Math.min(1, pt[field] / maxY) * plotH;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  class ScopeRenderer {
    constructor(canvas) {
      this.canvas = canvas;
    }

    render(audio) {
      const { ctx, w, h } = fitCanvas(this.canvas);
      ctx.clearRect(0, 0, w, h);

      // Center zero line
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      const samples = audio.scopeSamples;
      if (samples && samples.length > 1) {
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i < samples.length; i++) {
          const x = (i / (samples.length - 1)) * w;
          const y = h / 2 - samples[i] * (h * 0.42);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  class KinematicsRenderer {
    constructor(canvas) {
      this.canvas = canvas;
    }

    render(physics) {
      const { ctx, w, h } = fitCanvas(this.canvas);
      ctx.clearRect(0, 0, w, h);
      if (!EngineSim.samplePistonKinematics) return;

      const p = physics.preset;
      const rpm = Math.max(800, physics.rpm || p.idleRpm || 1000);
      const samples = EngineSim.samplePistonKinematics(p, rpm, 8);
      if (!samples || samples.length < 2) return;

      const padL = 8, padR = 8, padT = 18, padB = 16;
      const plotW = Math.max(40, w - padL - padR);
      const plotH = Math.max(30, h - padT - padB);
      const cycleEnd = samples[samples.length - 1].angleDeg;

      let maxPos = 1, maxVel = 1, maxAcc = 1;
      for (const s of samples) {
        if (s.posMm > maxPos) maxPos = s.posMm;
        if (Math.abs(s.velMps) > maxVel) maxVel = Math.abs(s.velMps);
        if (Math.abs(s.accMps2) > maxAcc) maxAcc = Math.abs(s.accMps2);
      }

      ctx.save();
      // Center line
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, padT + plotH * 0.5);
      ctx.lineTo(padL + plotW, padT + plotH * 0.5);
      ctx.stroke();

      const drawCurve = (getter, scaleMax, centerZero, color) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i < samples.length; i++) {
          const s = samples[i];
          const x = padL + (s.angleDeg / cycleEnd) * plotW;
          const v = getter(s) / Math.max(1e-6, scaleMax);
          const y = centerZero
            ? padT + plotH * 0.5 - v * (plotH * 0.44)
            : padT + (1 - v) * plotH;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };

      drawCurve((s) => s.posMm, maxPos, false, '#38bdf8'); // Travel
      drawCurve((s) => s.velMps, maxVel, true, '#fbbf24'); // Velocity
      drawCurve((s) => s.accMps2, maxAcc, true, '#f87171'); // Acceleration

      // Live crank angle cursor
      const curDeg = ((physics.crankAngleDeg % cycleEnd) + cycleEnd) % cycleEnd;
      const cx = padL + (curDeg / cycleEnd) * plotW;
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, padT);
      ctx.lineTo(cx, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);

      // Tiny crisp legend
      ctx.font = '600 9.5px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(`Weg ${maxPos.toFixed(0)}mm`, padL + 2, 11);
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(`v ±${maxVel.toFixed(1)}m/s`, padL + 78, 11);
      ctx.fillStyle = '#f87171';
      ctx.fillText(`a ±${Math.round(maxAcc / 9.80665)}g`, padL + 158, 11);

      ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
      ctx.fillText(`0°`, padL, h - 4);
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(cycleEnd / 2)}°`, padL + plotW * 0.5, h - 4);
      ctx.textAlign = 'right';
      ctx.fillText(`${cycleEnd}° KW`, padL + plotW, h - 4);
      ctx.restore();
    }
  }

  EngineSim.EngineRenderer = EngineRenderer;
  EngineSim.GaugeRenderer = GaugeRenderer;
  EngineSim.DynoRenderer = DynoRenderer;
  EngineSim.ScopeRenderer = ScopeRenderer;
  EngineSim.KinematicsRenderer = KinematicsRenderer;
})(window);
