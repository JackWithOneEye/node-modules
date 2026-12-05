import { FMOscillator } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const PARAMETERS = /** @type {const} */ ([
  { name: 'frequency', defaultValue: 0.0, minValue: 0.0, maxValue: 4186.009 },
  { name: 'pitchShift', defaultValue: 0, minValue: -24, maxValue: 24, automationRate: 'k-rate' },
  { name: 'phaseShift', defaultValue: 0, minValue: 0, maxValue: 1 },
]);

/** @extends {WasmProcessorBase<FMOscillator>} */
class FMOscillatorProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #frequency = this.paramBuffer((w) => w.frequency_buffer_ptr());
  #phaseShift = this.paramBuffer((w) => w.phase_shift_buffer_ptr());
  #output = this.audioBuffer((w) => w.output_buffer_ptr(), 2);

  constructor() {
    super(new FMOscillator(RENDER_QUANTUM_FRAMES, sampleRate, 2));
  }

  /** @param {Float32Array[][]} _inputList @param {Float32Array[][]} outputList @param {import('./types').ParamValues<typeof PARAMETERS>} p */
  process(_inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#frequency.setData(p.frequency);
    this.#phaseShift.setData(p.phaseShift);
    this.wasm.process(p.pitchShift[0]);
    this.#output.copyStereoTo(outputList[0]);
    return true;
  }
}

registerProcessor('fm-oscillator', FMOscillatorProcessor);
