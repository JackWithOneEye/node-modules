import { ADSR } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const PARAMETERS = /** @type {const} */ ([
  { name: 'attack', defaultValue: 0.01, minValue: 0.0, maxValue: 2.0, automationRate: 'k-rate' },
  { name: 'decay', defaultValue: 0.0, minValue: 0.0, maxValue: 2.0, automationRate: 'k-rate' },
  { name: 'sustain', defaultValue: 1.0, minValue: 0.0, maxValue: 1.0, automationRate: 'k-rate' },
  { name: 'release', defaultValue: 0.1, minValue: 0.001, maxValue: 2.0, automationRate: 'k-rate' },
]);

/** @extends {WasmProcessorBase<ADSR>} */
class ADSRProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #trigger = this.audioBuffer((w) => w.trigger_input_buffer_ptr());
  #retrigger = this.audioBuffer((w) => w.retrigger_input_buffer_ptr());
  #output = this.audioBuffer((w) => w.output_buffer_ptr());

  constructor() {
    super(new ADSR(RENDER_QUANTUM_FRAMES, sampleRate));
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList @param {import('./types').ParamValues<typeof PARAMETERS>} p */
  process(inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#trigger.setChannelData(inputList[0][0], 0);
    this.#retrigger.setChannelData(inputList[1][0], 0);
    this.wasm.process(p.attack[0], p.decay[0], p.sustain[0], p.release[0]);
    outputList[0][0].set(this.#output.getChannelData(0));
    return true;
  }
}

registerProcessor('adsr', ADSRProcessor);
