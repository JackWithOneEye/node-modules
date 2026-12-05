import { DeepFryer2 } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const PARAMETERS = /** @type {const} */ ([
  { name: 'dryWetMix', defaultValue: 1.0, minValue: 0.0, maxValue: 1.0, automationRate: 'k-rate' },
  // per channel
  { name: 'kbps', defaultValue: 32, minValue: 8, maxValue: 320, automationRate: 'k-rate' },
  // index into 64, 128, 192, 256, 384, 576, 768, 1024, 1536, 2048
  { name: 'hopSize', defaultValue: 5, minValue: 0, maxValue: 9, automationRate: 'k-rate' },
]);

/** @extends {WasmProcessorBase<DeepFryer2>} */
class DeepFryer2Processor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #input = this.audioBuffer((w) => w.input_buffer_ptr(), 2);
  #output = this.audioBuffer((w) => w.output_buffer_ptr(), 2);

  constructor() {
    super(new DeepFryer2(RENDER_QUANTUM_FRAMES, sampleRate, 2), { checkMemoryAfterReset: true });
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList @param {import('./types').ParamValues<typeof PARAMETERS>} p */
  process(inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#input.setStereoUpmix(inputList[0]);
    this.wasm.process(p.dryWetMix[0], p.kbps[0], Math.round(p.hopSize[0]));
    this.#output.copyStereoTo(outputList[0]);
    return true;
  }
}

registerProcessor('deep-fryer-2', DeepFryer2Processor);
