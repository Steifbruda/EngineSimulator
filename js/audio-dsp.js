(function (root) {
  'use strict';

  /**
   * Shared procedural cycle-by-cycle engine audio DSP core.
   * Features:
   * - Cycle-to-cycle per-cylinder combustion dispersion (organic idle & rev texture)
   * - Asymmetric exhaust blowdown pulses tailored for 4-stroke, 2-stroke, Diesel, and Wankel
   * - 3-path exhaust waveguide (primary header collector + secondary pipe + Helmholtz chamber)
   * - Asymmetric exhaust saturation for realistic rasp, bark, and V8/Boxer rumble
   * - Discrete multi-layered overrun pops & bangs / ALS / Launch bangs with sub-thump
   * - Resonant intake/ITB induction roar, turbo spool whistle, pitch-sweeping compressor flutter,
   *   supercharger whine, screamer pipe, diesel injection clatter, knock ping, and gear whine.
   */
  class EngineAudioDSP {
    constructor(sampleRate) {
      this.sampleRate = sampleRate || 48000;
      this.crankDeg = 0;

      this.state = {
        rpm: 0,
        timeScale: 1.0,
        throttle: 0,
        ignitionOn: false,
        starterActive: false,
        limiterCut: false,
        turboSpool: 0,
        bovPulse: 0,
        backfirePulse: 0,
        wastegateOpen: 0,
        screamerPipe: 0,
        compressorFlutter: 0,
        superWhine: 0,
        intakeGain: 0.5,
        itbRasp: 0,
        knockLevel: 0,
        gearWhine: 0,
        vehicleSpeedKmh: 0,
        inGear: false,
        redlineRpm: 8000,
        exhaustOpenness: 0.7,
        crackleIntensity: 0.5,
        cylinders: 4,
        cycleDeg: 720,
        firingOffsetsDeg: [0, 540, 180, 360],
        bankIndices: [0, 0, 0, 0],
        bankPhaseOffsetMs: [0, 0],
        isRotary: false,
        isTwoStroke: false,
        isDiesel: false,
        exhaustResonanceHz: 130,
        bassGain: 0.75,
        rasp: 0.5,
        mechanicalNoise: 0.35,
        turboWhistle: 0.0
      };

      // 3-path exhaust waveguide delay lines
      this.pipeLenMax = 2048;
      this.pipeBuf1 = new Float32Array(this.pipeLenMax); // Main exhaust pipe (bass/rumble)
      this.pipeBuf2 = new Float32Array(this.pipeLenMax); // Secondary pipe (mid growl/rasp)
      this.pipeBuf3 = new Float32Array(this.pipeLenMax); // Short header/collector reflection
      this.pipeIdx1 = 0;
      this.pipeIdx2 = 0;
      this.pipeIdx3 = 0;
      this.pipeLp1 = 0;
      this.pipeLp2 = 0;
      this.pipeLp3 = 0;

      // Filter states
      this.dcPrevX = 0;
      this.dcPrevY = 0;
      this.lpExh1 = 0;
      this.lpExh2 = 0;
      this.tailPrev = 0;
      this.tailShelf = 0;
      this.subLp = 0;
      this.intakeLp = 0;
      this.intakeHp = 0;
      this.intakeRes = 0;
      this.bovLp = 0;
      this.popLp = 0;
      this.popSubLp = 0;
      this.mechHp = 0;
      this.prevWhite = 0;

      // Phase accumulators
      this.turboPhase = 0;
      this.superPhase = 0;
      this.starterPhase = 0;
      this.knockPhase = 0;
      this.flutterPhase = 0;
      this.gearPhase = 0;
      this.twoStrokeRingPhase = 0;
      this.twoStrokeRingEnv = 0;

      // Per-cylinder cyclic dispersion (max 24 cyls)
      this.cylJitterAmp = new Float32Array(24);
      this.cylJitterPhase = new Float32Array(24);
      this.cylPrevPhase = new Float32Array(24);
      for (let i = 0; i < 24; i++) {
        this.cylJitterAmp[i] = 1.0;
        this.cylJitterPhase[i] = 0.0;
        this.cylPrevPhase[i] = 0.0;
      }

      // Noise & pop burst states
      this.rng = 1234567;
      this.pinkB0 = 0;
      this.pinkB1 = 0;
      this.pinkB2 = 0;
      this.popEnvelope = 0;
      this.popSubEnv = 0;
      this.popDecayRate = 28;
      this.popCrackleTimer = 0;
      this.lastPopTrigger = 0;
      this.prevRpm = 0;

      // Oscilloscope ring buffer
      this.scopeBuffer = new Float32Array(128);
      this.scopeIdx = 0;
      this.scopeDecim = 0;
    }

    updateParams(params) {
      if (!params) return;
      Object.assign(this.state, params);
    }

    _whiteNoise() {
      this.rng = (this.rng * 1664525 + 1013904223) | 0;
      return this.rng / 2147483648;
    }

    _pinkNoise() {
      const white = this._whiteNoise();
      this.pinkB0 = 0.99765 * this.pinkB0 + white * 0.099046;
      this.pinkB1 = 0.96300 * this.pinkB1 + white * 0.2965164;
      this.pinkB2 = 0.57000 * this.pinkB2 + white * 1.0526913;
      return (this.pinkB0 + this.pinkB1 + this.pinkB2 + white * 0.1848) * 0.24;
    }

    processBlock(output, gain) {
      const st = this.state;
      const sr = this.sampleRate;
      const invSr = 1 / sr;
      const n = output.length;

      const rpm = Math.max(0, st.rpm);
      const ts = st.timeScale !== undefined ? Math.max(0.02, Math.min(1.0, st.timeScale)) : 1.0;
      const degPerSample = ((rpm * ts) / 60) * 360 * invSr;
      const cycleDeg = st.cycleDeg || 720;
      const cyls = Math.min(24, Math.max(1, st.cylinders || 4));
      const offsets = st.firingOffsetsDeg;
      const banks = st.bankIndices;
      const bankDelayMs = st.bankPhaseOffsetMs;

      const running = rpm > 45;
      const firingActive = st.ignitionOn && !st.limiterCut && rpm > 140;
      const throttle = Math.max(0, Math.min(1.0, st.throttle));
      const load = 0.42 + throttle * 0.92;
      const rpmNorm = Math.min(1.35, rpm / Math.max(1000, st.redlineRpm));
      const openFactor = Math.max(0.12, Math.min(1.0, st.exhaustOpenness));

      // Detect rapid throttle lift for subtle organic overrun burble
      const isOverrun = running && st.ignitionOn && throttle < 0.08 && rpm > Math.max(1600, st.redlineRpm * 0.28);

      // Exhaust low-pass cutoff scales strongly with throttle, RPM, and exhaust openness
      const exhCutoffHz =
        (580 + openFactor * 3600 + throttle * 1650 * openFactor + rpmNorm * 2100 * openFactor) *
        (0.28 + 0.72 * ts);
      const lpAlpha = Math.min(0.95, (2 * Math.PI * exhCutoffHz) / (2 * Math.PI * exhCutoffHz + sr));

      // 3-path waveguide delay lengths tuned to engine's exhaust resonance
      const resHz = Math.max(52, Math.min(340, st.exhaustResonanceHz));
      const delaySamples1 = Math.max(24, Math.min(this.pipeLenMax - 2, Math.round(sr / (resHz * 1.48))));
      const delaySamples2 = Math.max(24, Math.min(this.pipeLenMax - 2, Math.round(sr / (resHz * 2.31))));
      const delaySamples3 = Math.max(16, Math.min(this.pipeLenMax - 2, Math.round(sr / (resHz * 3.85))));
      const feedback1 = Math.min(0.72, 0.36 + st.bassGain * 0.25);
      const feedback2 = Math.min(0.68, 0.26 + st.rasp * 0.27);
      const feedback3 = Math.min(0.55, 0.16 + openFactor * 0.22 + st.rasp * 0.12);

      // Discrete backfire / ALS / Launch pop trigger
      if (st.backfirePulse > 0.18 && st.backfirePulse > this.lastPopTrigger + 0.06) {
        this.popEnvelope = Math.min(1.55, this.popEnvelope + st.backfirePulse * (0.95 + Math.abs(this._whiteNoise()) * 0.45));
        this.popSubEnv = Math.min(1.35, this.popSubEnv + st.backfirePulse * 0.9);
        this.popDecayRate = 18 + Math.abs(this._whiteNoise()) * 28;
      }
      this.lastPopTrigger = st.backfirePulse;

      // Subtle random overrun burble crackles
      const crackleAmt = Math.max(0, Math.min(1.5, st.crackleIntensity || 0));
      if (isOverrun && crackleAmt > 0.2 && this.popCrackleTimer <= 0) {
        if (Math.abs(this._whiteNoise()) < crackleAmt * 0.095 * (0.4 + openFactor * 0.7)) {
          const strength = 0.28 + Math.abs(this._whiteNoise()) * 0.55 * crackleAmt;
          this.popEnvelope = Math.min(1.1, this.popEnvelope + strength);
          this.popSubEnv = Math.min(0.8, this.popSubEnv + strength * 0.65);
          this.popDecayRate = 32 + Math.abs(this._whiteNoise()) * 36;
          this.popCrackleTimer = Math.round(sr * (0.045 + Math.abs(this._whiteNoise()) * 0.14));
        }
      }
      if (this.popCrackleTimer > 0) this.popCrackleTimer = Math.max(0, this.popCrackleTimer - n);

      // Dispersion factor higher at idle, tighter at high RPM
      const dispScale = Math.max(0.02, 0.14 - rpmNorm * 0.09);

      for (let i = 0; i < n; i++) {
        this.crankDeg = (this.crankDeg + degPerSample) % cycleDeg;

        let exhaustPulseSum = 0;
        let mechImpulse = 0;
        let subPulse = 0;

        if (running) {
          for (let c = 0; c < cyls; c++) {
            const bank = banks[c] || 0;
            const delayDeg = ((bankDelayMs[bank] || 0) * 0.001) * (rpm / 60) * 360;
            const basePhase = (this.crankDeg - (offsets[c] || 0) - delayDeg + cycleDeg * 2) % cycleDeg;

            // Update per-cylinder cyclic dispersion once per cycle wrap
            if (basePhase < this.cylPrevPhase[c]) {
              this.cylJitterAmp[c] = 1.0 + this._whiteNoise() * dispScale * (st.isDiesel ? 1.2 : 1.0);
              this.cylJitterPhase[c] = this._whiteNoise() * (st.isTwoStroke ? 2.5 : 4.2) * (1.0 - Math.min(0.7, rpmNorm));
            }
            this.cylPrevPhase[c] = basePhase;

            const phase = (basePhase + this.cylJitterPhase[c] + cycleDeg) % cycleDeg;
            const cAmp = this.cylJitterAmp[c];

            if (firingActive) {
              const pulseWidth = st.isRotary ? 62 : st.isTwoStroke ? 58 : st.isDiesel ? 96 : 112;
              if (phase < pulseWidth) {
                const u = phase / pulseWidth;
                // Sharp exhaust blowdown rise + exponential decay
                const rise = Math.min(1, u * (st.isTwoStroke ? 30.0 : st.isRotary ? 28.0 : 24.0));
                const decay = Math.exp(-u * (4.0 - st.rasp * 1.15 - throttle * 0.45));
                const env = rise * decay * cAmp;

                let wave;
                if (st.isRotary) {
                  // Sawtooth-leaning peripheral port brap with biting upper harmonics
                  wave =
                    Math.sin(u * Math.PI * 1.95) * 0.90 +
                    Math.sin(u * Math.PI * 4.1) * (0.68 + st.rasp * 0.35) +
                    Math.sin(u * Math.PI * 8.2) * (0.36 + st.rasp * 0.28) -
                    0.22 * (u > 0.55 ? 1 : 0);
                } else if (st.isTwoStroke) {
                  // Crisp expansion-chamber blowdown
                  wave =
                    Math.sin(u * Math.PI * 2.2) * 0.85 +
                    Math.sin(u * Math.PI * 5.0) * (0.62 + st.rasp * 0.3) +
                    Math.sin(u * Math.PI * 9.5) * 0.34;
                  if (u < 0.08) this.twoStrokeRingEnv = Math.min(1.2, this.twoStrokeRingEnv + 0.08 * cAmp);
                } else {
                  // 4-stroke asymmetric blowdown + load-dependent harmonic bark
                  const bark = 0.25 + throttle * 0.65;
                  wave =
                    Math.sin(u * Math.PI * 1.75) * 0.98 +
                    Math.sin(u * Math.PI * 3.55) * (0.48 + st.rasp * 0.38 + st.itbRasp * 0.28) * bark +
                    Math.sin(u * Math.PI * 7.1) * (0.24 * openFactor + st.rasp * 0.26) * bark +
                    Math.sin(u * Math.PI * 11.4) * (0.12 * openFactor * throttle * (0.4 + st.rasp));
                }

                // Subtle low-end pressure thump for physical weight
                subPulse += Math.exp(-u * 6.5) * Math.sin(u * Math.PI * 1.15) * cAmp * load;
                exhaustPulseSum += env * wave * load;
              }

              // Exhaust scavenge/rarefaction secondary wave on 4-stroke engines
              if (!st.isRotary && !st.isTwoStroke && phase >= 160 && phase < 250) {
                const v = (phase - 160) / 90;
                exhaustPulseSum -= Math.sin(v * Math.PI) * Math.cos(v * Math.PI * 1.5) * 0.21 * load * cAmp;
              }

              // Mechanical valvetrain / Diesel pilot+main injection knock transient
              if (phase < 18) {
                const m = 1 - phase / 18;
                const mainKnock = m * m * st.mechanicalNoise * (st.isDiesel ? 2.55 : 0.85);
                const pilotKnock = st.isDiesel && phase > 5 && phase < 12 ? 0.55 * st.mechanicalNoise : 0;
                mechImpulse += (mainKnock + pilotKnock) * cAmp;
              }
            } else {
              // Compression / overrun pumping chug when ignition or limiter is cut
              const compPhase = st.isRotary || st.isTwoStroke ? (phase + 45) % 360 : (phase + 120) % 720;
              if (compPhase < 90) {
                const u = compPhase / 90;
                const env = Math.sin(u * Math.PI);
                exhaustPulseSum += env * Math.sin(u * Math.PI * 2.1) * 0.44 * (st.starterActive ? 1.5 : 0.9) * cAmp;
                subPulse += env * 0.35;
              }
            }
          }

          const normDiv = Math.sqrt(Math.max(1, cyls * 0.54));
          exhaustPulseSum /= normDiv;
          subPulse /= normDiv;
        }

        // Two-stroke expansion chamber high-Q metallic ring ("ring-ding-ding")
        let twoStrokeRing = 0;
        if (st.isTwoStroke && this.twoStrokeRingEnv > 0.005) {
          const ringHz = 360 + resHz * 1.35 + rpmNorm * 420;
          this.twoStrokeRingPhase = (this.twoStrokeRingPhase + 2 * Math.PI * ringHz * invSr) % (Math.PI * 2);
          twoStrokeRing = Math.sin(this.twoStrokeRingPhase) * this.twoStrokeRingEnv * 0.24 * openFactor;
          this.twoStrokeRingEnv *= Math.exp(-42 * invSr);
        }

        // 3-path exhaust waveguide resonator
        const rIdx1 = (this.pipeIdx1 - delaySamples1 + this.pipeLenMax) % this.pipeLenMax;
        const rIdx2 = (this.pipeIdx2 - delaySamples2 + this.pipeLenMax) % this.pipeLenMax;
        const rIdx3 = (this.pipeIdx3 - delaySamples3 + this.pipeLenMax) % this.pipeLenMax;
        const tap1 = this.pipeBuf1[rIdx1];
        const tap2 = this.pipeBuf2[rIdx2];
        const tap3 = this.pipeBuf3[rIdx3];

        this.pipeLp1 += 0.26 * (tap1 - this.pipeLp1);
        this.pipeLp2 += 0.42 * (tap2 - this.pipeLp2);
        this.pipeLp3 += 0.58 * (tap3 - this.pipeLp3);

        // Asymmetric exhaust pressure waveshaper (adds realistic even-harmonic warmth & rasp)
        const drive = 1.65 + openFactor * 1.35 + throttle * 0.75;
        const drivenPulse = Math.tanh(exhaustPulseSum * drive + 0.12 * exhaustPulseSum * exhaustPulseSum * (openFactor - 0.1));

        this.pipeBuf1[this.pipeIdx1] = Math.max(-2.5, Math.min(2.5, drivenPulse + this.pipeLp1 * feedback1));
        this.pipeBuf2[this.pipeIdx2] = Math.max(-2.5, Math.min(2.5, drivenPulse * 0.72 + this.pipeLp2 * feedback2));
        this.pipeBuf3[this.pipeIdx3] = Math.max(-2.5, Math.min(2.5, drivenPulse * 0.52 + this.pipeLp3 * feedback3));
        this.pipeIdx1 = (this.pipeIdx1 + 1) % this.pipeLenMax;
        this.pipeIdx2 = (this.pipeIdx2 + 1) % this.pipeLenMax;
        this.pipeIdx3 = (this.pipeIdx3 + 1) % this.pipeLenMax;

        // Low-end sub-body filter for satisfying chest rumble
        this.subLp += 0.015 * (subPulse - this.subLp);

        const resonatorMix =
          drivenPulse * 0.68 +
          this.pipeLp1 * (0.58 * st.bassGain) +
          this.pipeLp2 * (0.42 + 0.26 * st.rasp) +
          this.pipeLp3 * (0.20 + 0.22 * openFactor) +
          this.subLp * (0.42 * st.bassGain) +
          twoStrokeRing;

        // 2-pole exhaust low-pass + tailpipe tip radiation presence
        this.lpExh1 += lpAlpha * (resonatorMix - this.lpExh1);
        this.lpExh2 += lpAlpha * (this.lpExh1 - this.lpExh2);
        const tailDiff = this.lpExh2 - this.tailPrev;
        this.tailPrev = this.lpExh2;
        this.tailShelf += 0.22 * (tailDiff - this.tailShelf);
        const exhaustAudio = (this.lpExh2 + this.tailShelf * (0.45 + openFactor * 0.95)) * (0.92 + openFactor * 0.48);

        // Resonant Intake / ITB induction roar
        const pink = this._pinkNoise();
        const intakeAlpha = 0.08 + rpmNorm * 0.21 + throttle * 0.06;
        this.intakeLp += intakeAlpha * (pink - this.intakeLp);
        this.intakeHp += 0.022 * (this.intakeLp - this.intakeHp);
        const intakeBand = this.intakeLp - this.intakeHp;
        // Subtle airbox resonance boost linked to crank pulses
        this.intakeRes += 0.14 * (intakeBand * (1 + drivenPulse * 0.35) - this.intakeRes);
        const intakeLevel =
          running && st.ignitionOn
            ? (0.07 + throttle * (0.52 + st.itbRasp * 0.25) * st.intakeGain) * (0.32 + 0.8 * rpmNorm)
            : 0;
        const intakeAudio = (intakeBand * 0.6 + this.intakeRes * 0.55) * intakeLevel;

        // Mechanical noise (valvetrain, chain, injectors, diesel clatter)
        const white = this._whiteNoise();
        this.mechHp = 0.78 * (this.mechHp + white - this.prevWhite);
        this.prevWhite = white;
        const mechAudio =
          (mechImpulse * (0.4 + 0.6 * white) * 0.34 + this.mechHp * 0.085 * st.mechanicalNoise * (0.28 + rpmNorm)) *
          (running ? 1 : 0);

        // Turbocharger spool whistle (fundamental + airy hiss)
        let turboAudio = 0;
        if (st.turboWhistle > 0.05 && st.turboSpool > 0.05) {
          const whistleHz = 1950 + st.turboSpool * 5400;
          this.turboPhase = (this.turboPhase + 2 * Math.PI * whistleHz * invSr) % (Math.PI * 2);
          turboAudio =
            (Math.sin(this.turboPhase) * 0.60 + Math.sin(this.turboPhase * 1.98) * 0.14 + white * 0.30) *
            st.turboWhistle *
            Math.pow(st.turboSpool, 1.15) *
            0.19;
        }

        // Supercharger belt-driven whine
        let superAudio = 0;
        if (st.superWhine > 0.05 && running && st.ignitionOn) {
          const scHz = 920 + rpmNorm * 3550;
          this.superPhase = (this.superPhase + 2 * Math.PI * scHz * invSr) % (Math.PI * 2);
          superAudio =
            (Math.sin(this.superPhase) * 0.68 + Math.sin(this.superPhase * 2) * 0.24 + Math.sin(this.superPhase * 3) * 0.08) *
            st.superWhine *
            (0.18 + 0.82 * throttle) *
            rpmNorm *
            0.17;
        }

        // BOV / Compressor Surge Flutter ("Stututu" with subtle pitch decay)
        let bovAudio = 0;
        if (st.bovPulse > 0.02) {
          this.bovLp += 0.24 * (white - this.bovLp);
          const flutterRate = st.compressorFlutter > 0.3 ? 16 + st.bovPulse * 6 : 6.5;
          this.flutterPhase = (this.flutterPhase + 2 * Math.PI * flutterRate * invSr) % (Math.PI * 2);
          const flutter =
            st.compressorFlutter > 0.3
              ? Math.pow(Math.max(0, Math.sin(this.flutterPhase)), 1.6)
              : 0.62 + 0.38 * Math.sin(this.flutterPhase);
          bovAudio = (white - this.bovLp * 0.44) * st.bovPulse * flutter * 0.56;
        }

        // External Wastegate Screamer Pipe
        let screamerAudio = 0;
        if (st.screamerPipe > 0.1 && st.wastegateOpen > 0.05 && firingActive) {
          screamerAudio = (white * 0.62 + drivenPulse * 0.58) * st.screamerPipe * st.wastegateOpen * 0.36;
        }

        // Knock metallic ping
        let knockAudio = 0;
        if (st.knockLevel > 0.15 && firingActive) {
          this.knockPhase = (this.knockPhase + 2 * Math.PI * 6350 * invSr) % (Math.PI * 2);
          knockAudio = Math.sin(this.knockPhase) * st.knockLevel * Math.max(0, white) * 0.26;
        }

        // Straight-cut sequential transmission gear whine
        let gearAudio = 0;
        if (st.gearWhine > 0.03 && st.inGear && st.vehicleSpeedKmh > 6) {
          const speedNorm = Math.min(1.5, st.vehicleSpeedKmh / 220);
          const gearHz = 410 + speedNorm * 1980 + rpmNorm * 360;
          this.gearPhase = (this.gearPhase + 2 * Math.PI * gearHz * invSr) % (Math.PI * 2);
          gearAudio =
            (Math.sin(this.gearPhase) * 0.7 + Math.sin(this.gearPhase * 2.0) * 0.25 + Math.sin(this.gearPhase * 3.0) * 0.05) *
            st.gearWhine *
            Math.min(1, st.vehicleSpeedKmh / 45) *
            (0.35 + 0.65 * throttle) *
            0.14;
        }

        // Exhaust Pops & Bangs / ALS / Launch Control (sharp crack + deep sub-boom)
        let popAudio = 0;
        if (this.popEnvelope > 0.004 || this.popSubEnv > 0.004) {
          this.popLp += 0.18 * (white - this.popLp);
          this.popSubLp += 0.045 * (white - this.popSubLp);
          const crack = Math.tanh(this.popLp * 6.5) * this.popEnvelope;
          const boom = Math.tanh(this.popSubLp * 4.5) * this.popSubEnv * 0.75;
          popAudio = (crack + boom) * (0.45 + 0.62 * openFactor);
          this.popEnvelope *= Math.exp(-this.popDecayRate * invSr);
          this.popSubEnv *= Math.exp(-14 * invSr);
        }

        // Starter motor cranking
        let starterAudio = 0;
        if (st.starterActive && rpm < 520) {
          const starterHz = 305 + rpm * 0.36;
          this.starterPhase = (this.starterPhase + 2 * Math.PI * starterHz * invSr) % (Math.PI * 2);
          const mod = 0.65 + 0.35 * Math.sin((this.crankDeg * cyls * Math.PI) / 180);
          starterAudio =
            (Math.sin(this.starterPhase) * 0.68 + Math.sin(this.starterPhase * 2) * 0.26 + white * 0.08) * 0.25 * mod;
        }

        const rawMix =
          exhaustAudio +
          intakeAudio +
          mechAudio +
          turboAudio +
          superAudio +
          bovAudio +
          screamerAudio +
          knockAudio +
          gearAudio +
          popAudio +
          starterAudio;

        const dcBlocked = rawMix - this.dcPrevX + 0.995 * this.dcPrevY;
        this.dcPrevX = rawMix;
        this.dcPrevY = dcBlocked;

        const outSample = Math.tanh(dcBlocked * gain * 1.38);
        output[i] = outSample;

        this.scopeDecim++;
        if (this.scopeDecim >= 16) {
          this.scopeDecim = 0;
          this.scopeBuffer[this.scopeIdx] = outSample;
          this.scopeIdx = (this.scopeIdx + 1) & 127;
        }
      }

      this.prevRpm = rpm;
    }
  }

  root.EngineAudioDSP = EngineAudioDSP;
})(typeof globalThis !== 'undefined' ? globalThis : self);
