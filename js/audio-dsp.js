(function (root) {
  'use strict';

  /**
   * Lightweight State-Variable Filter (SVF) with simultaneous LP / BP / HP outputs.
   * Strictly clamped for unconditional stability at 44.1 / 48 / 96 / 192 kHz
   * under rapid audio-rate modulation (turbo flutter, spool, BOV, formants).
   */
  class SVF {
    constructor(sr) {
      this.sr = sr || 48000;
      this.low = 0;
      this.band = 0;
      this.high = 0;
    }

    process(input, freqHz, q) {
      const clampedFreq = freqHz < 35 ? 35 : freqHz > this.sr * 0.40 ? this.sr * 0.40 : freqHz;
      const clampedQ = q < 0.65 ? 0.65 : q > 22.0 ? 22.0 : q;
      const x = (Math.PI * clampedFreq) / this.sr;
      const fRaw = 2 * x * (1 - 0.1666667 * x * x);
      const f = fRaw > 0.82 ? 0.82 : fRaw;
      const invQ = 1 / clampedQ;
      const damp = invQ < 0.045 ? 0.045 : invQ > 1.55 ? 1.55 : invQ;
      this.low += f * this.band;
      this.high = input - this.low - damp * this.band;
      this.band += f * this.high;
      if (!Number.isFinite(this.band) || !Number.isFinite(this.low)) {
        this.low = 0;
        this.band = 0;
        this.high = 0;
      }
      return this.band;
    }
  }

  /**
   * Shared procedural cycle-by-cycle stereo engine audio DSP core.
   * Physically modeled with zero allocations inside processBlock:
   * - Architecture-specific asymmetric blowdown pulses & rarefaction rebound
   *   (I3/I4/I5/I6, V6/VR6, Crossplane V8, Exotic High-Rev, Boxer UEL/GT3,
   *    Wankel/Rotary, 2-Stroke expansion chamber, Diesel clatter, Radial)
   * - Modulated turbulent exhaust gas flow & dual-bank stereo waveguides
   *   (X-Pipe / H-Pipe / Straight coupling, turbo exhaust muffling, muffler voicing)
   * - Two-band intake plenum Helmholtz boom & ITB/carburetor suction bark
   * - Noise-excited dual-SVF Turbo Spool + Compressor Inlet Suction + TDI Eule
   * - Multi-character Blow-Off Valve (Recirc, Billet DV, HKS/TiAL Open BOV, Screamer)
   * - Authentic 3-formant air-chop Compressor Surge Flutter ("CHU-TU-TU-TU-tu-tu")
   *   with zero pure-sine chirp, impeller chop texture, deceleration & organic jitter
   */
  class EngineAudioDSP {
    constructor(sampleRate) {
      this.sampleRate = sampleRate || 48000;
      this.crankDeg = 0;

      this.state = {
        rpm: 0,
        idleRpm: 800,
        timeScale: 1.0,
        throttle: 0,
        ignitionOn: false,
        starterActive: false,
        limiterCut: false,
        dieselPopcornActive: false,
        turboSpool: 0,
        bovPulse: 0,
        bovBoostBar: 0,
        boostBar: 0,
        hasTurbo: false,
        turboSize: 0,
        wastegateId: 'internal_recirc',
        midpipeId: 'mid_stock',
        mufflerId: 'muf_stock',
        headerId: 'hdr_cast',
        engineType: 'inline',
        isWEngine: false,
        displacementL: 2.0,
        boreStrokeRatio: 1.0,
        camOverlap: 0.3,
        vtecActive: false,
        manifoldPressureBar: 1.0,
        isCarbureted: false,
        valvetrainKind: 'dohc',
        presetId: '',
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

      // Dual-bank exhaust waveguides + shared collector delay line
      this.pipeLenMax = Math.max(2048, Math.ceil(this.sampleRate / 38));
      this.pipeBufA1 = new Float32Array(this.pipeLenMax);
      this.pipeBufA2 = new Float32Array(this.pipeLenMax);
      this.pipeBufB1 = new Float32Array(this.pipeLenMax);
      this.pipeBufB2 = new Float32Array(this.pipeLenMax);
      this.pipeBuf3 = new Float32Array(this.pipeLenMax);
      this.pipeIdxA1 = 0;
      this.pipeIdxA2 = 0;
      this.pipeIdxB1 = 0;
      this.pipeIdxB2 = 0;
      this.pipeIdx3 = 0;
      this.pipeLpA1 = 0;
      this.pipeLpA2 = 0;
      this.pipeLpB1 = 0;
      this.pipeLpB2 = 0;
      this.pipeLp3 = 0;

      // Stereo Haas early-reflection delay line
      this.stereoBufLen = 256;
      this.stereoBuf = new Float32Array(this.stereoBufLen);
      this.stereoIdx = 0;

      // Sample-rate-invariant one-pole filter coefficients
      const srRatio = 48000 / this.sampleRate;
      const alphaFromRef = (a48) => 1 - Math.pow(1 - a48, srRatio);
      this.pipeLp1Alpha = alphaFromRef(0.26);
      this.pipeLp2Alpha = alphaFromRef(0.42);
      this.pipeLp3Alpha = alphaFromRef(0.56);
      this.subLpAlpha = alphaFromRef(0.016);
      this.tailShelfAlpha = alphaFromRef(0.22);
      this.popLpAlpha = alphaFromRef(0.18);
      this.popSubLpAlpha = alphaFromRef(0.045);
      this.spoolSmoothAlpha = alphaFromRef(0.0028);
      this.rpmSmoothAlpha = alphaFromRef(0.015);
      this.thrSmoothAlpha = alphaFromRef(0.006);
      this.vtecSmoothAlpha = alphaFromRef(0.00075);
      this.boostSmoothAlpha = alphaFromRef(0.003);
      this.tireSlipAlpha = alphaFromRef(0.008);
      this.windAlpha = alphaFromRef(0.004);
      this.mechHpCoeff = Math.pow(0.78, srRatio);
      this.dcBlockCoeff = Math.pow(0.995, srRatio);

      // SVF resonators for exhaust, gas turbulence, intake, turbo, BOV, flutter, diesel, 2T
      this.exhFormantLow = new SVF(this.sampleRate);
      this.exhFormantHi = new SVF(this.sampleRate);
      this.exhGasSvf = new SVF(this.sampleRate);
      this.intakeBodySvf = new SVF(this.sampleRate);
      this.intakeFormant = new SVF(this.sampleRate);
      this.dieselClatterSvf = new SVF(this.sampleRate);
      this.twoStrokeRingSvf = new SVF(this.sampleRate);

      this.turboSvf1 = new SVF(this.sampleRate);      // Primary blade-pass whistle
      this.turboSvf2 = new SVF(this.sampleRate);      // Detuned secondary whistle harmonic
      this.turboSuctionSvf = new SVF(this.sampleRate);// Compressor inlet suction rush
      this.dieselOwlSvf = new SVF(this.sampleRate);   // TDI VTG straight-pipe owl hoot

      this.bovSvfHi = new SVF(this.sampleRate);       // High-pressure supersonic crack / jet
      this.bovSvfMid = new SVF(this.sampleRate);      // Mid-band HKS/TiAL air body
      this.bovSvfBody = new SVF(this.sampleRate);     // Pipe cavity dump resonance

      this.flutCavitySvf = new SVF(this.sampleRate);  // Hollow intake-duct "TU / CHU" body
      this.flutBladeSvf = new SVF(this.sampleRate);   // Compressor blade-stall "CH" resonance
      this.flutEdgeSvf = new SVF(this.sampleRate);    // Air-filter shear consonant

      this.screamerSvf = new SVF(this.sampleRate);
      this.tireSvf1 = new SVF(this.sampleRate);
      this.tireSvf2 = new SVF(this.sampleRate);
      this.windSvf = new SVF(this.sampleRate);

      // Filter states (stereo DC blockers)
      this.dcPrevXL = 0;
      this.dcPrevYL = 0;
      this.dcPrevXR = 0;
      this.dcPrevYR = 0;
      this.lpExhL1 = 0;
      this.lpExhL2 = 0;
      this.lpExhR1 = 0;
      this.lpExhR2 = 0;
      this.tailPrevL = 0;
      this.tailShelfL = 0;
      this.tailPrevR = 0;
      this.tailShelfR = 0;
      this.subLp = 0;
      this.popLp = 0;
      this.popSubLp = 0;
      this.mechHp = 0;
      this.prevWhite = 0;
      this.tireChatterPhase = 0;
      this.tireSlipSmooth = 0;
      this.windSmooth = 0;

      // Phase accumulators (note: NO pure-sine flutterChirpPhase!)
      this.turboPhase = 0;
      this.impellerPhase = 0;
      this.superPhase = 0;
      this.starterPhase = 0;
      this.knockPhase = 0;
      this.gearPhase = 0;
      this.twoStrokeRingEnv = 0;
      this.dieselClatterEnv = 0;
      this.rotaryBrapPhase = 0;
      this.dieselOwlPhase = 0;
      this.dieselPopTimer = 0;

      // Smoothed control trackers
      this.smoothedSpool = 0;
      this.smoothedRpm = 0;
      this.smoothedThrottle = 0;
      this.smoothedVtec = 0;
      this.smoothedBoost = 0;
      this.prevSpool = 0;
      this.spoolDropRate = 0;
      this.turboCoastEnv = 0;
      this.turboCoastPitch = 1.0;

      // Multi-character BOV state
      this.bovJetEnv = 0;
      this.bovCrackEnv = 0;
      this.bovJetPeakFreq = 4200;
      this.bovJetDecay = 5.5;
      this.bovMode = 'open_bov';
      this.bovShimmerEnv = 0;
      this.bovDelayedFlutterDelay = 0;
      this.bovDelayedFlutterStrength = 0;
      this.bovDelayedFlutterSize = 1.0;
      this.lastBovInput = 0;
      this.bovCooldown = 0;

      // Authentic 3-formant Compressor Surge ("CHU-TU-TU-TU-tu-tu") state machine
      this.flutterActive = false;
      this.flutterPulsesLeft = 0;
      this.flutterPulseIndex = 0;
      this.flutterPulseTotal = 5;
      this.flutterSamplePos = 0;
      this.flutterPulseLen = 2200;
      this.flutterBasePulseLen = 2200;
      this.flutterStrength = 0;
      this.flutterTurboSize = 1.0;
      this.flutterImpactEnv = 0;
      this.flutterPitchJitter = 1.0;

      // Per-cylinder permanent runner trim + cyclic dispersion (max 24 cyls)
      this.cylRunnerAmp = new Float32Array(24);
      this.cylRunnerBright = new Float32Array(24);
      this.cylJitterAmp = new Float32Array(24);
      this.cylJitterPhase = new Float32Array(24);
      this.cylPrevPhase = new Float32Array(24);
      this.cylTwoStrokeSkip = new Uint8Array(24);
      for (let i = 0; i < 24; i++) {
        this.cylRunnerAmp[i] = 1.0 + 0.06 * Math.sin(i * 2.17 + 0.5);
        this.cylRunnerBright[i] = 1.0 + 0.07 * Math.cos(i * 1.73 + 0.9);
        this.cylJitterAmp[i] = 1.0;
        this.cylJitterPhase[i] = 0.0;
        this.cylPrevPhase[i] = 0.0;
        this.cylTwoStrokeSkip[i] = 0;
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

    _startFlutterTrain(boostAmt, turboSize, gainScale) {
      const sr = this.sampleRate;
      const amt = Math.max(0.08, Math.min(2.2, boostAmt));
      const tSize = Math.max(0.35, Math.min(2.0, turboSize || 0.95));
      this.flutterActive = true;
      this.flutterTurboSize = tSize;
      // 3-4 chops at light boost, 5-6 at mid boost, 7-9 at high boost
      this.flutterPulseTotal = amt > 1.35 ? (amt > 1.9 ? 9 : 7) : amt > 0.65 ? 6 : amt > 0.35 ? 5 : 4;
      this.flutterPulsesLeft = this.flutterPulseTotal;
      this.flutterPulseIndex = 0;
      this.flutterSamplePos = 0;
      // Big turbos flutter slower & deeper; small turbos tighter & faster
      const baseSec = Math.max(0.032, Math.min(0.072, 0.036 + tSize * 0.014 - Math.min(0.010, amt * 0.008)));
      this.flutterBasePulseLen = Math.round(sr * baseSec);
      this.flutterPulseLen = this.flutterBasePulseLen;
      this.flutterStrength = Math.min(1.45, Math.pow(Math.min(1.8, amt / 1.15), 0.72) * (gainScale || 1.0));
      this.flutterImpactEnv = Math.min(1.2, this.flutterStrength * 0.95);
      this.flutterPitchJitter = 1.0 + this._whiteNoise() * 0.07;
      this.impellerPhase = 0;
    }

    _triggerTurboRelease(strength, isFlutter) {
      const sr = this.sampleRate;
      const st = this.state;
      const amt = Math.max(0.06, Math.min(1.35, strength));
      const boostBar = Math.max(amt * 1.45, st.bovBoostBar || 0, st.boostBar || 0);
      const tSize = st.turboSize > 0.05 ? st.turboSize : 0.95;
      const wgId = st.wastegateId || (isFlutter ? 'turbo_flutter' : 'open_bov');

      this.bovDelayedFlutterDelay = 0;
      this.bovDelayedFlutterStrength = 0;
      this.bovMode = wgId;

      if (wgId === 'turbo_flutter' || (isFlutter && wgId !== 'external_screamer' && wgId !== 'dual_external_wg' && wgId !== 'forged_diverter')) {
        // Pure, violent, unmistakable BOV-delete compressor surge flutter (no masking BOV hiss!)
        this._startFlutterTrain(boostBar, tSize, 1.18);
        this.bovJetEnv = Math.min(0.14, amt * 0.12);
        this.bovCrackEnv = 0;
        this.bovShimmerEnv = 0;
      } else if (wgId === 'internal_recirc') {
        // Subtle muffled OEM recirculating dump ("ffwhoo-shh")
        this.flutterActive = false;
        this.bovJetEnv = Math.min(0.75, Math.pow(amt, 0.9) * 0.62);
        this.bovJetPeakFreq = 1350 + Math.min(1.0, boostBar / 2.0) * 850;
        this.bovJetDecay = 7.2;
        this.bovCrackEnv = 0;
        this.bovShimmerEnv = 0;
      } else if (wgId === 'forged_diverter') {
        // Crisp piston DV pop + tight mid-high air release; light boost gets subtle 2-3 chop flutter
        this.bovJetEnv = Math.min(1.1, Math.pow(amt, 0.88) * 0.92);
        this.bovJetPeakFreq = 2600 + Math.min(1.0, boostBar / 2.0) * 1450;
        this.bovJetDecay = 6.4;
        this.bovCrackEnv = Math.min(0.85, amt * 0.72);
        this.bovShimmerEnv = 0;
        if (boostBar < 0.60) {
          this._startFlutterTrain(boostBar * 0.85, tSize, 0.55);
          this.flutterPulseTotal = Math.min(3, this.flutterPulseTotal);
          this.flutterPulsesLeft = this.flutterPulseTotal;
        } else {
          this.flutterActive = false;
        }
      } else if (wgId === 'external_screamer' || wgId === 'dual_external_wg') {
        // Strong atmospheric BOV blast followed by decaying stiff-spring flutter tail ("PTSSH-tu-tu-tu-tu")
        this.bovJetEnv = Math.min(1.45, Math.pow(amt, 0.9) * 1.25);
        this.bovJetPeakFreq = 3200 + Math.min(1.0, boostBar / 2.0) * 2600;
        this.bovJetDecay = 5.4 - Math.min(1.8, boostBar * 0.65);
        this.bovCrackEnv = Math.min(1.15, amt * 1.0);
        this.bovShimmerEnv = Math.min(0.65, amt * 0.5);
        this.flutterActive = false;
        this.bovDelayedFlutterDelay = Math.round(sr * (0.065 + Math.min(0.055, boostBar * 0.025)));
        this.bovDelayedFlutterStrength = boostBar;
        this.bovDelayedFlutterSize = tSize;
      } else {
        // Open atmospheric BOV (HKS SSQV / TiAL Q)
        this.bovJetEnv = Math.min(1.5, Math.pow(amt, 0.9) * 1.38);
        this.bovJetPeakFreq = 3400 + Math.min(1.0, boostBar / 2.0) * 3200;
        this.bovJetDecay = Math.max(2.9, 6.2 - boostBar * 1.35);
        this.bovCrackEnv = Math.min(1.3, amt * 1.15);
        this.bovShimmerEnv = boostBar >= 0.45 ? Math.min(0.9, amt * 0.72) : 0;
        if (boostBar < 0.52) {
          // Light partial-throttle lift: crisp "PSH!" + short 2-3 chop flutter tail
          this.flutterActive = false;
          this.bovDelayedFlutterDelay = Math.round(sr * 0.045);
          this.bovDelayedFlutterStrength = boostBar * 0.95;
          this.bovDelayedFlutterSize = tSize;
        } else {
          this.flutterActive = false;
        }
      }

      this.turboCoastEnv = Math.min(1.0, amt * 0.94);
      this.turboCoastPitch = 1.0;
      this.bovCooldown = Math.round(sr * 0.11);
    }

    processBlock(output, gain, rightOutput) {
      const st = this.state;
      const sr = this.sampleRate;
      const invSr = 1 / sr;
      const n = output.length;
      const hasStereo = Boolean(rightOutput && rightOutput.length >= n);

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
      const load = 0.40 + throttle * 0.94;
      const rpmNorm = Math.min(1.35, rpm / Math.max(1000, st.redlineRpm));
      const openFactor = Math.max(0.12, Math.min(1.0, st.exhaustOpenness));

      // Architecture classification (works for ALL presets & custom builder engines)
      const is2T = Boolean(st.isTwoStroke);
      const isRotary = Boolean(st.isRotary);
      const isDiesel = Boolean(st.isDiesel);
      const isRadial = st.engineType === 'radial';
      const isBoxer = st.engineType === 'boxer';
      const isV = st.engineType === 'v';
      const isCrossplaneV8 =
        isV && !isDiesel && !is2T && cyls === 8 && (st.exhaustResonanceHz < 130 || (bankDelayMs && bankDelayMs[1] >= 1.3));
      const isExoticHighRev =
        !isDiesel && !is2T && !isRotary && ((cyls >= 8 && st.redlineRpm >= 8400 && !isCrossplaneV8) || st.redlineRpm >= 11500);
      const isI5 = st.engineType === 'inline' && !isDiesel && !is2T && cyls === 5;
      const isI6 = st.engineType === 'inline' && !isDiesel && !is2T && cyls === 6;
      const isV6 = isV && !isDiesel && !is2T && cyls === 6;
      const isDualBank = isV || isBoxer || Boolean(st.isWEngine);

      // Displacement per cylinder scaling (0 = tiny 50-125cc, 1 = huge 1.0L+ cyl)
      const cylDispL = Math.max(0.04, (st.displacementL || 2.0) / cyls);
      const sizeNorm = Math.max(0, Math.min(1, (cylDispL - 0.12) / 0.85));
      const camOverlap = Math.max(0, Math.min(1.0, st.camOverlap || 0.3));

      // Exhaust & turbo acoustic modifiers
      const hasTurbo = Boolean(st.hasTurbo || st.turboWhistle > 0.08);
      const turboSize = st.turboSize > 0.05 ? st.turboSize : (hasTurbo ? 0.95 : 0);
      const midId = st.midpipeId || 'mid_stock';
      const mufId = st.mufflerId || 'muf_stock';
      const isBrightMuffler =
        mufId === 'muf_titanium' || mufId === 'muf_hoodstack' || mufId === 'muf_sidepipes' || mufId === 'muf_akra';
      const isXpipe = midId === 'mid_xpipe';
      const isHpipe = midId === 'mid_hpipe';
      const isOverrun = running && st.ignitionOn && throttle < 0.08 && rpm > Math.max(1600, st.redlineRpm * 0.28);

      // Detect rising edge of BOV/flutter release from physics
      if (this.bovCooldown > 0) this.bovCooldown = Math.max(0, this.bovCooldown - n);
      const bovIn = st.bovPulse || 0;
      if (bovIn > 0.04 && bovIn > this.lastBovInput + 0.03 && this.bovCooldown <= 0) {
        const isFlutter = (st.compressorFlutter || 0) >= 0.30 || st.wastegateId === 'turbo_flutter';
        this._triggerTurboRelease(bovIn, isFlutter);
      }
      this.lastBovInput = bovIn;

      // Detect rapid turbo deceleration for turbine coast-down glide
      const currSpool = st.turboSpool || 0;
      const dtSimBlock = Math.max(1e-5, n * invSr * ts);
      const instSpoolRate = (currSpool - this.prevSpool) / dtSimBlock;
      const spoolRateAlpha = 1 - Math.exp(-dtSimBlock / 0.035);
      this.spoolDropRate += spoolRateAlpha * (instSpoolRate - this.spoolDropRate);
      if (this.spoolDropRate < -2.2 && this.prevSpool > 0.22) {
        this.turboCoastEnv = Math.min(1.0, Math.max(this.turboCoastEnv, this.prevSpool * 0.78));
      }
      this.prevSpool = currSpool;

      // Architecture-aware exhaust low-pass cutoff (turbo muffles high harshness slightly)
      const turboMuffle = hasTurbo ? 0.80 : 1.0;
      const mufBright = isBrightMuffler ? 1.18 : mufId === 'muf_stock' ? 0.82 : 1.0;
      const exoticLift = isExoticHighRev ? 1.24 : is2T || isRotary ? 1.18 : isDiesel ? 0.76 : 1.0;
      const exhCutoffHz =
        (460 + openFactor * 3650 + throttle * 1650 * openFactor + rpmNorm * 2350 * openFactor) *
        turboMuffle *
        mufBright *
        exoticLift *
        (0.28 + 0.72 * ts);
      const lpAlpha = Math.min(0.95, (2 * Math.PI * exhCutoffHz) / (2 * Math.PI * exhCutoffHz + sr));

      // Waveguide delay lengths tuned to engine resonance + displacement
      const resHz = Math.max(48, Math.min(360, st.exhaustResonanceHz * (1.08 - sizeNorm * 0.14)));
      const delayA1 = Math.max(24, Math.min(this.pipeLenMax - 2, Math.round(sr / (resHz * 1.46))));
      const delayA2 = Math.max(24, Math.min(this.pipeLenMax - 2, Math.round(sr / (resHz * 2.28))));
      const delayB1 = Math.max(24, Math.min(this.pipeLenMax - 2, Math.round(sr / (resHz * (isBoxer ? 1.56 : 1.51)))));
      const delayB2 = Math.max(24, Math.min(this.pipeLenMax - 2, Math.round(sr / (resHz * (isBoxer ? 2.41 : 2.34)))));
      const delay3 = Math.max(16, Math.min(this.pipeLenMax - 2, Math.round(sr / (resHz * (isXpipe ? 4.35 : 3.72)))));
      const feedback1 = Math.min(0.70, 0.34 + st.bassGain * 0.24 + (isHpipe ? 0.05 : 0));
      const feedback2 = Math.min(0.66, 0.25 + st.rasp * 0.26 + (isXpipe ? 0.06 : 0));
      const feedback3 = Math.min(0.54, 0.15 + openFactor * 0.20 + st.rasp * 0.12);

      // Midpipe cross-coupling between Bank A and Bank B
      const crossFeed = isXpipe ? 0.52 : isHpipe ? 0.28 : midId === 'mid_straight' ? 0.06 : 0.18;

      // Discrete backfire / ALS / Launch pop trigger (suppressed on Diesel)
      if (!isDiesel && st.backfirePulse > 0.18 && st.backfirePulse > this.lastPopTrigger + 0.06) {
        this.popEnvelope = Math.min(1.55, this.popEnvelope + st.backfirePulse * (0.95 + Math.abs(this._whiteNoise()) * 0.45));
        this.popSubEnv = Math.min(1.35, this.popSubEnv + st.backfirePulse * 0.9);
        this.popDecayRate = 18 + Math.abs(this._whiteNoise()) * 28;
      }
      this.lastPopTrigger = st.backfirePulse;

      // Subtle random overrun burble crackles
      const crackleAmt = isDiesel ? 0 : Math.max(0, Math.min(1.5, st.crackleIntensity || 0));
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

      const dispScale = Math.max(0.025, 0.13 + camOverlap * 0.12 - rpmNorm * 0.085);
      const pulseWidth = is2T
        ? 50 + sizeNorm * 14
        : isRotary
        ? 58
        : isDiesel
        ? 88 + sizeNorm * 24
        : isExoticHighRev
        ? 72 + sizeNorm * 18
        : isRadial
        ? 118 + sizeNorm * 20
        : 88 + sizeNorm * 32;
      const stereoHaasDelay = Math.max(24, Math.min(this.stereoBufLen - 2, Math.round(sr * (isBoxer ? 0.0019 : isCrossplaneV8 ? 0.0015 : 0.0011))));
      const targetVtec = st.vtecActive ? 1.0 : 0.0;
      const targetBoost = Math.max(0, st.boostBar || 0);
      const twoStrokeRingHz = Math.max(300, Math.min(960, 820 - sizeNorm * 420 + rpmNorm * 140));
      const turboSizePitch = Math.max(0.65, Math.min(1.25, 1.28 - 0.34 * turboSize));

      for (let i = 0; i < n; i++) {
        this.crankDeg = (this.crankDeg + degPerSample) % cycleDeg;
        const white = this._whiteNoise();
        const pink = this._pinkNoise();

        // Smooth control signals
        this.smoothedSpool += this.spoolSmoothAlpha * (currSpool - this.smoothedSpool);
        this.smoothedRpm += this.rpmSmoothAlpha * (rpm - this.smoothedRpm);
        this.smoothedThrottle += this.thrSmoothAlpha * (throttle - this.smoothedThrottle);
        this.smoothedVtec += this.vtecSmoothAlpha * (targetVtec - this.smoothedVtec);
        this.smoothedBoost += this.boostSmoothAlpha * (targetBoost - this.smoothedBoost);

        let bankSumA = 0;
        let bankSumB = 0;
        let blowdownEnvSum = 0;
        let intakeEnvSum = 0;
        let mechImpulse = 0;
        let subPulse = 0;

        // Real physical low-frequency Bridgeport BRAP-BRAP-BRAP rhythm
        let brapWaveGate = 1.0;
        if (isRotary && st.rotaryBrap > 0.12 && running && firingActive && rpm < 3800) {
          const brapHz = Math.max(2.4, Math.min(8.5, 1.8 + rpm / 420));
          this.rotaryBrapPhase = (this.rotaryBrapPhase + brapHz * invSr) % 1.0;
          const brapFade = Math.max(0, Math.min(1, 1 - (rpm - 1350) / 2450)) * (1 - Math.min(0.88, throttle * 1.15));
          const brapAmt = st.rotaryBrap * brapFade;
          if (brapAmt > 0.05) {
            const p = this.rotaryBrapPhase;
            const pulseShape = p < 0.34 ? 1.0 + 0.85 * Math.sin((p / 0.34) * Math.PI) : 0.12;
            brapWaveGate = 1.0 + brapAmt * (pulseShape - 1.0);
          }
        }

        if (running) {
          for (let c = 0; c < cyls; c++) {
            const bank = banks[c] || 0;
            const delayDeg = (bankDelayMs[bank] || 0) * 0.001 * (this.smoothedRpm / 60) * 360;
            const rawBasePhase = this.crankDeg - (offsets[c] || 0) - delayDeg;
            const basePhase = ((rawBasePhase % cycleDeg) + cycleDeg) % cycleDeg;

            // Cycle wrap dispersion (idle lope + 2-stroke low-throttle four-stroking)
            if (this.cylPrevPhase[c] - basePhase > cycleDeg * 0.5) {
              const lopeAmp = dispScale * (isDiesel ? 1.15 : isCrossplaneV8 ? 1.35 : 1.0);
              this.cylJitterAmp[c] = (1.0 + white * lopeAmp) * this.cylRunnerAmp[c];
              this.cylJitterPhase[c] = pink * (is2T ? 4.2 : 6.5 + camOverlap * 7.5) * (1.0 - Math.min(0.75, rpmNorm));
              if (is2T && throttle < 0.25 && rpmNorm < 0.35) {
                this.cylTwoStrokeSkip[c] = Math.abs(white) < 0.24 ? 1 : 0;
              } else {
                this.cylTwoStrokeSkip[c] = 0;
              }
            }
            this.cylPrevPhase[c] = basePhase;

            const rawPhase = basePhase + this.cylJitterPhase[c];
            const phase = ((rawPhase % cycleDeg) + cycleDeg) % cycleDeg;
            const cAmp = this.cylJitterAmp[c];
            const cBright = this.cylRunnerBright[c];

            if (firingActive) {
              const rotaryGate = isRotary ? brapWaveGate : 1.0;

              // Track intake-stroke suction pulse for deep plenum Helmholtz boom
              const intPhase = is2T || isRotary ? (phase + 180) % 360 : (phase + 180) % 720;
              if (intPhase < 120) {
                intakeEnvSum += Math.sin((intPhase / 120) * Math.PI) * cAmp;
              }

              if (phase < pulseWidth) {
                const u = phase / pulseWidth;
                const vtecBite = this.smoothedVtec * 0.24;
                const skipScale = is2T && this.cylTwoStrokeSkip[c] ? 0.28 : 1.0;

                // Asymmetric shock front + exponential blowdown + rarefaction rebound
                const riseK = is2T ? 28.0 : isRotary ? 32.0 : isExoticHighRev ? 24.0 : isDiesel ? 16.0 : 18.0 + vtecBite * 12.0;
                const decayK = is2T ? 4.8 : isRotary ? 4.2 : isDiesel ? 3.2 : (3.9 - st.rasp * 0.9 - throttle * 0.45);
                const attack = 1 - Math.exp(-u * riseK);
                const blowdown = Math.exp(-u * Math.max(2.1, decayK));
                const rebound = (isCrossplaneV8 || isRadial ? 0.34 : 0.24) * Math.sin(u * Math.PI * 1.45) * u;
                const env = attack * blowdown * cAmp * rotaryGate * skipScale;
                blowdownEnvSum += env;

                let wave;
                if (isRotary) {
                  // Sharp sawtooth-edged peripheral/bridge port exhaust shock
                  const saw = 1.0 - 2.0 * ((u * 2.2) % 1.0);
                  wave =
                    Math.sin(u * Math.PI * 2.0) * 0.88 +
                    saw * (0.42 + st.rasp * 0.22) +
                    Math.sin(u * Math.PI * 4.15) * (0.58 * cBright + st.rotaryBrap * 0.24) +
                    Math.sin(u * Math.PI * 8.4) * (0.38 * openFactor) -
                    rebound;
                } else if (is2T) {
                  // Crisp port-blowdown snap exciting the expansion-chamber SVF resonator
                  wave =
                    Math.sin(u * Math.PI * 2.1) * 0.78 +
                    Math.sin(u * Math.PI * 5.2) * (0.52 + st.rasp * 0.28) * cBright +
                    (u < 0.14 ? (1 - u / 0.14) * 0.65 : 0) -
                    rebound;
                  if (u < 0.08 && skipScale > 0.5) {
                    this.twoStrokeRingEnv = Math.min(1.3, this.twoStrokeRingEnv + 0.12 * cAmp);
                  }
                } else if (isDiesel) {
                  // Heavy rounded chesty Diesel pulse + excites dedicated combustion clatter SVF
                  const dBark = 0.35 + throttle * 0.72;
                  wave =
                    Math.sin(u * Math.PI * 1.48) * 1.24 +
                    Math.sin(u * Math.PI * 2.95) * (0.44 + st.rasp * 0.26) * dBark -
                    rebound * 0.9;
                  if (u < 0.10) {
                    const clatterFade = Math.max(0.24, 1.18 - rpmNorm * 0.78);
                    this.dieselClatterEnv = Math.min(1.5, this.dieselClatterEnv + 0.22 * clatterFade * cAmp);
                  }
                } else if (isCrossplaneV8) {
                  // Deep chesty American V8 pulse with strong fundamental + 2nd harmonic
                  const bark = 0.28 + throttle * 0.68;
                  wave =
                    Math.sin(u * Math.PI * 1.52) * 1.18 +
                    Math.sin(u * Math.PI * 3.04) * (0.46 + st.rasp * 0.26) * bark +
                    Math.sin(u * Math.PI * 5.4) * (0.18 * openFactor) * bark -
                    rebound;
                } else if (isExoticHighRev) {
                  // Tight high-rev screamer (Flatplane V8, V10, V12, Superbike)
                  const bark = 0.34 + throttle * 0.66;
                  wave =
                    Math.sin(u * Math.PI * 1.92) * 0.86 +
                    Math.sin(u * Math.PI * 3.85) * (0.58 + st.rasp * 0.36) * cBright * bark +
                    Math.sin(u * Math.PI * 7.6) * (0.34 * openFactor + st.rasp * 0.22) * bark +
                    Math.sin(u * Math.PI * 11.8) * (0.18 * openFactor * throttle) -
                    rebound * 0.7;
                } else if (isI5) {
                  // Off-beat 2.5-order warble (Audi 5-cyl)
                  const warp = c % 2 === 0 ? 1.10 : 0.92;
                  wave =
                    Math.sin(u * Math.PI * 1.72) * 1.02 * warp +
                    Math.sin(u * Math.PI * 3.45) * (0.54 + st.rasp * 0.32) * cBright +
                    Math.sin(u * Math.PI * 6.8) * (0.28 * openFactor) -
                    rebound;
                } else if (isV6) {
                  // Throaty 1.5 / 3rd-order trumpet mid-formant (VR6 / Busso)
                  wave =
                    Math.sin(u * Math.PI * 1.82) * 0.96 +
                    Math.sin(u * Math.PI * 3.65) * (0.58 + st.rasp * 0.34) * cBright +
                    Math.sin(u * Math.PI * 6.1) * (0.26 * openFactor) -
                    rebound;
                } else if (isRadial) {
                  // Massive cavernous slow radial aircraft thud
                  wave =
                    Math.sin(u * Math.PI * 1.38) * 1.32 +
                    Math.sin(u * Math.PI * 2.75) * 0.38 -
                    rebound * 1.1;
                } else {
                  // I3 / I4 / I6 / Boxer balanced pulse with VTEC bite & harmonic scaling
                  const bark = 0.26 + throttle * 0.65 + vtecBite;
                  wave =
                    Math.sin(u * Math.PI * 1.72) * 0.98 +
                    Math.sin(u * Math.PI * 3.48) * (0.46 + st.rasp * 0.36 + st.itbRasp * 0.26 + vtecBite) * bark * cBright +
                    Math.sin(u * Math.PI * 7.0) * (0.22 * openFactor + st.rasp * 0.22) * bark +
                    Math.sin(u * Math.PI * 11.2) * (0.11 * openFactor * throttle * (0.4 + st.rasp + vtecBite)) -
                    rebound;
                }

                const pulseVal = env * wave * load;
                subPulse += blowdown * Math.sin(u * Math.PI * 1.12) * cAmp * load * (isDiesel ? 1.38 : isCrossplaneV8 ? 1.24 : isRadial ? 1.32 : 0.95);

                if (isDualBank) {
                  if (bank === 1) bankSumB += pulseVal;
                  else bankSumA += pulseVal;
                } else {
                  const spread = (c % 2 === 0 ? 0.56 : 0.44);
                  bankSumA += pulseVal * spread;
                  bankSumB += pulseVal * (1 - spread);
                }
              }

              // Exhaust valve closing negative pressure dip
              if (!isRotary && !is2T && phase >= 160 && phase < 250) {
                const v = (phase - 160) / 90;
                const dip = Math.sin(v * Math.PI) * Math.cos(v * Math.PI * 1.5) * 0.19 * load * cAmp;
                bankSumA -= dip * 0.5;
                bankSumB -= dip * 0.5;
              }

              // Mechanical valvetrain / Diesel 2-stage pilot+main clatter
              if (phase < 18) {
                const m = 1 - phase / 18;
                const dFade = isDiesel ? Math.max(0.24, 1.15 - rpmNorm * 0.78) : 1.0;
                const mainKnock = m * m * st.mechanicalNoise * (isDiesel ? 1.85 * dFade : 0.80);
                const pilotKnock = isDiesel && phase > 5 && phase < 12 ? 0.78 * st.mechanicalNoise * dFade : 0;
                mechImpulse += (mainKnock + pilotKnock) * cAmp;
              }
            } else {
              const compPhase = isRotary || is2T ? (phase + 45) % 360 : (phase + 120) % 720;
              if (compPhase < 90) {
                const u = compPhase / 90;
                const env = Math.sin(u * Math.PI);
                const compVal = env * Math.sin(u * Math.PI * 2.1) * 0.42 * (st.starterActive ? 1.45 : 0.88) * cAmp;
                bankSumA += compVal * 0.5;
                bankSumB += compVal * 0.5;
                subPulse += env * 0.34;
              }
            }
          }

          const normDiv = Math.sqrt(Math.max(1, cyls * 0.52));
          bankSumA /= normDiv;
          bankSumB /= normDiv;
          blowdownEnvSum /= normDiv;
          intakeEnvSum /= normDiv;
          subPulse /= normDiv;
        }

        // Modulated turbulent hot exhaust gas flow (removes synthetic oscillator feel!)
        let exhGasL = 0;
        let exhGasR = 0;
        if (running && firingActive) {
          const gasCenterHz = 380 + rpmNorm * 1550 + this.smoothedThrottle * 680;
          const gasNoise = this.exhGasSvf.process(pink * 0.85 + white * 0.45, gasCenterHz, 1.35);
          const gasAmt = (0.14 + openFactor * 0.18) * (0.35 + 0.65 * this.smoothedThrottle) * Math.min(1.8, blowdownEnvSum + 0.18);
          exhGasL = gasNoise * gasAmt;
          exhGasR = (gasNoise * 0.82 + pink * 0.18) * gasAmt;
        }

        // Noise-excited 2-stroke expansion chamber metallic ping (replaces pure sine!)
        let twoStrokeRing = 0;
        if (is2T && this.twoStrokeRingEnv > 0.005) {
          const ringExcite = (white * 0.35 + pink * 0.65 + (bankSumA + bankSumB) * 0.45) * this.twoStrokeRingEnv;
          twoStrokeRing = this.twoStrokeRingSvf.process(ringExcite, twoStrokeRingHz, 10.5) * 1.45 * openFactor;
          this.twoStrokeRingEnv *= Math.exp(-36 * invSr);
        }

        // Diesel 2-stage combustion knock resonator
        let dieselClatter = 0;
        if (isDiesel && this.dieselClatterEnv > 0.005) {
          const cExcite = (white * 0.65 + pink * 0.35) * this.dieselClatterEnv;
          dieselClatter = this.dieselClatterSvf.process(cExcite, 2150 + rpmNorm * 450, 3.8) * 0.42 * st.mechanicalNoise;
          this.dieselClatterEnv *= Math.exp(-48 * invSr);
        }

        // Dual-bank waveguide with midpipe cross-coupling (X-Pipe / H-Pipe / Straight)
        const rawA = bankSumA + exhGasL;
        const rawB = bankSumB + exhGasR;
        const inA = rawA * (1 - crossFeed * 0.5) + rawB * (crossFeed * 0.5);
        const inB = rawB * (1 - crossFeed * 0.5) + rawA * (crossFeed * 0.5);

        const drive = (1.52 + openFactor * 1.25 + this.smoothedThrottle * 0.72) * (hasTurbo ? 0.84 : 1.0);
        const drvA = Math.tanh(inA * drive + 0.10 * inA * inA * (openFactor - 0.1));
        const drvB = Math.tanh(inB * drive + 0.10 * inB * inB * (openFactor - 0.1));

        const rIdxA1 = (this.pipeIdxA1 - delayA1 + this.pipeLenMax) % this.pipeLenMax;
        const rIdxA2 = (this.pipeIdxA2 - delayA2 + this.pipeLenMax) % this.pipeLenMax;
        const rIdxB1 = (this.pipeIdxB1 - delayB1 + this.pipeLenMax) % this.pipeLenMax;
        const rIdxB2 = (this.pipeIdxB2 - delayB2 + this.pipeLenMax) % this.pipeLenMax;
        const rIdx3 = (this.pipeIdx3 - delay3 + this.pipeLenMax) % this.pipeLenMax;

        this.pipeLpA1 += this.pipeLp1Alpha * (this.pipeBufA1[rIdxA1] - this.pipeLpA1);
        this.pipeLpA2 += this.pipeLp2Alpha * (this.pipeBufA2[rIdxA2] - this.pipeLpA2);
        this.pipeLpB1 += this.pipeLp1Alpha * (this.pipeBufB1[rIdxB1] - this.pipeLpB1);
        this.pipeLpB2 += this.pipeLp2Alpha * (this.pipeBufB2[rIdxB2] - this.pipeLpB2);
        this.pipeLp3 += this.pipeLp3Alpha * (this.pipeBuf3[rIdx3] - this.pipeLp3);

        this.pipeBufA1[this.pipeIdxA1] = Math.max(-2.5, Math.min(2.5, drvA + this.pipeLpA1 * feedback1));
        this.pipeBufA2[this.pipeIdxA2] = Math.max(-2.5, Math.min(2.5, drvA * 0.72 + this.pipeLpA2 * feedback2));
        this.pipeBufB1[this.pipeIdxB1] = Math.max(-2.5, Math.min(2.5, drvB + this.pipeLpB1 * feedback1));
        this.pipeBufB2[this.pipeIdxB2] = Math.max(-2.5, Math.min(2.5, drvB * 0.72 + this.pipeLpB2 * feedback2));
        this.pipeBuf3[this.pipeIdx3] = Math.max(-2.5, Math.min(2.5, (drvA + drvB) * 0.28 + this.pipeLp3 * feedback3));

        this.pipeIdxA1 = (this.pipeIdxA1 + 1) % this.pipeLenMax;
        this.pipeIdxA2 = (this.pipeIdxA2 + 1) % this.pipeLenMax;
        this.pipeIdxB1 = (this.pipeIdxB1 + 1) % this.pipeLenMax;
        this.pipeIdxB2 = (this.pipeIdxB2 + 1) % this.pipeLenMax;
        this.pipeIdx3 = (this.pipeIdx3 + 1) % this.pipeLenMax;

        this.subLp += this.subLpAlpha * (subPulse - this.subLp);

        // Dual exhaust formants: low muffler/helmholtz body + high metallic header bark
        const drvMono = (drvA + drvB) * 0.5;
        const lowFormantHz = resHz * (isHpipe || isCrossplaneV8 ? 1.42 : 1.72) * (1 + rpmNorm * 0.35);
        const hiFormantHz = (isI6 && !hasTurbo && st.rasp > 0.55 ? 1150 : resHz * (isXpipe || isExoticHighRev ? 3.2 : 2.5)) * (1 + rpmNorm * 0.65);
        const bodyRes = this.exhFormantLow.process(drvMono, lowFormantHz, isHpipe ? 2.4 : 1.8);
        const barkRes = this.exhFormantHi.process(drvMono, hiFormantHz, 2.2 + st.rasp * 2.4 + (isBrightMuffler ? 0.8 : 0));

        const subWeight = (isDiesel ? 0.56 : isCrossplaneV8 || isRadial ? 0.54 : isExoticHighRev || is2T ? 0.30 : 0.44) * st.bassGain;
        const resMixA =
          drvA * 0.58 +
          bodyRes * 0.20 * st.bassGain +
          barkRes * (0.24 + 0.26 * st.rasp) * openFactor +
          this.pipeLpA1 * (0.56 * st.bassGain) +
          this.pipeLpA2 * (0.38 + 0.22 * st.rasp) +
          this.pipeLp3 * (0.16 + 0.18 * openFactor) +
          this.subLp * subWeight +
          twoStrokeRing;
        const resMixB =
          drvB * 0.58 +
          bodyRes * 0.20 * st.bassGain +
          barkRes * (0.24 + 0.26 * st.rasp) * openFactor +
          this.pipeLpB1 * (0.56 * st.bassGain) +
          this.pipeLpB2 * (0.38 + 0.22 * st.rasp) +
          this.pipeLp3 * (0.16 + 0.18 * openFactor) +
          this.subLp * subWeight +
          twoStrokeRing;

        this.lpExhL1 += lpAlpha * (resMixA - this.lpExhL1);
        this.lpExhL2 += lpAlpha * (this.lpExhL1 - this.lpExhL2);
        const tailDiffL = this.lpExhL2 - this.tailPrevL;
        this.tailPrevL = this.lpExhL2;
        this.tailShelfL += this.tailShelfAlpha * (tailDiffL - this.tailShelfL);
        const exhL = (this.lpExhL2 + this.tailShelfL * (0.42 + openFactor * 0.88)) * (0.90 + openFactor * 0.44);

        this.lpExhR1 += lpAlpha * (resMixB - this.lpExhR1);
        this.lpExhR2 += lpAlpha * (this.lpExhR1 - this.lpExhR2);
        const tailDiffR = this.lpExhR2 - this.tailPrevR;
        this.tailPrevR = this.lpExhR2;
        this.tailShelfR += this.tailShelfAlpha * (tailDiffR - this.tailShelfR);
        const exhR = (this.lpExhR2 + this.tailShelfR * (0.42 + openFactor * 0.88)) * (0.90 + openFactor * 0.44);

        // Two-band intake plenum Helmholtz boom + ITB/carb suction bark
        let intakeAudio = 0;
        if (running && st.ignitionOn) {
          const vtecIntake = 1 + this.smoothedVtec * 0.30;
          const carbBonus = st.isCarbureted ? 1.18 : 1.0;
          const boomHz = 175 + rpmNorm * 320 + this.smoothedThrottle * 130;
          const barkHz = 650 + rpmNorm * 1450 + this.smoothedThrottle * 520;
          const intakeBoom = this.intakeBodySvf.process(pink * (0.8 + intakeEnvSum * 0.65), boomHz, 2.4);
          const intakeBark = this.intakeFormant.process(pink * (1 + Math.abs(drvMono) * 0.35), barkHz, 1.9 + st.itbRasp * 2.4);
          const intakeLevel = (0.06 + this.smoothedThrottle * (0.56 + st.itbRasp * 0.30) * st.intakeGain) * (0.34 + 0.86 * rpmNorm) * vtecIntake * carbBonus;
          intakeAudio = (intakeBoom * 0.65 + intakeBark * 0.72) * intakeLevel;
        }

        // Mechanical noise
        this.mechHp = this.mechHpCoeff * (this.mechHp + white - this.prevWhite);
        this.prevWhite = white;
        const mechAudio =
          running
            ? (mechImpulse * (0.4 + 0.6 * white) * 0.30 + this.mechHp * 0.08 * st.mechanicalNoise * (0.28 + rpmNorm) + dieselClatter)
            : 0;

        // ===== NOISE-EXCITED DUAL-SVF TURBO SPOOL + COMPRESSOR INLET SUCTION =====
        let turboAudio = 0;
        const activeSpool = Math.max(this.smoothedSpool, this.turboCoastEnv * 0.68);
        if (st.turboWhistle > 0.04 && activeSpool > 0.03) {
          const coastGlide = this.turboCoastEnv > 0.05 ? this.turboCoastPitch : 1.0;
          const whistleHz = (1450 + activeSpool * 4250 + pink * 38) * turboSizePitch * coastGlide;
          const w1 = this.turboSvf1.process(white * 0.85 + pink * 0.30, whistleHz, 11.5 + activeSpool * 7.5);
          const w2 = this.turboSvf2.process(white * 0.72 + pink * 0.25, whistleHz * 1.018, 10.5 + activeSpool * 6.5);
          // Compressor inlet wideband suction roar (prominent on open cone / velocity stack!)
          const sucHz = (720 + activeSpool * 2450) * turboSizePitch;
          const suction = this.turboSuctionSvf.process(pink * 0.7 + white * 0.5, sucHz, 1.15);
          const sucLevel = Math.max(activeSpool, this.smoothedBoost * 0.52) * (0.32 + 0.68 * this.smoothedThrottle) * st.intakeGain;
          // Minimal shaft harmonic tint (no fake pure-sine whistle!)
          this.turboPhase = (this.turboPhase + 2 * Math.PI * whistleHz * invSr) % (Math.PI * 2);
          const shaftTint = Math.sin(this.turboPhase) * 0.06;
          const spoolEnv = Math.pow(activeSpool, 1.2) * (0.42 + 0.58 * Math.max(this.smoothedThrottle, this.turboCoastEnv));
          turboAudio =
            ((w1 * 0.58 + w2 * 0.42 + shaftTint) * st.turboWhistle * spoolEnv * 0.56) +
            suction * sucLevel * 0.32;
        }
        if (this.turboCoastEnv > 0.002) {
          this.turboCoastEnv *= Math.exp(-3.1 * invSr);
          this.turboCoastPitch = Math.max(0.55, this.turboCoastPitch - 0.38 * invSr);
        }

        // ===== SIGNATURE "TDI EULE" (VNT/VTG Owl Hoot on Straight-Pipe Diesels) =====
        if (isDiesel && st.turboWhistle > 0.28 && activeSpool > 0.04 && openFactor > 0.48) {
          const owlHz = (300 + activeSpool * 440) * Math.max(0.75, turboSizePitch);
          this.dieselOwlPhase = (this.dieselOwlPhase + 2 * Math.PI * owlHz * invSr) % (Math.PI * 2);
          const owlNoise = this.dieselOwlSvf.process(pink * 0.95 + white * 0.28, owlHz, 15.0);
          const owlTone = Math.sin(this.dieselOwlPhase) * 0.55 + Math.sin(this.dieselOwlPhase * 2.0) * 0.12;
          const owlLiftBoost = 0.48 + this.turboCoastEnv * 1.75 + (1 - this.smoothedThrottle) * 0.65;
          const owlLevel = st.turboWhistle * Math.min(1, activeSpool * 1.55) * Math.max(0.2, openFactor - 0.30) * owlLiftBoost * 1.38;
          turboAudio += Math.tanh((owlNoise * 1.28 + owlTone) * owlLevel) * 0.92;
        }

        // Dry rhythmic TDI Hardcut "Popcorn" Limiter
        if (isDiesel && st.dieselPopcornActive && running && st.ignitionOn) {
          this.dieselPopTimer--;
          if (this.dieselPopTimer <= 0) {
            this.popEnvelope = 0.92;
            this.popSubEnv = 1.18;
            this.popDecayRate = 78;
            this.dieselPopTimer = Math.round(sr * (0.068 + Math.abs(white) * 0.012));
          }
        }

        // ===== MULTI-CHARACTER BLOW-OFF VALVE (Recirc / Billet DV / HKS Open / Screamer) =====
        let bovAudio = 0;
        if (this.bovCrackEnv > 0.004) {
          const crackFreq = this.bovMode === 'forged_diverter' ? 3200 : 5400 + this.bovCrackEnv * 2800;
          const crackAir = this.bovSvfHi.process(white, crackFreq, 2.1);
          bovAudio += crackAir * this.bovCrackEnv * 0.95;
          this.bovCrackEnv *= Math.exp(-36 * invSr);
        }
        if (this.bovShimmerEnv > 0.004) {
          const shim = this.bovSvfMid.process(white * 0.75 + pink * 0.35, 3450 + this.bovShimmerEnv * 1550, 7.5);
          bovAudio += shim * this.bovShimmerEnv * 0.68;
          this.bovShimmerEnv *= Math.exp(-15 * invSr);
        }
        if (this.bovJetEnv > 0.004) {
          const jetFreq = Math.max(680, 1050 + Math.min(1.4, this.bovJetEnv) * (this.bovJetPeakFreq - 1050));
          const jetHi = this.bovSvfHi.process(white, jetFreq, 1.35);
          const jetMid = this.bovSvfMid.process(pink * 0.7 + white * 0.35, Math.max(520, jetFreq * 0.52), 1.9);
          const jetBody = this.bovSvfBody.process(pink, 380 + Math.min(1.2, this.bovJetEnv) * 440, 2.5);
          bovAudio += (jetHi * 0.85 + jetMid * 0.52 + jetBody * 0.38) * this.bovJetEnv * (this.bovMode === 'internal_recirc' ? 0.68 : 0.92);
          this.bovJetEnv *= Math.exp(-this.bovJetDecay * invSr);
        }

        // Delayed flutter tail after atmospheric/screamer BOV pressure drops below spring tension
        if (this.bovDelayedFlutterDelay > 0) {
          this.bovDelayedFlutterDelay--;
          if (this.bovDelayedFlutterDelay === 0) {
            this._startFlutterTrain(this.bovDelayedFlutterStrength * 0.78, this.bovDelayedFlutterSize, 0.82);
            this.flutterPulseTotal = Math.min(4, this.flutterPulseTotal);
            this.flutterPulsesLeft = this.flutterPulseTotal;
          }
        }

        // ===== AUTHENTIC 3-FORMANT COMPRESSOR SURGE FLUTTER ("CHU-TU-TU-TU-tu-tu") =====
        if (this.flutterImpactEnv > 0.005) {
          const thud = this.flutCavitySvf.process(pink * 0.9 + white * 0.3, 320 + this.flutterImpactEnv * 180, 3.2);
          bovAudio += thud * this.flutterImpactEnv * 0.88;
          this.flutterImpactEnv *= Math.exp(-62 * invSr);
        }
        if (this.flutterActive) {
          const u = this.flutterSamplePos / this.flutterPulseLen;
          if (u >= 1.0) {
            this.flutterPulseIndex++;
            this.flutterPulsesLeft--;
            this.flutterSamplePos = 0;
            // Exponential deceleration with organic ±6% timing jitter
            const tJitter = 1.0 + white * 0.06;
            this.flutterPulseLen = Math.max(
              Math.round(sr * 0.030),
              Math.round(this.flutterPulseLen * (1.16 + 0.02 * this.flutterPulseIndex) * tJitter)
            );
            this.flutterPitchJitter = 1.0 + white * 0.08;
            if (this.flutterPulsesLeft <= 0) {
              this.flutterActive = false;
            }
          } else {
            // Crisp inter-chop trough (last 24% fades cleanly so every CHU-TU-TU pops!)
            const activeFrac = 0.76;
            const gate = u < activeFrac ? 1.0 : Math.max(0, 1 - (u - activeFrac) / 0.16);
            const uAct = Math.min(1, u / activeFrac);
            const trainAmp = Math.pow(0.79, this.flutterPulseIndex) * this.flutterStrength;
            const attack = 1 - Math.exp(-uAct * 24.0);
            const decay = Math.pow(1 - uAct, 1.48);
            const env = attack * decay * gate * trainAmp;

            // Impeller blade-pass chop roughness (zero pure-sine laser chirp!)
            const impHz = (195 + (1 - this.flutterTurboSize * 0.35) * 140) * this.flutterPitchJitter;
            this.impellerPhase = (this.impellerPhase + 2 * Math.PI * impHz * invSr) % (Math.PI * 2);
            const impellerMod = 0.72 + 0.28 * Math.sin(this.impellerPhase);

            const excite = (white * 0.80 + pink * 0.72) * impellerMod;
            const idx = this.flutterPulseIndex;

            // Formant 1: Hollow intake-duct "TU / CHU" cavity body
            const cavStart = Math.max(280, (640 - this.flutterTurboSize * 115 - idx * 36) * this.flutterPitchJitter);
            const cavHz = cavStart * (1 - 0.38 * uAct);
            const fCavity = this.flutCavitySvf.process(excite, cavHz, 4.4);

            // Formant 2: Compressor housing reverse-flow "CH" blade-stall mid-resonance
            const bladeStart = Math.max(580, (1920 - this.flutterTurboSize * 320 - idx * 125) * this.flutterPitchJitter);
            const bladeHz = bladeStart * (1 - 0.42 * uAct);
            const fBlade = this.flutBladeSvf.process(excite, bladeHz, 6.8);

            // Formant 3: Open-filter air shear edge (decays fast in first 35% of each chop)
            const edgeEnv = uAct < 0.38 ? (1 - uAct / 0.38) : 0;
            const edgeHz = Math.max(1800, 4400 - idx * 240);
            const fEdge = this.flutEdgeSvf.process(white, edgeHz, 1.6) * edgeEnv * Math.max(0.45, st.intakeGain);

            const chopSig = Math.tanh(fCavity * 2.55 + fBlade * 2.35 + fEdge * 1.15);
            bovAudio += chopSig * env * 1.72;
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

        // External Wastegate Screamer Pipe (raw exhaust pulse + hot-gas rush)
        let screamerAudio = 0;
        if (st.screamerPipe > 0.1 && st.wastegateOpen > 0.05 && firingActive) {
          const rawScream = white * 0.68 + drvMono * 0.78;
          const filteredScream = this.screamerSvf.process(rawScream, 1180 + rpmNorm * 1450, 2.3);
          screamerAudio = (filteredScream * 0.86 + rawScream * 0.32) * st.screamerPipe * st.wastegateOpen * 0.46;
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
        const targetWind =
          st.driveMode && speedKmh > 22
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

        const centerBus =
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

        if (hasStereo) {
          const bankWidth = isBoxer ? 0.42 : isCrossplaneV8 ? 0.34 : isDualBank ? 0.28 : 0.12;
          const exhMixL = exhL * (0.5 + bankWidth * 0.5) + exhR * (0.5 - bankWidth * 0.5);
          const exhMixR = exhR * (0.5 + bankWidth * 0.5) + exhL * (0.5 - bankWidth * 0.5);

          // Stereo early-reflection Haas decorrelator for natural acoustic space
          const rHaas = (this.stereoIdx - stereoHaasDelay + this.stereoBufLen) & 255;
          const haasTap = this.stereoBuf[rHaas];
          this.stereoBuf[this.stereoIdx] = centerBus + (exhMixL - exhMixR) * 0.25;
          this.stereoIdx = (this.stereoIdx + 1) & 255;

          const rawL = exhMixL + centerBus + haasTap * 0.06;
          const rawR = exhMixR + centerBus - haasTap * 0.06;

          const dcL = rawL - this.dcPrevXL + this.dcBlockCoeff * this.dcPrevYL;
          this.dcPrevXL = rawL;
          this.dcPrevYL = dcL;

          const dcR = rawR - this.dcPrevXR + this.dcBlockCoeff * this.dcPrevYR;
          this.dcPrevXR = rawR;
          this.dcPrevYR = dcR;

          const outL = Math.tanh(dcL * 0.76) * gain;
          const outR = Math.tanh(dcR * 0.76) * gain;
          output[i] = outL;
          rightOutput[i] = outR;

          this.scopeDecim++;
          if (this.scopeDecim >= 16) {
            this.scopeDecim = 0;
            this.scopeBuffer[this.scopeIdx] = (outL + outR) * 0.5;
            this.scopeIdx = (this.scopeIdx + 1) & 127;
          }
        } else {
          const rawM = (exhL + exhR) * 0.5 + centerBus;
          const dcM = rawM - this.dcPrevXL + this.dcBlockCoeff * this.dcPrevYL;
          this.dcPrevXL = rawM;
          this.dcPrevYL = dcM;

          const outM = Math.tanh(dcM * 0.76) * gain;
          output[i] = outM;

          this.scopeDecim++;
          if (this.scopeDecim >= 16) {
            this.scopeDecim = 0;
            this.scopeBuffer[this.scopeIdx] = outM;
            this.scopeIdx = (this.scopeIdx + 1) & 127;
          }
        }
      }
    }
  }

  root.EngineAudioDSP = EngineAudioDSP;
})(typeof globalThis !== 'undefined' ? globalThis : self);
