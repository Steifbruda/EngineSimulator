'use strict';

class EngineAudioWorkletProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    const DSP = globalThis.EngineAudioDSP;
    this.dsp = new DSP(sampleRate);
    this.gain = 0.65;
    this.frameCounter = 0;

    this.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === 'params') {
        this.dsp.updateParams(msg.payload);
      } else if (msg.type === 'gain') {
        this.gain = msg.value;
      }
    };
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || !output[0]) return true;

    const left = output[0];
    const right = output.length >= 2 ? output[1] : null;
    this.dsp.processBlock(left, this.gain, right);

    // Copy mono mix to any additional channels beyond stereo
    for (let ch = 2; ch < output.length; ch++) {
      output[ch].set(left);
    }

    this.frameCounter++;
    if (this.frameCounter >= 8) {
      this.frameCounter = 0;
      this.port.postMessage({
        type: 'scope',
        samples: this.dsp.getOrderedScope()
      });
    }

    return true;
  }
}

registerProcessor('engine-audio-processor', EngineAudioWorkletProcessor);
