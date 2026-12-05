import { Phaser } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const PARAMETERS = /** @type {const} */ ([
  { name: 'modulation', defaultValue: 0.0, minValue: -1.0, maxValue: 1.0, automationRate: 'a-rate' },
  { name: 'depth', defaultValue: 0.5, minValue: 0.0, maxValue: 1.0, automationRate: 'a-rate' },
  { name: 'intensity', defaultValue: 0.0, minValue: 0.0, maxValue: 1.0, automationRate: 'a-rate' },
  { name: 'stages', defaultValue: 4, minValue: 1, maxValue: 6, automationRate: 'k-rate' },
  { name: 'modulationMapping', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
]);

/** @extends {WasmProcessorBase<Phaser>} */
class PhaserProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #input = this.audioBuffer((w) => w.input_buffer_ptr(), 2);
  #output = this.audioBuffer((w) => w.output_buffer_ptr(), 2);
  #modulation = this.paramBuffer((w) => w.modulation_buffer_ptr());
  #depth = this.paramBuffer((w) => w.depth_buffer_ptr());
  #intensity = this.paramBuffer((w) => w.intensity_buffer_ptr());

  constructor() {
    super(new Phaser(RENDER_QUANTUM_FRAMES, sampleRate, 2));
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList @param {import('./types').ParamValues<typeof PARAMETERS>} p */
  process(inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();
    this.#input.setStereoUpmix(inputList[0]);
    this.#modulation.setData(p.modulation);
    this.#depth.setData(p.depth);
    this.#intensity.setData(p.intensity);
    this.wasm.process(p.stages[0], p.modulationMapping[0]);
    this.#output.copyStereoTo(outputList[0]);
    return true;
  }
}

registerProcessor('phaser', PhaserProcessor);
