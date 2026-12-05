import { MultiFilter } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const PARAMETERS = /** @type {const} */ ([
  { name: 'cutoff', defaultValue: 1000.0, minValue: 20.0, maxValue: 20480.0, automationRate: 'a-rate' },
  { name: 'q', defaultValue: 0.707, minValue: 0.707, maxValue: 20.0, automationRate: 'a-rate' },
]);

/** @extends {WasmProcessorBase<MultiFilter>} */
class MultiFilterProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #input = this.audioBuffer((w) => w.input_buffer_ptr(), 2);
  #bpfOut = this.audioBuffer((w) => w.bpf_out_buffer_ptr(), 2);
  #bsfOut = this.audioBuffer((w) => w.bsf_out_buffer_ptr(), 2);
  #hpfOut = this.audioBuffer((w) => w.hpf_out_buffer_ptr(), 2);
  #lpfOut = this.audioBuffer((w) => w.lpf_out_buffer_ptr(), 2);
  #cutoff = this.paramBuffer((w) => w.f_c_buffer_ptr());
  #q = this.paramBuffer((w) => w.q_buffer_ptr());

  constructor() {
    super(new MultiFilter(RENDER_QUANTUM_FRAMES, sampleRate, 2));
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList @param {import('./types').ParamValues<typeof PARAMETERS>} p */
  process(inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#input.setStereoUpmix(inputList[0]);
    this.#cutoff.setData(p.cutoff);
    this.#q.setData(p.q);
    this.wasm.process();
    this.#bpfOut.copyStereoTo(outputList[0]);
    this.#bsfOut.copyStereoTo(outputList[1]);
    this.#hpfOut.copyStereoTo(outputList[2]);
    this.#lpfOut.copyStereoTo(outputList[3]);
    return true;
  }
}

registerProcessor('multi-filter', MultiFilterProcessor);
