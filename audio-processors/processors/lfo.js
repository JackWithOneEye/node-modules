import { LFO, LFOPolarity, LFOWaveform } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const PARAMETERS = /** @type {const} */ ([
  { name: 'frequency', defaultValue: 0.1, minValue: 0.1, maxValue: 20, automationRate: 'k-rate' },
  { name: 'phase', defaultValue: 0, minValue: 0, maxValue: 1 },
  { name: 'polarity', defaultValue: LFOPolarity.Bipolar, minValue: LFOPolarity.Bipolar, maxValue: LFOPolarity.Unipolar, automationRate: 'k-rate' },
  { name: 'waveform', defaultValue: LFOWaveform.Sine, minValue: LFOWaveform.Sine, maxValue: LFOWaveform.RSH, automationRate: 'k-rate' },
]);

/** @extends {WasmProcessorBase<LFO>} */
class LFOProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #phase = this.paramBuffer((w) => w.phase_shift_buffer_ptr());
  #output = this.audioBuffer((w) => w.output_buffer_ptr());

  constructor() {
    super(new LFO(RENDER_QUANTUM_FRAMES, sampleRate));
  }

  /** @param {Float32Array[][]} _inputList @param {Float32Array[][]} outputList @param {import('./types').ParamValues<typeof PARAMETERS>} p */
  process(_inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#phase.setData(p.phase);
    this.wasm.process(p.frequency[0], p.polarity[0], p.waveform[0]);
    outputList[0][0].set(this.#output.getChannelData(0));
    return true;
  }
}

registerProcessor('lfo', LFOProcessor);
