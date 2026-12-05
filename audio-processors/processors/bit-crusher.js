import { BitCrusher } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const PARAMETERS = /** @type {const} */ ([
  { name: 'bits', defaultValue: 32.0, minValue: 1.0, maxValue: 32.0, automationRate: 'k-rate' },
]);

/** @extends {WasmProcessorBase<BitCrusher>} */
class BitCrusherProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #input = this.audioBuffer((w) => w.input_buffer_ptr(), 2);
  #output = this.audioBuffer((w) => w.output_buffer_ptr(), 2);

  constructor() {
    super(new BitCrusher(RENDER_QUANTUM_FRAMES, sampleRate, 2));
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList @param {import('./types').ParamValues<typeof PARAMETERS>} p */
  process(inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#input.setStereoUpmix(inputList[0]);
    this.wasm.process(p.bits[0]);
    this.#output.copyStereoTo(outputList[0]);
    return true;
  }
}

registerProcessor('bit-crusher', BitCrusherProcessor);
