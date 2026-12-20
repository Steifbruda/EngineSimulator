(function (root) {
  'use strict';

  /**
   * Shared procedural cycle-by-cycle engine audio DSP core.
   * Supports exhaust waveguide resonance, ITB induction, turbo whistle,
   * supercharger whine, compressor flutter, screamer pipe, knock ping, and ALS/launch pops.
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

      this.pipeLenMax = 2048;
      this.pipeBuf1 = new Float32Array(this.pipeLenMax);
      this.pipeBuf2 = new Float32Array(this.pipeLenMax);
      this.pipeIdx1 = 0;
      this.pipeIdx2 = 0;
      this.pipeLp1 = 0;
      this.pipeLp2 = 0;

      this.dcPrevX = 0;
      this.dcPrevY = 0;
      this.lpExh1 = 0;
      this.lpExh2 = 0;
      this.intakeLp = 0;
      this.intakeHp = 0;
      this.bovLp = 0;
      this.popLp = 0;
      this.mechHp = 0;
      this.prevWhite = 0;
      this.turboPhase = 0;
      this.superPhase = 0;
      this.starterPhase = 0;
      this.knockPhase = 0;
      this.flutterPhase = 0;
      this.gearPhase = 0;

      this.rng = 1234567;
      this.pinkB0 = 0;
      this.pinkB1 = 0;
      this.pinkB2 = 0;
      this.popEnvelope = 0;
      this.lastPopTrigger = 0;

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
      const cyls = st.cylinders || 4;
      const offsets = st.firingOffsetsDeg;
      const banks = st.bankIndices;
      const bankDelayMs = st.bankPhaseOffsetMs;

      const running = rpm > 45;
      const firingActive = st.ignitionOn && !st.limiterCut && rpm > 140;
      const load = 0.45 + Math.min(1.0, st.throttle) * 0.85;
      const rpmNorm = Math.min(1.25, rpm / Math.max(1000, st.redlineRpm));

      const openFactor = Math.max(0.12, Math.min(1.0, st.exhaustOpenness));
      const exhCutoffHz = (700 + openFactor * 3800 + rpmNorm * 1800 * openFactor) * (0.28 + 0.72 * ts);
      const lpAlpha = Math.min(0.95, (2 * Math.PI * exhCutoffHz) / (2 * Math.PI * exhCutoffHz + sr));

      const resHz = Math.max(55, Math.min(320, st.exhaustResonanceHz));
      const delaySamples1 = Math.max(24, Math.min(this.pipeLenMax - 2, Math.round(sr / (resHz * 1.5))));
      const delaySamples2 = Math.max(24, Math.min(this.pipeLenMax - 2, Math.round(sr / (resHz * 2.27))));
      const feedback1 = 0.38 + st.bassGain * 0.22;
      const feedback2 = 0.30 + st.rasp * 0.24;

      if (st.backfirePulse > 0.22 && st.backfirePulse > this.lastPopTrigger + 0.08) {
        this.popEnvelope = Math.min(1.4, this.popEnvelope + st.backfirePulse * 1.05);
      }
      this.lastPopTrigger = st.backfirePulse;

      for (let i = 0; i < n; i++) {
        this.crankDeg = (this.crankDeg + degPerSample) % cycleDeg;

        let exhaustPulseSum = 0;
        let mechImpulse = 0;

        if (running) {
          for (let c = 0; c < cyls; c++) {
            const bank = banks[c] || 0;
            const delayDeg = ((bankDelayMs[bank] || 0) * 0.001) * (rpm / 60) * 360;
            const phase = (this.crankDeg - offsets[c] - delayDeg + cycleDeg * 2) % cycleDeg;

            if (firingActive) {
              const pulseWidth = st.isRotary ? 68 : st.isTwoStroke ? 64 : 108;
              if (phase < pulseWidth) {
                const u = phase / pulseWidth;
                const snap = Math.min(1, u * (st.isTwoStroke ? 26.0 : 22.0));
                const env = snap * Math.exp(-u * (4.2 - st.rasp * 1.2));
                const wave =
                  Math.sin(u * Math.PI * 1.85) * 0.95 +
                  Math.sin(u * Math.PI * 3.7) * (0.55 + st.rasp * 0.35 + st.itbRasp * 0.25) +
                  Math.sin(u * Math.PI * 7.2) * (0.28 * openFactor + st.rasp * 0.22);
                exhaustPulseSum += env * wave * load;
              }

              if (!st.isRotary && !st.isTwoStroke && phase >= 165 && phase < 245) {
                const v = (phase - 165) / 80;
                exhaustPulseSum += Math.sin(v * Math.PI * 2) * 0.18 * load;
              }

              if (phase < 14) {
                const m = 1 - phase / 14;
                mechImpulse += m * m * st.mechanicalNoise * (st.isDiesel ? 2.2 : 0.85);
              }
            } else {
              const compPhase = st.isRotary || st.isTwoStroke ? (phase + 45) % 360 : (phase + 120) % 720;
              if (compPhase < 85) {
                const u = compPhase / 85;
                exhaustPulseSum += Math.sin(u * Math.PI * 2) * 0.42 * (st.starterActive ? 1.45 : 0.85);
              }
            }
          }

          exhaustPulseSum /= Math.sqrt(Math.max(1, cyls * 0.55));
        }

        const rIdx1 = (this.pipeIdx1 - delaySamples1 + this.pipeLenMax) % this.pipeLenMax;
        const rIdx2 = (this.pipeIdx2 - delaySamples2 + this.pipeLenMax) % this.pipeLenMax;
        const tap1 = this.pipeBuf1[rIdx1];
        const tap2 = this.pipeBuf2[rIdx2];

        this.pipeLp1 += 0.28 * (tap1 - this.pipeLp1);
        this.pipeLp2 += 0.44 * (tap2 - this.pipeLp2);

        const drivenPulse = Math.tanh(exhaustPulseSum * (1.8 + openFactor * 1.4));
        const pipeIn1 = drivenPulse + this.pipeLp1 * feedback1;
        const pipeIn2 = drivenPulse * 0.7 + this.pipeLp2 * feedback2;

        this.pipeBuf1[this.pipeIdx1] = Math.max(-2.5, Math.min(2.5, pipeIn1));
        this.pipeBuf2[this.pipeIdx2] = Math.max(-2.5, Math.min(2.5, pipeIn2));
        this.pipeIdx1 = (this.pipeIdx1 + 1) % this.pipeLenMax;
        this.pipeIdx2 = (this.pipeIdx2 + 1) % this.pipeLenMax;

        const resonatorMix =
          drivenPulse * 0.75 +
          this.pipeLp1 * (0.55 * st.bassGain) +
          this.pipeLp2 * (0.45 + 0.25 * st.rasp);

        this.lpExh1 += lpAlpha * (resonatorMix - this.lpExh1);
        this.lpExh2 += lpAlpha * (this.lpExh1 - this.lpExh2);
        const exhaustAudio = this.lpExh2 * (0.95 + openFactor * 0.45);

        // Intake induction roar (enhanced by Open Cone / ITB)
        const pink = this._pinkNoise();
        const intakeAlpha = 0.09 + rpmNorm * 0.18;
        this.intakeLp += intakeAlpha * (pink - this.intakeLp);
        this.intakeHp += 0.02 * (this.intakeLp - this.intakeHp);
        const intakeBand = this.intakeLp - this.intakeHp;
        const intakeLevel = running && st.ignitionOn ? (0.08 + st.throttle * 0.55 * st.intakeGain) * (0.35 + 0.75 * rpmNorm) : 0;
        const intakeAudio = intakeBand * intakeLevel;

        // Mechanical noise
        const white = this._whiteNoise();
        this.mechHp = 0.76 * (this.mechHp + white - this.prevWhite);
        this.prevWhite = white;
        const mechAudio =
          (mechImpulse * (0.45 + 0.55 * white) * 0.32 + this.mechHp * 0.08 * st.mechanicalNoise * (0.3 + rpmNorm)) *
          (running ? 1 : 0);

        // Turbocharger spool whistle
        let turboAudio = 0;
        if (st.turboWhistle > 0.05 && st.turboSpool > 0.06) {
          const whistleHz = 2000 + st.turboSpool * 5200;
          this.turboPhase = (this.turboPhase + 2 * Math.PI * whistleHz * invSr) % (Math.PI * 2);
          turboAudio =
            (Math.sin(this.turboPhase) * 0.65 + white * 0.35) *
            st.turboWhistle *
            Math.pow(st.turboSpool, 1.2) *
            0.18;
        }

        // Supercharger belt-driven whine
        let superAudio = 0;
        if (st.superWhine > 0.05 && running && st.ignitionOn) {
          const scHz = 950 + rpmNorm * 3400;
          this.superPhase = (this.superPhase + 2 * Math.PI * scHz * invSr) % (Math.PI * 2);
          superAudio =
            (Math.sin(this.superPhase) * 0.72 + Math.sin(this.superPhase * 2) * 0.28) *
            st.superWhine *
            (0.15 + 0.85 * st.throttle) *
            rpmNorm *
            0.16;
        }

        // BOV / Compressor Flutter ("Stututu")
        let bovAudio = 0;
        if (st.bovPulse > 0.02) {
          this.bovLp += 0.25 * (white - this.bovLp);
          this.flutterPhase = (this.flutterPhase + 2 * Math.PI * (st.compressorFlutter > 0.3 ? 19 : 7) * invSr) % (Math.PI * 2);
          const flutter = st.compressorFlutter > 0.3 ? Math.max(0, Math.sin(this.flutterPhase)) : 0.6 + 0.4 * Math.sin(this.flutterPhase);
          bovAudio = (white - this.bovLp * 0.42) * st.bovPulse * flutter * 0.52;
        }

        // External Wastegate Screamer Pipe
        let screamerAudio = 0;
        if (st.screamerPipe > 0.1 && st.wastegateOpen > 0.05 && firingActive) {
          screamerAudio = (white * 0.65 + exhaustPulseSum * 0.55) * st.screamerPipe * st.wastegateOpen * 0.34;
        }

        // Knock metallic ping
        let knockAudio = 0;
        if (st.knockLevel > 0.15 && firingActive) {
          this.knockPhase = (this.knockPhase + 2 * Math.PI * 6400 * invSr) % (Math.PI * 2);
          knockAudio = Math.sin(this.knockPhase) * st.knockLevel * Math.max(0, white) * 0.24;
        }

        // Straight-cut sequential transmission gear whine
        let gearAudio = 0;
        if (st.gearWhine > 0.03 && st.inGear && st.vehicleSpeedKmh > 6) {
          const speedNorm = Math.min(1.5, st.vehicleSpeedKmh / 220);
          const gearHz = 420 + speedNorm * 1950 + rpmNorm * 350;
          this.gearPhase = (this.gearPhase + 2 * Math.PI * gearHz * invSr) % (Math.PI * 2);
          gearAudio =
            (Math.sin(this.gearPhase) * 0.72 + Math.sin(this.gearPhase * 2.0) * 0.28) *
            st.gearWhine *
            Math.min(1, st.vehicleSpeedKmh / 45) *
            (0.35 + 0.65 * st.throttle) *
            0.14;
        }

        // Exhaust pops & bangs / ALS / Launch Control
        let popAudio = 0;
        if (this.popEnvelope > 0.005) {
          this.popLp += 0.16 * (white - this.popLp);
          popAudio = Math.tanh(this.popLp * 5.5) * this.popEnvelope * (0.48 + 0.58 * openFactor);
          this.popEnvelope *= Math.exp(-30 * invSr);
        }

        // Starter motor cranking
        let starterAudio = 0;
        if (st.starterActive && rpm < 520) {
          const starterHz = 310 + rpm * 0.34;
          this.starterPhase = (this.starterPhase + 2 * Math.PI * starterHz * invSr) % (Math.PI * 2);
          const mod = 0.68 + 0.32 * Math.sin((this.crankDeg * cyls * Math.PI) / 180);
          starterAudio = (Math.sin(this.starterPhase) * 0.7 + Math.sin(this.starterPhase * 2) * 0.3) * 0.24 * mod;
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

        const outSample = Math.tanh(dcBlocked * gain * 1.35);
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
