(function (root) {
  'use strict';

  /**
   * Lightweight State-Variable Filter (SVF) with simultaneous LP / BP / HP outputs.
   * Stable under rapid audio-rate frequency modulation (ideal for turbo flutter,
   * spool whistle, BOV sweep, and exhaust pipe formants).
   */
  class SVF {
    constructor(sr) {
      this.sr = sr || 48000;
      this.low = 0;
      this.band = 0;
      this.high = 0;
    }

    process(input, freqHz, q) {
      const clampedFreq = Math.max(40, Math.min(this.sr * 0.42, freqHz));
      const f = Math.min(0.85, 2 * Math.sin((Math.PI * clampedFreq) / this.sr));
      const damp = Math.max(0.06, Math.min(1.6, 1 / Math.max(0.65, q)));
      this.low += f * this.band;
      this.high = input - this.low - damp * this.band;
      this.band += f * this.high;
      return this.band;
    }
  }

  /**
   * Shared procedural cycle-by-cycle engine audio DSP core.
   * Physically modeled:
   * - Cycle-to-cycle per-cylinder combustion dispersion
   * - Asymmetric exhaust blowdown pulses tailored for 4-stroke, 2-stroke, Diesel, and Wankel
   * - 3-path exhaust waveguide + SVF pipe formant body + tailpipe radiation shelf
   * - Realistic discrete Compressor Surge ("STUTUTU") pulse-train with slowing rhythm,
   *   downward resonant SVF chirp per blade-stall burst, and intake cavity thump
   * - Two-stage pressurized Blow-Off Valve ("PSSSHHHT") with sweeping turbine bleed
   * - Noise-excited resonant Turbo Spool Whistle + coast-down whoosh (no raw sine whistle)
   * - Discrete multi-layered overrun pops & bangs / ALS / Launch bangs with sub-thump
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
        dieselPopcornActive: false,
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
        driveMode: false,
        tireSlip: 0,
        driveSurface: 'asphalt',
        redlineRpm: 8000,
        exhaustOpenness: 0.7,
        crackleIntensity: 0.5,
        cylinders: 4,
        cycleDeg: 720,
        firingOffsetsDeg: [0, 540, 180, 360],
        bankIndices: [0, 0, 0, 0],
        bankPhaseOffsetMs: [0, 0],
        isRotary: false,
        rotaryBrap: 0,
        isTwoStroke: false,
        isDiesel: false,
        exhaustResonanceHz: 130,
        bassGain: 0.75,
        rasp: 0.5,
        mechanicalNoise: 0.35,
        turboWhistle: 0.0
      };

      // 3-path exhaust waveguide delay lines (sized dynamically for high sample rates)
      this.pipeLenMax = Math.max(2048, Math.ceil(this.sampleRate / 38));
      this.pipeBuf1 = new Float32Array(this.pipeLenMax);
      this.pipeBuf2 = new Float32Array(this.pipeLenMax);
      this.pipeBuf3 = new Float32Array(this.pipeLenMax);
      this.pipeIdx1 = 0;
      this.pipeIdx2 = 0;
      this.pipeIdx3 = 0;
      this.pipeLp1 = 0;
      this.pipeLp2 = 0;
      this.pipeLp3 = 0;

      // Sample-rate-invariant one-pole filter coefficients (exact at 48 kHz, scaled for 44.1 / 96 / 192 kHz)
      const srRatio = 48000 / this.sampleRate;
      const alphaFromRef = (a48) => 1 - Math.pow(1 - a48, srRatio);
      this.pipeLp1Alpha = alphaFromRef(0.26);
      this.pipeLp2Alpha = alphaFromRef(0.42);
      this.pipeLp3Alpha = alphaFromRef(0.58);
      this.subLpAlpha = alphaFromRef(0.015);
      this.tailShelfAlpha = alphaFromRef(0.22);
      this.popLpAlpha = alphaFromRef(0.18);
      this.popSubLpAlpha = alphaFromRef(0.045);
      this.spoolSmoothAlpha = alphaFromRef(0.0028);
      this.rpmSmoothAlpha = alphaFromRef(0.015);
      this.tireSlipAlpha = alphaFromRef(0.008);
      this.windAlpha = alphaFromRef(0.004);
      this.mechHpCoeff = Math.pow(0.78, srRatio);
      this.dcBlockCoeff = Math.pow(0.995, srRatio);

      // SVF resonators for physically modeled air, turbo, flutter & exhaust formants
      this.turboSvf1 = new SVF(this.sampleRate); // Primary turbine blade-pass whistle
      this.turboSvf2 = new SVF(this.sampleRate); // Secondary intake air whoosh
      this.bovSvfHi = new SVF(this.sampleRate);  // High-pressure valve hiss ("PSSH")
      this.bovSvfBody = new SVF(this.sampleRate);// Pipe air cavity resonance
      this.flutSvf = new SVF(this.sampleRate);   // Swept compressor-surge chirp ("TU")
      this.flutBodySvf = new SVF(this.sampleRate);// Hollow intake duct thump
      this.exhFormant = new SVF(this.sampleRate);// Metallic exhaust pipe bark
      this.intakeFormant = new SVF(this.sampleRate);
      this.tireSvf1 = new SVF(this.sampleRate);
      this.tireSvf2 = new SVF(this.sampleRate);
      this.windSvf = new SVF(this.sampleRate);
      this.tireChatterPhase = 0;
      this.tireSlipSmooth = 0;
      this.windSmooth = 0;
      this.screamerSvf = new SVF(this.sampleRate);
      this.dieselOwlSvf = new SVF(this.sampleRate);// Signature TDI VTG straight-pipe "Eule" owl hoot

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
      this.popLp = 0;
      this.popSubLp = 0;
      this.mechHp = 0;
      this.prevWhite = 0;

      // Phase accumulators
      this.turboPhase = 0;
      this.flutterChirpPhase = 0;
      this.superPhase = 0;
      this.starterPhase = 0;
      this.knockPhase = 0;
      this.gearPhase = 0;
      this.twoStrokeRingPhase = 0;
      this.twoStrokeRingEnv = 0;
      this.rotaryBrapCycle = 0;
      this.rotaryBrapPhase = 0;
      this.rotaryBrapEnv = 0;
      this.rotaryBrapTimer = 0;
      this.dieselOwlPhase = 0;
      this.dieselPopTimer = 0;

      // Discrete Compressor Surge ("STUTUTU") state machine
      this.flutterActive = false;
      this.flutterPulsesLeft = 0;
      this.flutterPulseIndex = 0;
      this.flutterPulseTotal = 5;
      this.flutterSamplePos = 0;
      this.flutterPulseLen = 2800;
      this.flutterStrength = 0;
      this.bovJetEnv = 0;
      this.bovJetPeakFreq = 4200;
      this.lastBovInput = 0;
      this.bovCooldown = 0;
      this.turboCoastEnv = 0;
      this.prevSpool = 0;
      this.smoothedSpool = 0;
      this.spoolDropRate = 0;
      this.smoothedRpm = 0;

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

      // Oscilloscope ring buffer + reusable chronologically ordered view
      this.scopeBuffer = new Float32Array(128);
      this.scopeOrdered = new Float32Array(128);
      this.scopeIdx = 0;
      this.scopeDecim = 0;
    }

    copyScopeOrdered(target) {
      const dst = target || this.scopeOrdered;
      const src = this.scopeBuffer;
      const len = src.length;
      const idx = this.scopeIdx & (len - 1);
      let w = 0;
      for (let i = idx; i < len; i++) {
        dst[w++] = src[i];
      }
      for (let i = 0; i < idx; i++) {
        dst[w++] = src[i];
      }
      return dst;
    }

    getOrderedScope() {
      return this.copyScopeOrdered(this.scopeOrdered);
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

    _triggerTurboRelease(strength, isFlutter) {
      const sr = this.sampleRate;
      // Truly boost-proportional: 0.08 = subtle whisper, 1.0 = violent high-boost blast
      const amt = Math.max(0.06, Math.min(1.35, strength));
      if (isFlutter) {
        this.flutterActive = true;
        this.flutterPulseTotal = amt > 0.72 ? 7 : amt > 0.45 ? 6 : amt > 0.25 ? 4 : 3;
        this.flutterPulsesLeft = this.flutterPulseTotal;
        this.flutterPulseIndex = 0;
        this.flutterSamplePos = 0;
        this.flutterPulseLen = Math.round(sr * (0.042 + (1 - Math.min(1, amt)) * 0.018));
        const flutterScale = Math.min(1.0, Math.max(0.55, this.state.compressorFlutter || 0));
        this.flutterStrength = Math.pow(amt, 0.92) * 1.28 * flutterScale;
        this.flutterChirpPhase = 0;
        this.bovJetEnv = Math.min(0.42, amt * 0.30);
        this.bovJetPeakFreq = 2600 + amt * 2400;
      } else {
        // Pure clean Blow-Off Valve hiss scaled strictly by boost pressure
        this.bovJetEnv = Math.min(1.5, Math.max(this.bovJetEnv, Math.pow(amt, 0.95) * 1.45));
        this.bovJetPeakFreq = 2400 + amt * 3800;
        this.flutterActive = false;
      }
      this.turboCoastEnv = Math.min(1.0, amt * 0.92);
      this.bovCooldown = Math.round(sr * 0.11);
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

      const isOverrun = running && st.ignitionOn && throttle < 0.08 && rpm > Math.max(1600, st.redlineRpm * 0.28);

      // Detect rising edge of BOV/flutter release from physics (even gentle low-boost releases!)
      if (this.bovCooldown > 0) this.bovCooldown = Math.max(0, this.bovCooldown - n);
      const bovIn = st.bovPulse || 0;
      if (bovIn > 0.04 && bovIn > this.lastBovInput + 0.03 && this.bovCooldown <= 0) {
        // Flutter ONLY for BOV-Delete (1.0), External Screamer (0.35), Dual WG (0.45)
        const isFlutter = (st.compressorFlutter || 0) >= 0.30;
        this._triggerTurboRelease(bovIn, isFlutter);
      }
      this.lastBovInput = bovIn;

      // Detect rapid turbo deceleration for realistic turbine coast-down hiss (dt & frame-rate invariant)
      const currSpool = st.turboSpool || 0;
      const dtSimBlock = Math.max(1e-5, n * invSr * ts);
      const instSpoolRate = (currSpool - this.prevSpool) / dtSimBlock;
      const spoolRateAlpha = 1 - Math.exp(-dtSimBlock / 0.035);
      this.spoolDropRate += spoolRateAlpha * (instSpoolRate - this.spoolDropRate);
      if (this.spoolDropRate < -2.5 && this.prevSpool > 0.25) {
        this.turboCoastEnv = Math.min(1.0, Math.max(this.turboCoastEnv, this.prevSpool * 0.72));
      }
      this.prevSpool = currSpool;

      // Exhaust low-pass cutoff
      const exhCutoffHz =
        (600 + openFactor * 3700 + throttle * 1750 * openFactor + rpmNorm * 2200 * openFactor) *
        (0.28 + 0.72 * ts);
      const lpAlpha = Math.min(0.95, (2 * Math.PI * exhCutoffHz) / (2 * Math.PI * exhCutoffHz + sr));

      // 3-path waveguide delay lengths tuned to engine resonance
      const resHz = Math.max(52, Math.min(340, st.exhaustResonanceHz));
      const delaySamples1 = Math.max(24, Math.min(this.pipeLenMax - 2, Math.round(sr / (resHz * 1.48))));
      const delaySamples2 = Math.max(24, Math.min(this.pipeLenMax - 2, Math.round(sr / (resHz * 2.31))));
      const delaySamples3 = Math.max(16, Math.min(this.pipeLenMax - 2, Math.round(sr / (resHz * 3.85))));
      const feedback1 = Math.min(0.72, 0.36 + st.bassGain * 0.25);
      const feedback2 = Math.min(0.68, 0.26 + st.rasp * 0.27);
      const feedback3 = Math.min(0.55, 0.16 + openFactor * 0.22 + st.rasp * 0.12);

      // Discrete backfire / ALS / Launch pop trigger (suppressed on Diesel to avoid gasoline backfire boom)
      if (!st.isDiesel && st.backfirePulse > 0.18 && st.backfirePulse > this.lastPopTrigger + 0.06) {
        this.popEnvelope = Math.min(1.55, this.popEnvelope + st.backfirePulse * (0.95 + Math.abs(this._whiteNoise()) * 0.45));
        this.popSubEnv = Math.min(1.35, this.popSubEnv + st.backfirePulse * 0.9);
        this.popDecayRate = 18 + Math.abs(this._whiteNoise()) * 28;
      }
      this.lastPopTrigger = st.backfirePulse;

      // Subtle random overrun burble crackles (gasoline / rotary / 2-stroke only; block-size & SR invariant)
      const crackleAmt = st.isDiesel ? 0 : Math.max(0, Math.min(1.5, st.crackleIntensity || 0));
      if (isOverrun && crackleAmt > 0.2 && this.popCrackleTimer <= 0) {
        const pRef = Math.min(0.95, crackleAmt * 0.095 * (0.4 + openFactor * 0.7));
        const pBlock = 1 - Math.pow(1 - pRef, (n / 128) * (48000 / sr));
        if (Math.abs(this._whiteNoise()) < pBlock) {
          const strength = 0.28 + Math.abs(this._whiteNoise()) * 0.55 * crackleAmt;
          this.popEnvelope = Math.min(1.1, this.popEnvelope + strength);
          this.popSubEnv = Math.min(0.8, this.popSubEnv + strength * 0.65);
          this.popDecayRate = 32 + Math.abs(this._whiteNoise()) * 36;
          this.popCrackleTimer = Math.round(sr * (0.045 + Math.abs(this._whiteNoise()) * 0.14));
        }
      }
      if (this.popCrackleTimer > 0) this.popCrackleTimer = Math.max(0, this.popCrackleTimer - n);

      const dispScale = Math.max(0.02, 0.14 - rpmNorm * 0.09);

      for (let i = 0; i < n; i++) {
        this.crankDeg = (this.crankDeg + degPerSample) % cycleDeg;
        const white = this._whiteNoise();
        const pink = this._pinkNoise();

        // Smooth turbo spool & RPM for glitch-free filter sweeps and Bank 1 phase delay
        this.smoothedSpool += this.spoolSmoothAlpha * (currSpool - this.smoothedSpool);
        this.smoothedRpm += this.rpmSmoothAlpha * (rpm - this.smoothedRpm);

        let exhaustPulseSum = 0;
        let mechImpulse = 0;
        let subPulse = 0;

        // Real physical low-frequency Bridgeport BRAP-BRAP-BRAP rhythm (~2.8 Hz @ 500 RPM -> ~5.5 Hz @ 1400 RPM)
        let brapWaveGate = 1.0;
        if (st.isRotary && st.rotaryBrap > 0.12 && running && firingActive && rpm < 3800) {
          const brapHz = Math.max(2.4, Math.min(8.5, 1.8 + (rpm / 420)));
          this.rotaryBrapPhase = (this.rotaryBrapPhase + brapHz * invSr) % 1.0;
          const brapFade = Math.max(0, Math.min(1, 1 - (rpm - 1350) / 2450)) * (1 - Math.min(0.88, throttle * 1.15));
          const brapAmt = st.rotaryBrap * brapFade;
          if (brapAmt > 0.05) {
            // Sharp punchy hit during first ~34% of each cycle, deep lean-out lull for the rest!
            const p = this.rotaryBrapPhase;
            const pulseShape = p < 0.34 ? 1.0 + 0.85 * Math.sin((p / 0.34) * Math.PI) : 0.12;
            brapWaveGate = 1.0 + brapAmt * (pulseShape - 1.0);
          }
        }

        if (running) {
          for (let c = 0; c < cyls; c++) {
            const bank = banks[c] || 0;
            const delayDeg = ((bankDelayMs[bank] || 0) * 0.001) * (this.smoothedRpm / 60) * 360;
            const rawBasePhase = this.crankDeg - (offsets[c] || 0) - delayDeg;
            const basePhase = ((rawBasePhase % cycleDeg) + cycleDeg) % cycleDeg;

            // Detect only genuine forward cycle wraps (prevents RPM/delayDeg jitter clicks)
            if (this.cylPrevPhase[c] - basePhase > cycleDeg * 0.5) {
              this.cylJitterAmp[c] = 1.0 + white * dispScale * (st.isDiesel ? 1.2 : 1.0);
              this.cylJitterPhase[c] = pink * (st.isTwoStroke ? 3.5 : 6.0) * (1.0 - Math.min(0.7, rpmNorm));
              if (c === 0) {
                this.rotaryBrapCycle = (this.rotaryBrapCycle + 1) % 3;
              }
            }
            this.cylPrevPhase[c] = basePhase;

            const rawPhase = basePhase + this.cylJitterPhase[c];
            const phase = ((rawPhase % cycleDeg) + cycleDeg) % cycleDeg;
            const cAmp = this.cylJitterAmp[c];

            if (firingActive) {
              const rotaryGate = st.isRotary ? brapWaveGate : 1.0;

              const pulseWidth = st.isRotary ? 62 : st.isTwoStroke ? 58 : st.isDiesel ? 96 : 112;
              if (phase < pulseWidth) {
                const u = phase / pulseWidth;
                const rise = Math.min(1, u * (st.isTwoStroke ? 30.0 : st.isRotary ? 34.0 : 24.0));
                const decay = Math.exp(-u * (4.0 - st.rasp * 1.15 - throttle * 0.45));
                const env = rise * decay * cAmp * rotaryGate;

                let wave;
                if (st.isRotary) {
                  wave =
                    Math.sin(u * Math.PI * 1.95) * 0.96 +
                    Math.sin(u * Math.PI * 4.1) * (0.76 + st.rasp * 0.35 + st.rotaryBrap * 0.28) +
                    Math.sin(u * Math.PI * 8.2) * (0.42 + st.rasp * 0.32) -
                    0.26 * (u > 0.52 ? 1 : 0);
                } else if (st.isTwoStroke) {
                  wave =
                    Math.sin(u * Math.PI * 2.2) * 0.85 +
                    Math.sin(u * Math.PI * 5.0) * (0.62 + st.rasp * 0.3) +
                    Math.sin(u * Math.PI * 9.5) * 0.34;
                  if (u < 0.08) this.twoStrokeRingEnv = Math.min(1.2, this.twoStrokeRingEnv + 0.08 * cAmp);
                } else if (st.isDiesel) {
                  // Deep, punchy TDI / Turbo-Diesel straight-pipe roar with heavy chesty fundamental
                  const dieselBark = 0.35 + throttle * 0.72;
                  wave =
                    Math.sin(u * Math.PI * 1.6) * 1.18 +
                    Math.sin(u * Math.PI * 3.1) * (0.58 + st.rasp * 0.35) * dieselBark +
                    Math.sin(u * Math.PI * 6.0) * (0.28 * openFactor) * dieselBark;
                } else {
                  const bark = 0.25 + throttle * 0.65;
                  wave =
                    Math.sin(u * Math.PI * 1.75) * 0.98 +
                    Math.sin(u * Math.PI * 3.55) * (0.48 + st.rasp * 0.38 + st.itbRasp * 0.28) * bark +
                    Math.sin(u * Math.PI * 7.1) * (0.24 * openFactor + st.rasp * 0.26) * bark +
                    Math.sin(u * Math.PI * 11.4) * (0.12 * openFactor * throttle * (0.4 + st.rasp));
                }

                subPulse += Math.exp(-u * 6.5) * Math.sin(u * Math.PI * 1.15) * cAmp * load * (st.isDiesel ? 1.35 : 1.0);
                exhaustPulseSum += env * wave * load;
              }

              if (!st.isRotary && !st.isTwoStroke && phase >= 160 && phase < 250) {
                const v = (phase - 160) / 90;
                exhaustPulseSum -= Math.sin(v * Math.PI) * Math.cos(v * Math.PI * 1.5) * 0.21 * load * cAmp;
              }

              // Mechanical valvetrain / Realistic Diesel PD idle clatter (prominent at idle, smooths out under revs!)
              if (phase < 18) {
                const m = 1 - phase / 18;
                const dieselClatterFade = st.isDiesel ? Math.max(0.28, 1.15 - rpmNorm * 0.78) : 1.0;
                const mainKnock = m * m * st.mechanicalNoise * (st.isDiesel ? 2.15 * dieselClatterFade : 0.85);
                const pilotKnock = st.isDiesel && phase > 5 && phase < 12 ? 0.82 * st.mechanicalNoise * dieselClatterFade : 0;
                mechImpulse += (mainKnock + pilotKnock) * cAmp;
              }
            } else {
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

        // Two-stroke expansion chamber ring
        let twoStrokeRing = 0;
        if (st.isTwoStroke && this.twoStrokeRingEnv > 0.005) {
          const ringHz = 360 + resHz * 1.35 + rpmNorm * 420;
          this.twoStrokeRingPhase = (this.twoStrokeRingPhase + 2 * Math.PI * ringHz * invSr) % (Math.PI * 2);
          twoStrokeRing = Math.sin(this.twoStrokeRingPhase) * this.twoStrokeRingEnv * 0.24 * openFactor;
          this.twoStrokeRingEnv *= Math.exp(-42 * invSr);
        }

        // 3-path exhaust waveguide resonator + SVF metallic bark formant
        const rIdx1 = (this.pipeIdx1 - delaySamples1 + this.pipeLenMax) % this.pipeLenMax;
        const rIdx2 = (this.pipeIdx2 - delaySamples2 + this.pipeLenMax) % this.pipeLenMax;
        const rIdx3 = (this.pipeIdx3 - delaySamples3 + this.pipeLenMax) % this.pipeLenMax;
        const tap1 = this.pipeBuf1[rIdx1];
        const tap2 = this.pipeBuf2[rIdx2];
        const tap3 = this.pipeBuf3[rIdx3];

        this.pipeLp1 += this.pipeLp1Alpha * (tap1 - this.pipeLp1);
        this.pipeLp2 += this.pipeLp2Alpha * (tap2 - this.pipeLp2);
        this.pipeLp3 += this.pipeLp3Alpha * (tap3 - this.pipeLp3);

        const drive = 1.65 + openFactor * 1.35 + throttle * 0.75;
        const drivenPulse = Math.tanh(exhaustPulseSum * drive + 0.12 * exhaustPulseSum * exhaustPulseSum * (openFactor - 0.1));

        this.pipeBuf1[this.pipeIdx1] = Math.max(-2.5, Math.min(2.5, drivenPulse + this.pipeLp1 * feedback1));
        this.pipeBuf2[this.pipeIdx2] = Math.max(-2.5, Math.min(2.5, drivenPulse * 0.72 + this.pipeLp2 * feedback2));
        this.pipeBuf3[this.pipeIdx3] = Math.max(-2.5, Math.min(2.5, drivenPulse * 0.52 + this.pipeLp3 * feedback3));
        this.pipeIdx1 = (this.pipeIdx1 + 1) % this.pipeLenMax;
        this.pipeIdx2 = (this.pipeIdx2 + 1) % this.pipeLenMax;
        this.pipeIdx3 = (this.pipeIdx3 + 1) % this.pipeLenMax;

        this.subLp += this.subLpAlpha * (subPulse - this.subLp);

        const formantHz = resHz * (1.85 + rpmNorm * 1.15);
        const exhaustBark = this.exhFormant.process(drivenPulse, formantHz, 2.2 + st.rasp * 2.5);

        const resonatorMix =
          drivenPulse * 0.62 +
          exhaustBark * (0.28 + 0.28 * st.rasp) * openFactor +
          this.pipeLp1 * (0.58 * st.bassGain) +
          this.pipeLp2 * (0.40 + 0.24 * st.rasp) +
          this.pipeLp3 * (0.18 + 0.20 * openFactor) +
          this.subLp * (0.44 * st.bassGain) +
          twoStrokeRing;

        this.lpExh1 += lpAlpha * (resonatorMix - this.lpExh1);
        this.lpExh2 += lpAlpha * (this.lpExh1 - this.lpExh2);
        const tailDiff = this.lpExh2 - this.tailPrev;
        this.tailPrev = this.lpExh2;
        this.tailShelf += this.tailShelfAlpha * (tailDiff - this.tailShelf);
        const exhaustAudio = (this.lpExh2 + this.tailShelf * (0.45 + openFactor * 0.95)) * (0.92 + openFactor * 0.48);

        // Resonant Intake / ITB induction roar
        const intakeCenterHz = 360 + rpmNorm * 1150 + throttle * 450;
        const intakeBand = this.intakeFormant.process(pink * (1 + drivenPulse * 0.35), intakeCenterHz, 1.8 + st.itbRasp * 2.6);
        const intakeLevel =
          running && st.ignitionOn
            ? (0.07 + throttle * (0.58 + st.itbRasp * 0.3) * st.intakeGain) * (0.35 + 0.85 * rpmNorm)
            : 0;
        const intakeAudio = intakeBand * intakeLevel;

        // Mechanical noise
        this.mechHp = this.mechHpCoeff * (this.mechHp + white - this.prevWhite);
        this.prevWhite = white;
        const mechAudio =
          (mechImpulse * (0.4 + 0.6 * white) * 0.34 + this.mechHp * 0.085 * st.mechanicalNoise * (0.28 + rpmNorm)) *
          (running ? 1 : 0);

        // ===== REALISTIC NOISE-EXCITED TURBO SPOOL WHISTLE =====
        let turboAudio = 0;
        const activeSpool = Math.max(this.smoothedSpool, this.turboCoastEnv * 0.65);
        if (st.turboWhistle > 0.04 && activeSpool > 0.03) {
          // Subtle aerodynamic frequency wobble so it feels like real spinning air, not a sine wave
          const whistleHz = 1650 + activeSpool * 4400 + pink * 45;
          const whooshHz = 620 + activeSpool * 1850;
          const bladeWhistle = this.turboSvf1.process(white * 0.85 + pink * 0.35, whistleHz, 9.5 + activeSpool * 7.5);
          const airWhoosh = this.turboSvf2.process(pink, whooshHz, 1.6);
          // Very faint turbine shaft harmonic underneath
          this.turboPhase = (this.turboPhase + 2 * Math.PI * whistleHz * invSr) % (Math.PI * 2);
          const shaftTint = Math.sin(this.turboPhase) * 0.14;
          const spoolEnv = Math.pow(activeSpool, 1.25) * (0.45 + 0.55 * Math.max(throttle, this.turboCoastEnv));
          turboAudio =
            (bladeWhistle * 0.88 + airWhoosh * 0.42 + shaftTint) *
            st.turboWhistle *
            spoolEnv *
            0.52;
        }
        if (this.turboCoastEnv > 0.002) {
          this.turboCoastEnv *= Math.exp(-3.4 * invSr);
        }

        // ===== SIGNATURE "TDI EULE" (Loud VNT/VTG Owl Hoot Whistle on Straight-Pipe Diesels) =====
        if (st.isDiesel && st.turboWhistle > 0.28 && activeSpool > 0.04 && openFactor > 0.48) {
          const owlHz = 310 + activeSpool * 440;
          this.dieselOwlPhase = (this.dieselOwlPhase + 2 * Math.PI * owlHz * invSr) % (Math.PI * 2);
          const owlNoise = this.dieselOwlSvf.process(pink * 0.95 + white * 0.28, owlHz, 15.0);
          const owlTone = Math.sin(this.dieselOwlPhase) * 0.62 + Math.sin(this.dieselOwlPhase * 2.0) * 0.14;
          // Loudest on throttle lift / coast-down through an open exhaust ("huuuuu-WOOOOO-oooo")
          const owlLiftBoost = 0.48 + this.turboCoastEnv * 1.75 + (1 - throttle) * 0.65;
          const owlLevel = st.turboWhistle * Math.min(1, activeSpool * 1.55) * Math.max(0.2, openFactor - 0.30) * owlLiftBoost * 1.45;
          turboAudio += Math.tanh((owlNoise * 1.25 + owlTone) * owlLevel) * 0.95;
        }

        // True dry rhythmic TDI Hardcut "Popcorn" Limiter (tight staccato ~13-15 Hz, no gasoline flame boom!)
        if (st.isDiesel && st.dieselPopcornActive && running && st.ignitionOn) {
          this.dieselPopTimer--;
          if (this.dieselPopTimer <= 0) {
            this.popEnvelope = 0.92;
            this.popSubEnv = 1.18;
            this.popDecayRate = 78;
            this.dieselPopTimer = Math.round(sr * (0.068 + Math.abs(white) * 0.012));
          }
        }

        // ===== REALISTIC TWO-STAGE BLOW-OFF VALVE ("PSSSHHHT") =====
        let bovAudio = 0;
        if (this.bovJetEnv > 0.004) {
          const jetFreq = 1200 + this.bovJetEnv * (this.bovJetPeakFreq - 1200);
          const jetHiss = this.bovSvfHi.process(white, jetFreq, 1.45);
          const jetBody = this.bovSvfBody.process(pink, 620 + this.bovJetEnv * 980, 2.8);
          bovAudio += (jetHiss * 0.92 + jetBody * 0.45) * this.bovJetEnv * 0.95;
          this.bovJetEnv *= Math.exp(-5.2 * invSr);
        }

        // ===== AGGRESSIVE, AUTHENTIC JDM COMPRESSOR SURGE ("STU-TU-TU-TU-tu-tu") =====
        if (this.flutterActive) {
          if (this.flutterSamplePos >= 0) {
            const u = this.flutterSamplePos / this.flutterPulseLen;
            if (u >= 1.0) {
              this.flutterPulseIndex++;
              this.flutterPulsesLeft--;
              this.flutterSamplePos = 0;
              // Slows down naturally as boost pressure bleeds off between blades
              this.flutterPulseLen = Math.round(sr * (0.046 + this.flutterPulseIndex * 0.013));
              if (this.flutterPulsesLeft <= 0) {
                this.flutterActive = false;
              }
            } else {
              // Crisp silence gap in last 22% of each slot for unmistakable "TU - TU - TU" chop!
              const gate = u < 0.78 ? 1.0 : Math.max(0, 1 - (u - 0.78) / 0.14);
              const uActive = Math.min(1, u / 0.78);
              const trainAmp = Math.pow(0.79, this.flutterPulseIndex) * this.flutterStrength;
              // Ultra-sharp ~3ms blade-stall attack + punchy drop
              const attack = Math.min(1, uActive * 20.0);
              const env = attack * Math.pow(1 - uActive, 1.55) * gate * trainAmp;

              // Downward resonant chirp per burst AND descending starting pitch across the train
              const baseStartHz = 2750 - this.flutterPulseIndex * 235 + this.flutterStrength * 480;
              const sweepHz = Math.max(580, baseStartHz * Math.pow(0.32, uActive));
              const bodyHz = Math.max(260, (820 - this.flutterPulseIndex * 65) * Math.pow(0.52, uActive));

              // Singing metallic turbine chirp harmonic locked to sweep frequency
              this.flutterChirpPhase = (this.flutterChirpPhase + 2 * Math.PI * sweepHz * invSr) % (Math.PI * 2);
              const chirpTone = (Math.sin(this.flutterChirpPhase) * 0.65 + Math.sin(this.flutterChirpPhase * 2.0) * 0.22);

              // High-Q noise-excited blade-stall whistle + chest-punch intake cavity thump
              const chopExcite = white * 0.85 + pink * 0.62;
              const bladeChirp = this.flutSvf.process(chopExcite, sweepHz, 11.5);
              const ductThump = this.flutBodySvf.process(pink, bodyHz, 4.2);

              // Aggressive punchy mix that dominates the moment you lift off the throttle!
              const aggressiveFlutter = Math.tanh(bladeChirp * 3.1 + ductThump * 2.3 + chirpTone * 0.85);
              bovAudio += aggressiveFlutter * env * 1.85;
            }
          }
          this.flutterSamplePos++;
        }

        // Supercharger belt-driven whine
        let superAudio = 0;
        if (st.superWhine > 0.05 && running && st.ignitionOn) {
          const scHz = 920 + rpmNorm * 3550;
          this.superPhase = (this.superPhase + 2 * Math.PI * scHz * invSr) % (Math.PI * 2);
          superAudio =
            Math.tanh(
              (Math.sin(this.superPhase) * 0.68 +
                Math.sin(this.superPhase * 2) * 0.24 +
                Math.sin(this.superPhase * 3) * 0.08) *
                1.35
            ) *
            st.superWhine *
            (0.18 + 0.82 * throttle) *
            rpmNorm *
            0.16;
        }

        // External Wastegate Screamer Pipe
        let screamerAudio = 0;
        if (st.screamerPipe > 0.1 && st.wastegateOpen > 0.05 && firingActive) {
          const rawScream = white * 0.72 + drivenPulse * 0.62;
          const filteredScream = this.screamerSvf.process(rawScream, 1350 + rpmNorm * 1450, 2.0);
          screamerAudio = (filteredScream * 0.8 + rawScream * 0.35) * st.screamerPipe * st.wastegateOpen * 0.44;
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

        // Exhaust Pops & Bangs / ALS / Launch Control
        let popAudio = 0;
        if (this.popEnvelope > 0.004 || this.popSubEnv > 0.004) {
          this.popLp += this.popLpAlpha * (white - this.popLp);
          this.popSubLp += this.popSubLpAlpha * (white - this.popSubLp);
          const crack = Math.tanh(this.popLp * 6.5) * this.popEnvelope;
          const boom = Math.tanh(this.popSubLp * 4.5) * this.popSubEnv * 0.75;
          popAudio = (crack + boom) * (0.45 + 0.62 * openFactor);
          this.popEnvelope *= Math.exp(-this.popDecayRate * invSr);
          this.popSubEnv *= Math.exp(-14 * invSr);
        }

        // Starter motor cranking
        let starterAudio = 0;
        const starterMaxRpm = Math.max(520, (st.idleRpm || 800) * 0.85);
        if (st.starterActive && rpm < starterMaxRpm) {
          const starterHz = 305 + rpm * 0.36;
          this.starterPhase = (this.starterPhase + 2 * Math.PI * starterHz * invSr) % (Math.PI * 2);
          const mod = 0.65 + 0.35 * Math.sin((this.crankDeg * cyls * Math.PI) / 180);
          starterAudio =
            (Math.sin(this.starterPhase) * 0.68 + Math.sin(this.starterPhase * 2) * 0.26 + white * 0.08) * 0.25 * mod;
        }

        // Drive3D tire squeal / gravel scrub & wind rush
        let tireAudio = 0;
        let windAudio = 0;
        const targetSlip = st.driveMode ? Math.max(0, Math.min(1, st.tireSlip || 0)) : 0;
        this.tireSlipSmooth += this.tireSlipAlpha * (targetSlip - this.tireSlipSmooth);
        const speedKmh = st.vehicleSpeedKmh || 0;
        const targetWind = st.driveMode && speedKmh > 22
          ? Math.pow(Math.min(1.3, (speedKmh - 22) / 240), 1.65) * 0.14
          : 0;
        this.windSmooth += this.windAlpha * (targetWind - this.windSmooth);

        if (this.tireSlipSmooth > 0.04) {
          if (st.driveSurface === 'grass') {
            const gravel = this.tireSvf1.process(white, 260 + this.tireSlipSmooth * 180, 1.8);
            tireAudio = gravel * this.tireSlipSmooth * 0.18;
          } else {
            this.tireChatterPhase = (this.tireChatterPhase + 2 * Math.PI * 26 * invSr) % (Math.PI * 2);
            const chatter = 0.78 + 0.22 * Math.sin(this.tireChatterPhase);
            const s1 = this.tireSvf1.process(white, 780 + this.tireSlipSmooth * 280, 7.5);
            const s2 = this.tireSvf2.process(white, 1560 + this.tireSlipSmooth * 380, 6.0);
            tireAudio = (s1 * 0.65 + s2 * 0.45) * chatter * this.tireSlipSmooth * 0.22;
          }
        }
        if (this.windSmooth > 0.002) {
          const speedNorm = Math.min(1.3, speedKmh / 240);
          const windBand = this.windSvf.process(white, 220 + speedNorm * 680, 0.75);
          windAudio = windBand * this.windSmooth;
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
          starterAudio +
          tireAudio +
          windAudio;

        const dcBlocked = rawMix - this.dcPrevX + this.dcBlockCoeff * this.dcPrevY;
        this.dcPrevX = rawMix;
        this.dcPrevY = dcBlocked;

        const outSample = Math.tanh(dcBlocked * gain * 0.71);
        output[i] = outSample;

        this.scopeDecim++;
        if (this.scopeDecim >= 16) {
          this.scopeDecim = 0;
          this.scopeBuffer[this.scopeIdx] = outSample;
          this.scopeIdx = (this.scopeIdx + 1) & 127;
        }
      }
    }
  }

  root.EngineAudioDSP = EngineAudioDSP;
})(typeof globalThis !== 'undefined' ? globalThis : self);
