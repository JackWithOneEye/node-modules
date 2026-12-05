import { Distortion } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

// ranges and defaults follow the yaGRUd plugin (except wh, whose plugin default of 0.01 is near-silent)
const PARAMETERS = /** @type {const} */ ([
  { name: 'inputGain', defaultValue: 0.0, minValue: -40.0, maxValue: 40.0, automationRate: 'k-rate' },
  { name: 'wf', defaultValue: 2.0, minValue: 0.0, maxValue: 10.0, automationRate: 'k-rate' },
  { name: 'wh', defaultValue: 1.0, minValue: 0.01, maxValue: 5.0, automationRate: 'k-rate' },
  { name: 'uf', defaultValue: 0.0, minValue: 0.0, maxValue: 6.0, automationRate: 'k-rate' },
  { name: 'uh', defaultValue: 0.0, minValue: 0.0, maxValue: 4.0, automationRate: 'k-rate' },
  { name: 'bf', defaultValue: 0.0, minValue: -2.0, maxValue: 5.0, automationRate: 'k-rate' },
  { name: 'outputGain', defaultValue: 0.0, minValue: -60.0, maxValue: 20.0, automationRate: 'k-rate' },
  { name: 'dcFilter', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
]);

/** @extends {WasmProcessorBase<Distortion>} */
class DistortionProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #input = this.audioBuffer((w) => w.input_buffer_ptr(), 2);
  #output = this.audioBuffer((w) => w.output_buffer_ptr(), 2);

  constructor() {
    super(new Distortion(RENDER_QUANTUM_FRAMES, sampleRate, 2));
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList @param {import('./types').ParamValues<typeof PARAMETERS>} p */
  process(inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#input.setStereoUpmix(inputList[0]);
    this.wasm.process(
      p.inputGain[0],
      p.wf[0],
      p.wh[0],
      p.uf[0],
      p.uh[0],
      p.bf[0],
      p.outputGain[0],
      p.dcFilter[0] >= 0.5,
    );
    this.#output.copyStereoTo(outputList[0]);
    return true;
  }
}

registerProcessor('distortion', DistortionProcessor);
