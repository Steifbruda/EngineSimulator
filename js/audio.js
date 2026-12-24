(function (global) {
  'use strict';

  const EngineSim = (global.EngineSim = global.EngineSim || {});

  class EngineAudio {
    constructor() {
      this.ctx = null;
      this.workletNode = null;
      this.scriptNode = null;
      this.dspFallback = null;
      this.gainNode = null;
      this.volume = 0.65;
      this.muted = false;
      this.ready = false;
      this.mode = 'none'; // 'worklet' | 'script'
      this.scopeSamples = new Float32Array(128);
      this._initPromise = null;
    }

    async init() {
      if (this.ready) {
        if (this.ctx && this.ctx.state === 'suspended') {
          await this.ctx.resume();
        }
        return;
      }
      if (this._initPromise) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return this._initPromise;
      }

      this._initPromise = this._doInit();
      return this._initPromise;
    }

    resumeSync() {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    async _doInit() {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      // Trigger resume synchronously within the user gesture before any await
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = this.muted ? 0 : 1.0;
      this.gainNode.connect(this.ctx.destination);

      const canWorklet =
        Boolean(this.ctx.audioWorklet) &&
        global.location &&
        global.location.protocol !== 'file:';

      if (canWorklet) {
        try {
          await this.ctx.audioWorklet.addModule('js/audio-dsp.js?v=20261224aq');
          await this.ctx.audioWorklet.addModule('js/audio-worklet.js?v=20261224aq');
          this.workletNode = new AudioWorkletNode(this.ctx, 'engine-audio-processor', {
            numberOfInputs: 0,
            numberOfOutputs: 1,
            outputChannelCount: [2]
          });
          this.workletNode.port.onmessage = (event) => {
            if (event.data && event.data.type === 'scope') {
              this.scopeSamples.set(event.data.samples);
            }
          };
          this.workletNode.port.postMessage({ type: 'gain', value: this.muted ? 0 : this.volume });
          this.workletNode.connect(this.gainNode);
          this.mode = 'worklet';
          this.ready = true;
          if (this.ctx.state === 'suspended') {
            await this.ctx.resume();
          }
          return;
        } catch (_err) {
          // Fall back seamlessly to ScriptProcessorNode
        }
      }

      this._setupScriptFallback();
      this.ready = true;
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
    }

    _setupScriptFallback() {
      const DSP = global.EngineAudioDSP;
      this.dspFallback = new DSP(this.ctx.sampleRate);
      this.scriptNode = this.ctx.createScriptProcessor(1024, 0, 2);
      this.scriptNode.onaudioprocess = (event) => {
        const left = event.outputBuffer.getChannelData(0);
        const right = event.outputBuffer.getChannelData(1);
        this.dspFallback.processBlock(left, this.muted ? 0 : this.volume);
        right.set(left);
        this.scopeSamples.set(this.dspFallback.scopeBuffer);
      };
      this.scriptNode.connect(this.gainNode);
      this.mode = 'script';
    }

    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, val));
      if (this.workletNode) {
        this.workletNode.port.postMessage({ type: 'gain', value: this.muted ? 0 : this.volume });
      }
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      if (this.gainNode && this.ctx) {
        this.gainNode.gain.setTargetAtTime(this.muted ? 0 : 1.0, this.ctx.currentTime, 0.02);
      }
      if (this.workletNode) {
        this.workletNode.port.postMessage({ type: 'gain', value: this.muted ? 0 : this.volume });
      }
    }

    syncFromPhysics(physics) {
      if (!this.ready) return;
      const p = physics.preset;
      const hw = physics.hw;
      const rPortId = hw.rotaryPortId || 'rport_stock';
      const ecuPortStyle = physics.ecu && physics.ecu.rotary ? physics.ecu.rotary.portStyle : 'stock';
      const hwBrap =
        rPortId === 'rport_peripheral' || rPortId === 'rport_full_bridge'
          ? 1.0
          : rPortId === 'rport_half_bridge'
          ? 0.85
          : rPortId === 'rport_street'
          ? 0.5
          : 0.2;
      const ecuBrap = ecuPortStyle === 'bridge' ? 1.0 : ecuPortStyle === 'street' ? 0.55 : 0.15;
      const rotaryBrap = p.type === 'rotary' ? Math.max(hwBrap, ecuBrap) : 0;

      const payload = {
        rpm: physics.rpm,
        timeScale: physics.timeScale || 1.0,
        throttle: physics.effectiveThrottle,
        ignitionOn: physics.ignitionOn && physics.fuelEnabled,
        starterActive: physics.starterActive,
        limiterCut: physics.limiterCutActive || physics.launchCutActive || physics.shiftCutActive,
        turboSpool: physics.turboSpool,
        bovPulse: physics.bovPulse,
        backfirePulse: physics.backfirePulse,
        wastegateOpen: physics.wastegateOpen,
        screamerPipe: hw.screamerPipe || 0,
        compressorFlutter: hw.compressorFlutter || 0,
        superWhine: hw.superWhine || 0,
        intakeGain: hw.intakeGain || 0.5,
        itbRasp: hw.itbRasp || 0,
        knockLevel: physics.knockLevel || 0,
        gearWhine: hw.transmission ? hw.transmission.gearWhine : 0,
        vehicleSpeedKmh: physics.vehicleSpeedKmh || 0,
        inGear: physics.gear > 0 && !physics.shiftState.active,
        redlineRpm: physics.ecu.revLimiterRpm,
        exhaustOpenness: hw.exhaustOpenness,
        crackleIntensity: physics.ecu.overrun && physics.ecu.overrun.enabled ? physics.ecu.overrun.crackleIntensity : 0,
        cylinders: p.cylinders,
        cycleDeg: physics.getCycleDegrees(),
        firingOffsetsDeg: p.firingOffsetsDeg,
        bankIndices: p.bankIndices,
        bankPhaseOffsetMs: p.bankPhaseOffsetMs,
        isRotary: p.type === 'rotary',
        rotaryBrap,
        isTwoStroke: Boolean(p.isTwoStroke),
        isDiesel: p.fuelType === 'diesel',
        exhaustResonanceHz: p.soundProfile.exhaustResonanceHz,
        bassGain: hw.exhaustBass,
        rasp: hw.exhaustRasp,
        mechanicalNoise: p.soundProfile.mechanicalNoise + (hw.mechNoiseBonus || 0),
        turboWhistle: hw.turboWhistle || 0
      };

      if (this.mode === 'worklet' && this.workletNode) {
        this.workletNode.port.postMessage({ type: 'params', payload });
      } else if (this.mode === 'script' && this.dspFallback) {
        this.dspFallback.updateParams(payload);
      }
    }
  }

  EngineSim.EngineAudio = EngineAudio;
})(window);
