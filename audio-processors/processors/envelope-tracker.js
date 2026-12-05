import { EnvelopeTracker } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const PARAMETERS = /** @type {const} */ ([
  { name: 'sensitivity', defaultValue: 1.0, minValue: 0.25, maxValue: 5.0, automationRate: 'k-rate' },
  { name: 'threshold', defaultValue: -60.0, minValue: -60.0, maxValue: 0.0, automationRate: 'k-rate' },
]);

/** @extends {WasmProcessorBase<EnvelopeTracker>} */
class EnvelopeTrackerProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #input = this.audioBuffer((w) => w.input_buffer_ptr());
  #modOut = this.audioBuffer((w) => w.modulation_output_buffer_ptr());
  #trigOut = this.audioBuffer((w) => w.trigger_output_buffer_ptr());

  constructor() {
    super(new EnvelopeTracker(RENDER_QUANTUM_FRAMES, sampleRate));
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList @param {import('./types').ParamValues<typeof PARAMETERS>} p */
  process(inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#input.setChannelData(inputList[0][0], 0);
    this.wasm.process(p.sensitivity[0], p.threshold[0]);
    outputList[0][0].set(this.#modOut.getChannelData(0));
    outputList[1][0].set(this.#trigOut.getChannelData(0));
    return true;
  }
}

registerProcessor('envelope-tracker', EnvelopeTrackerProcessor);
