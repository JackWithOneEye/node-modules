import { Decimator } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const PARAMETERS = /** @type {const} */ ([
  { name: 'reduction', defaultValue: 1, minValue: 0.001, maxValue: 1, automationRate: 'k-rate' },
  { name: 'stereoShift', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
]);

/** @extends {WasmProcessorBase<Decimator>} */
class DecimatorProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #input = this.audioBuffer((w) => w.input_buffer_ptr(), 2);
  #output = this.audioBuffer((w) => w.output_buffer_ptr(), 2);

  constructor() {
    super(new Decimator(RENDER_QUANTUM_FRAMES, sampleRate, 2));
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList @param {import('./types').ParamValues<typeof PARAMETERS>} p */
  process(inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#input.setStereoUpmix(inputList[0]);
    this.wasm.process(p.reduction[0], p.stereoShift[0]);
    this.#output.copyStereoTo(outputList[0]);
    return true;
  }
}

registerProcessor('decimator', DecimatorProcessor);
