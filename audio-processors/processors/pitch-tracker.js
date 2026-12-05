import { PitchTracker } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const PARAMETERS = /** @type {const} */ ([
  { name: 'harmonicThreshold', defaultValue: 0.1, minValue: 0.01, maxValue: 1.0, automationRate: 'k-rate' },
]);

/** @extends {WasmProcessorBase<PitchTracker>} */
class PitchTrackerProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #input = this.audioBuffer((w) => w.input_buffer_ptr());
  #output = this.audioBuffer((w) => w.output_buffer_ptr());

  /** @param {AudioWorkletNodeOptions} options */
  constructor(options) {
    const { windowSizeSamples } = options.processorOptions;
    if (typeof windowSizeSamples !== 'number') {
      throw new Error('PitchTracker requires windowSizeSamples parameter in processorOptions');
    }
    super(new PitchTracker(RENDER_QUANTUM_FRAMES, sampleRate, windowSizeSamples));
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList @param {import('./types').ParamValues<typeof PARAMETERS>} p */
  process(inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#input.setChannelData(inputList[0][0], 0);
    this.wasm.process(p.harmonicThreshold[0]);
    // PitchTracker::process can grow WASM memory during FFT/YIN work
    cachedF32Memory.ensureValid();
    outputList[0][0].set(this.#output.getChannelData(0));
    return true;
  }
}

registerProcessor('pitch-tracker', PitchTrackerProcessor);
