import { Multiplier } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

/** @extends {WasmProcessorBase<Multiplier>} */
class MultiplierProcessor extends WasmProcessorBase {
  #input1 = this.audioBuffer((w) => w.input_1_buffer_ptr(), 2);
  #input2 = this.audioBuffer((w) => w.input_2_buffer_ptr(), 2);
  #output = this.audioBuffer((w) => w.output_buffer_ptr(), 2);

  constructor() {
    super(new Multiplier(RENDER_QUANTUM_FRAMES, 2));
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList */
  process(inputList, outputList) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#input1.setStereoUpmix(inputList[0]);
    this.#input2.setStereoUpmix(inputList[1]);
    this.wasm.process();
    this.#output.copyStereoTo(outputList[0]);
    return true;
  }
}

registerProcessor('multiplier', MultiplierProcessor);
