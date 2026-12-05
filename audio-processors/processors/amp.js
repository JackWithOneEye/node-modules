import { Amp } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const PARAMETERS = /** @type {const} */ ([
  { name: 'gain', defaultValue: 0.0, minValue: -20.0, maxValue: 40.0, automationRate: 'k-rate' },
  { name: 'bass', defaultValue: 0.0, minValue: -12.0, maxValue: 12.0, automationRate: 'k-rate' },
  { name: 'mid', defaultValue: 0.0, minValue: -12.0, maxValue: 12.0, automationRate: 'k-rate' },
  { name: 'treble', defaultValue: 0.0, minValue: -12.0, maxValue: 12.0, automationRate: 'k-rate' },
  { name: 'bright', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
  { name: 'master', defaultValue: 0.0, minValue: -60.0, maxValue: 12.0, automationRate: 'k-rate' },
]);

/** @extends {WasmProcessorBase<Amp>} */
class AmpProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #input = this.audioBuffer((w) => w.input_buffer_ptr(), 2);
  #output = this.audioBuffer((w) => w.output_buffer_ptr(), 2);

  constructor() {
    super(new Amp(RENDER_QUANTUM_FRAMES, sampleRate, 2));
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList @param {import('./types').ParamValues<typeof PARAMETERS>} p */
  process(inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#input.setStereoUpmix(inputList[0]);
    this.wasm.process(p.gain[0], p.bass[0], p.mid[0], p.treble[0], p.bright[0] >= 0.5, p.master[0]);
    this.#output.copyStereoTo(outputList[0]);
    return true;
  }
}

registerProcessor('amp', AmpProcessor);
