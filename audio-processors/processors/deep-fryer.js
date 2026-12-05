import { DeepFryer } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const PARAMETERS = /** @type {const} */ ([
  { name: 'dryWetMix', defaultValue: 1.0, minValue: 0.0, maxValue: 1.0, automationRate: 'k-rate' },
  { name: 'magnitude', defaultValue: 10, minValue: 2, maxValue: 11, automationRate: 'k-rate' },
  { name: 'overlap', defaultValue: 0.5, minValue: 0.0, maxValue: 0.5, automationRate: 'k-rate' },
  { name: 'generations', defaultValue: 1, minValue: 1, maxValue: 10, automationRate: 'k-rate' },
  { name: 'ampBits', defaultValue: 32, minValue: 1, maxValue: 32, automationRate: 'k-rate' },
  { name: 'phaseBits', defaultValue: 32, minValue: 1, maxValue: 32, automationRate: 'k-rate' },
  { name: 'sigBits', defaultValue: 32, minValue: 1, maxValue: 32, automationRate: 'k-rate' },
]);

/** @extends {WasmProcessorBase<DeepFryer>} */
class DeepFryerProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #input = this.audioBuffer((w) => w.input_buffer_ptr(), 2);
  #output = this.audioBuffer((w) => w.output_buffer_ptr(), 2);

  constructor() {
    super(new DeepFryer(RENDER_QUANTUM_FRAMES, sampleRate, 2));
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList @param {import('./types').ParamValues<typeof PARAMETERS>} p */
  process(inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#input.setStereoUpmix(inputList[0]);
    this.wasm.process(
      p.dryWetMix[0],
      p.magnitude[0],
      p.overlap[0],
      p.generations[0],
      p.ampBits[0],
      p.phaseBits[0],
      p.sigBits[0],
    );
    this.#output.copyStereoTo(outputList[0]);
    return true;
  }
}

registerProcessor('deep-fryer', DeepFryerProcessor);
