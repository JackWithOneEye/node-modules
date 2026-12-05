import { EnvelopeGenerator } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const PARAMETERS = /** @type {const} */ ([
  { name: 'attack', defaultValue: 1.0, minValue: 0.0, maxValue: 5000.0, automationRate: 'k-rate' },
  { name: 'decay', defaultValue: 1.0, minValue: 0.0, maxValue: 5000.0, automationRate: 'k-rate' },
  { name: 'sustain', defaultValue: 1.0, minValue: 0.0, maxValue: 1.0, automationRate: 'k-rate' },
  { name: 'release', defaultValue: 1.0, minValue: 0.0, maxValue: 5000.0, automationRate: 'k-rate' },
  { name: 'applyVelocity', defaultValue: 0.0, minValue: 0.0, maxValue: 1.0, automationRate: 'k-rate' },
]);

/** @extends {WasmProcessorBase<EnvelopeGenerator>} */
class EnvelopeGeneratorProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #trigger = this.audioBuffer((w) => w.trigger_input_buffer_ptr());
  #retrigger = this.audioBuffer((w) => w.retrigger_input_buffer_ptr());
  #velocity = this.audioBuffer((w) => w.velocity_input_buffer_ptr());
  #output = this.audioBuffer((w) => w.output_buffer_ptr());

  constructor() {
    super(new EnvelopeGenerator(RENDER_QUANTUM_FRAMES, sampleRate));
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList @param {import('./types').ParamValues<typeof PARAMETERS>} p */
  process(inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#trigger.setChannelData(inputList[0][0], 0);
    this.#retrigger.setChannelData(inputList[1][0], 0);
    this.#velocity.setChannelData(inputList[2][0], 0);
    this.wasm.process(p.attack[0], p.decay[0], p.sustain[0], p.release[0], p.applyVelocity[0] > 0.5);
    outputList[0][0].set(this.#output.getChannelData(0));
    return true;
  }
}

registerProcessor('envelope-generator', EnvelopeGeneratorProcessor);
