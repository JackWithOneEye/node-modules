import { Graindr } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const PARAMETERS = /** @type {const} */ ([
  { name: 'dryWetMix', defaultValue: 0.0, minValue: 0.0, maxValue: 1.0, automationRate: 'k-rate' },
  { name: 'grainSizeMs', defaultValue: 50.0, minValue: 1.0, maxValue: 1000.0 },
  { name: 'pitchShift', defaultValue: 0, minValue: -12, maxValue: 12, automationRate: 'k-rate' },
  { name: 'fineTune', defaultValue: 0, minValue: -100, maxValue: 100, automationRate: 'k-rate' },
  { name: 'texture', defaultValue: 0.5, minValue: 0.0, maxValue: 1.0 },
  { name: 'stretch', defaultValue: 1, minValue: 1, maxValue: 4, automationRate: 'k-rate' },
  { name: 'shimmer', defaultValue: 0, minValue: 0.0, maxValue: 1.0 },
  { name: 'feedback', defaultValue: 0, minValue: 0.0, maxValue: 1.0 },
  { name: 'hiCut', defaultValue: 22000.0, minValue: 20.0, maxValue: 22000.0 },
  { name: 'playbackDirection', defaultValue: 0, minValue: 0, maxValue: 2, automationRate: 'k-rate' },
  { name: 'toneType', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
]);

/** @extends {WasmProcessorBase<Graindr>} */
class GraindrProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #input = this.audioBuffer((w) => w.input_buffer_ptr(), 2);
  #output = this.audioBuffer((w) => w.output_buffer_ptr(), 2);
  #feedback = this.paramBuffer((w) => w.feedback_buffer_ptr());
  #grainSizeMs = this.paramBuffer((w) => w.grain_size_ms_buffer_ptr());
  #hiCut = this.paramBuffer((w) => w.hi_cut_freq_buffer_ptr());
  #shimmer = this.paramBuffer((w) => w.shimmer_buffer_ptr());
  #texture = this.paramBuffer((w) => w.texture_buffer_ptr());

  constructor() {
    super(new Graindr(RENDER_QUANTUM_FRAMES, sampleRate, 2));
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList @param {import('./types').ParamValues<typeof PARAMETERS>} p */
  process(inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#input.setStereoUpmix(inputList[0]);
    this.#feedback.setData(p.feedback);
    this.#grainSizeMs.setData(p.grainSizeMs);
    this.#hiCut.setData(p.hiCut);
    this.#shimmer.setData(p.shimmer);
    this.#texture.setData(p.texture);
    this.wasm.process(
      p.dryWetMix[0],
      Math.round(p.pitchShift[0]),
      Math.round(p.fineTune[0]),
      Math.round(p.stretch[0]),
      p.playbackDirection[0],
      p.toneType[0],
    );
    this.#output.copyStereoTo(outputList[0]);
    return true;
  }
}

registerProcessor('graindr', GraindrProcessor);
