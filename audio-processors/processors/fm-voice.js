import { FMSynthesizer } from '../pkg/audio_processors';
import { cachedF32Memory } from './memory';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { WasmProcessorBase } from './helpers/wasm-processor';

const NUM_OPERATORS = 6;
const NUM_VOICES = 8;

/**
 * @typedef {'algorithm' | `op${1 | 2 | 3 | 4 | 5 | 6}${'Level' | 'PitchShift' | 'FineTune' | 'Attack' | 'Decay' | 'Sustain' | 'Release'}`} FMVoiceParamName
 */

/** @type {readonly import('./types').ParamDescriptor<FMVoiceParamName>[]} */
const PARAMETERS = [
  { name: 'algorithm', defaultValue: 1, minValue: 1, maxValue: 32, automationRate: 'k-rate' },
  ...Array.from({ length: NUM_OPERATORS }, (_, i) => {
    const op = /** @type {1 | 2 | 3 | 4 | 5 | 6} */ (i + 1);
    return /** @type {const} */ ([
      { name: /** @type {const} */ (`op${op}Level`), defaultValue: 1.0, minValue: 0.0, maxValue: 1.0 },
      { name: /** @type {const} */ (`op${op}PitchShift`), defaultValue: 0, minValue: -24, maxValue: 24, automationRate: 'k-rate' },
      { name: /** @type {const} */ (`op${op}FineTune`), defaultValue: 0, minValue: -100, maxValue: 100, automationRate: 'k-rate' },
      { name: /** @type {const} */ (`op${op}Attack`), defaultValue: 0.01, minValue: 0.0, maxValue: 2.0 },
      { name: /** @type {const} */ (`op${op}Decay`), defaultValue: 0.0, minValue: 0.0, maxValue: 2.0 },
      { name: /** @type {const} */ (`op${op}Sustain`), defaultValue: 1.0, minValue: 0.0, maxValue: 1.0 },
      { name: /** @type {const} */ (`op${op}Release`), defaultValue: 0.1, minValue: 0.001, maxValue: 2.0 },
    ]);
  }).flat(),
];

/** @extends {WasmProcessorBase<FMSynthesizer>} */
class FMVoiceProcessor extends WasmProcessorBase {
  static get parameterDescriptors() { return PARAMETERS; }

  #frequency = this.audioBuffer((w) => w.frequency_input_buffer_ptr(), NUM_VOICES);
  #trigger = this.audioBuffer((w) => w.trigger_input_buffer_ptr(), NUM_VOICES);
  #retrigger = this.audioBuffer((w) => w.retrigger_input_buffer_ptr(), NUM_VOICES);
  #output = this.audioBuffer((w) => w.output_buffer_ptr(), 2);
  #op1 = this.#createOp(0);
  #op2 = this.#createOp(1);
  #op3 = this.#createOp(2);
  #op4 = this.#createOp(3);
  #op5 = this.#createOp(4);
  #op6 = this.#createOp(5);

  constructor() {
    super(new FMSynthesizer(RENDER_QUANTUM_FRAMES, sampleRate, 2));
  }

  /** @param {number} i */
  #createOp(i) {
    return {
      level: this.paramBuffer((w) => w.operator_level_ptr(i)),
      attack: this.paramBuffer((w) => w.operator_attack_ptr(i)),
      decay: this.paramBuffer((w) => w.operator_decay_ptr(i)),
      sustain: this.paramBuffer((w) => w.operator_sustain_ptr(i)),
      release: this.paramBuffer((w) => w.operator_release_ptr(i)),
    };
  }

  /**
   * @param {{ level: import('./helpers/heap-buffers').HeapParameterBuffer, attack: import('./helpers/heap-buffers').HeapParameterBuffer, decay: import('./helpers/heap-buffers').HeapParameterBuffer, sustain: import('./helpers/heap-buffers').HeapParameterBuffer, release: import('./helpers/heap-buffers').HeapParameterBuffer }} op
   * @param {Float32Array} level
   * @param {Float32Array} attack
   * @param {Float32Array} decay
   * @param {Float32Array} sustain
   * @param {Float32Array} release
   */
  #copyOp(op, level, attack, decay, sustain, release) {
    op.level.setData(level);
    op.attack.setData(attack);
    op.decay.setData(decay);
    op.sustain.setData(sustain);
    op.release.setData(release);
  }

  /** @param {Float32Array[][]} inputList @param {Float32Array[][]} outputList @param {Record<FMVoiceParamName, Float32Array>} p */
  process(inputList, outputList, p) {
    if (this.destroyed) {
      return false;
    }
    cachedF32Memory.ensureValid();

    const freqIn = inputList[0];
    const trigIn = inputList[1];
    const retrigIn = inputList[2];
    for (let ch = 0; ch < NUM_VOICES; ch++) {
      this.#frequency.setChannelData(freqIn[ch], ch);
      this.#trigger.setChannelData(trigIn[ch], ch);
      this.#retrigger.setChannelData(retrigIn[ch], ch);
    }

    this.#copyOp(this.#op1, p.op1Level, p.op1Attack, p.op1Decay, p.op1Sustain, p.op1Release);
    this.#copyOp(this.#op2, p.op2Level, p.op2Attack, p.op2Decay, p.op2Sustain, p.op2Release);
    this.#copyOp(this.#op3, p.op3Level, p.op3Attack, p.op3Decay, p.op3Sustain, p.op3Release);
    this.#copyOp(this.#op4, p.op4Level, p.op4Attack, p.op4Decay, p.op4Sustain, p.op4Release);
    this.#copyOp(this.#op5, p.op5Level, p.op5Attack, p.op5Decay, p.op5Sustain, p.op5Release);
    this.#copyOp(this.#op6, p.op6Level, p.op6Attack, p.op6Decay, p.op6Sustain, p.op6Release);

    this.wasm.process(
      p.algorithm[0],
      p.op1PitchShift[0],
      p.op2PitchShift[0],
      p.op3PitchShift[0],
      p.op4PitchShift[0],
      p.op5PitchShift[0],
      p.op6PitchShift[0],
      p.op1FineTune[0],
      p.op2FineTune[0],
      p.op3FineTune[0],
      p.op4FineTune[0],
      p.op5FineTune[0],
      p.op6FineTune[0],
    );

    this.#output.copyStereoTo(outputList[0]);
    return true;
  }
}

registerProcessor('fm-voice', FMVoiceProcessor);
