import { Sequencer } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const VALUES_BUFFER_LEN = 32;

const VALUE_KEYS = /** @type {const} */ ([
  'value0', 'value1', 'value2', 'value3', 'value4', 'value5', 'value6', 'value7',
  'value8', 'value9', 'value10', 'value11', 'value12', 'value13', 'value14', 'value15',
]);

/** @typedef {'gateThreshold' | 'numSteps' | typeof VALUE_KEYS[number]} SequencerParamName */

/** @type {readonly import('./types').ParamDescriptor<SequencerParamName>[]} */
const PARAMETERS = [
  { name: 'gateThreshold', defaultValue: 0, minValue: -1, maxValue: 1, automationRate: 'k-rate' },
  { name: 'numSteps', defaultValue: 4, minValue: 1, maxValue: 16, automationRate: 'k-rate' },
  ...VALUE_KEYS.map((name) => ({ name, defaultValue: 0, automationRate: /** @type {const} */ ('k-rate') })),
];

/** @extends {WasmProcessorBase<Sequencer>} */
class SequencerProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #gateIn = this.audioBuffer((w) => w.gate_in_buffer_ptr());
  #output = this.audioBuffer((w) => w.output_buffer_ptr());
  #values = this.audioBuffer((w) => w.values_buffer_ptr(), 1, VALUES_BUFFER_LEN);
  #lastStep = -1;

  constructor() {
    super(new Sequencer(RENDER_QUANTUM_FRAMES));
  }

  onReset() {
    this.#lastStep = -1;
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList @param {Record<SequencerParamName, Float32Array>} p */
  process(inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();

    this.#gateIn.setChannelData(inputList[0][0], 0);
    const v = this.#values.getChannelData(0);
    v[0] = p.value0[0]; v[1] = p.value1[0]; v[2] = p.value2[0]; v[3] = p.value3[0];
    v[4] = p.value4[0]; v[5] = p.value5[0]; v[6] = p.value6[0]; v[7] = p.value7[0];
    v[8] = p.value8[0]; v[9] = p.value9[0]; v[10] = p.value10[0]; v[11] = p.value11[0];
    v[12] = p.value12[0]; v[13] = p.value13[0]; v[14] = p.value14[0]; v[15] = p.value15[0];

    const currentStep = this.wasm.process(p.gateThreshold[0], p.numSteps[0]);
    outputList[0][0].set(this.#output.getChannelData(0));

    if (currentStep !== this.#lastStep) {
      this.#lastStep = currentStep;
      this.port.postMessage({ currentStep });
    }
    return true;
  }
}

registerProcessor('sequencer', SequencerProcessor);
