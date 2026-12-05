import { FMSynthesizer } from '../pkg/audio_processors';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { HeapAudioBuffer } from './helpers/heap-audio-buffer';
import { HeapParameterBuffer } from './helpers/heap-parameter-buffer';
import { cachedF32Memory } from './memory';

const OP_LEVEL_KEYS = /** @type {const} */ (['op1Level', 'op2Level', 'op3Level', 'op4Level', 'op5Level', 'op6Level']);
const OP_ATTACK_KEYS = /** @type {const} */ (['op1Attack', 'op2Attack', 'op3Attack', 'op4Attack', 'op5Attack', 'op6Attack']);
const OP_DECAY_KEYS = /** @type {const} */ (['op1Decay', 'op2Decay', 'op3Decay', 'op4Decay', 'op5Decay', 'op6Decay']);
const OP_SUSTAIN_KEYS = /** @type {const} */ (['op1Sustain', 'op2Sustain', 'op3Sustain', 'op4Sustain', 'op5Sustain', 'op6Sustain']);
const OP_RELEASE_KEYS = /** @type {const} */ (['op1Release', 'op2Release', 'op3Release', 'op4Release', 'op5Release', 'op6Release']);

class FMVoiceProcessor extends AudioWorkletProcessor {
  #fmSynth = new FMSynthesizer(RENDER_QUANTUM_FRAMES, sampleRate, 2);

  // Single frequency input buffer for all 8 voices (8 interleaved channels)
  #frequencyInputBuffer = new HeapAudioBuffer(this.#fmSynth.frequency_input_buffer_ptr(), 8);
  #operatorLevelBuffers = [
    new HeapParameterBuffer(this.#fmSynth.operator_level_ptr(0)),
    new HeapParameterBuffer(this.#fmSynth.operator_level_ptr(1)),
    new HeapParameterBuffer(this.#fmSynth.operator_level_ptr(2)),
    new HeapParameterBuffer(this.#fmSynth.operator_level_ptr(3)),
    new HeapParameterBuffer(this.#fmSynth.operator_level_ptr(4)),
    new HeapParameterBuffer(this.#fmSynth.operator_level_ptr(5)),
  ];
  #operatorAttackBuffers = [
    new HeapParameterBuffer(this.#fmSynth.operator_attack_ptr(0)),
    new HeapParameterBuffer(this.#fmSynth.operator_attack_ptr(1)),
    new HeapParameterBuffer(this.#fmSynth.operator_attack_ptr(2)),
    new HeapParameterBuffer(this.#fmSynth.operator_attack_ptr(3)),
    new HeapParameterBuffer(this.#fmSynth.operator_attack_ptr(4)),
    new HeapParameterBuffer(this.#fmSynth.operator_attack_ptr(5)),
  ];
  #operatorDecayBuffers = [
    new HeapParameterBuffer(this.#fmSynth.operator_decay_ptr(0)),
    new HeapParameterBuffer(this.#fmSynth.operator_decay_ptr(1)),
    new HeapParameterBuffer(this.#fmSynth.operator_decay_ptr(2)),
    new HeapParameterBuffer(this.#fmSynth.operator_decay_ptr(3)),
    new HeapParameterBuffer(this.#fmSynth.operator_decay_ptr(4)),
    new HeapParameterBuffer(this.#fmSynth.operator_decay_ptr(5)),
  ];
  #operatorSustainBuffers = [
    new HeapParameterBuffer(this.#fmSynth.operator_sustain_ptr(0)),
    new HeapParameterBuffer(this.#fmSynth.operator_sustain_ptr(1)),
    new HeapParameterBuffer(this.#fmSynth.operator_sustain_ptr(2)),
    new HeapParameterBuffer(this.#fmSynth.operator_sustain_ptr(3)),
    new HeapParameterBuffer(this.#fmSynth.operator_sustain_ptr(4)),
    new HeapParameterBuffer(this.#fmSynth.operator_sustain_ptr(5)),
  ];
  #operatorReleaseBuffers = [
    new HeapParameterBuffer(this.#fmSynth.operator_release_ptr(0)),
    new HeapParameterBuffer(this.#fmSynth.operator_release_ptr(1)),
    new HeapParameterBuffer(this.#fmSynth.operator_release_ptr(2)),
    new HeapParameterBuffer(this.#fmSynth.operator_release_ptr(3)),
    new HeapParameterBuffer(this.#fmSynth.operator_release_ptr(4)),
    new HeapParameterBuffer(this.#fmSynth.operator_release_ptr(5)),
  ];
  // Single trigger and retrigger input buffers for all 8 voices (8 interleaved channels each)
  #triggerInputBuffer = new HeapAudioBuffer(this.#fmSynth.trigger_input_buffer_ptr(), 8);
  #retriggerInputBuffer = new HeapAudioBuffer(this.#fmSynth.retrigger_input_buffer_ptr(), 8);
  #outputBuffer = new HeapAudioBuffer(this.#fmSynth.output_buffer_ptr(), 2);

  #destroyed = false;

  constructor() {
    super();

    this.port.onmessage = ((e) => {
      if (this.#destroyed) {
        return;
      }
      if (e.data === 'destroy') {
        this.#destroy();
      } else if (e.data === 'reset') {
        this.#fmSynth.reset();
      }
    });

    cachedF32Memory.registerListener(this);
  }

  static get parameterDescriptors() {
    return /** @type {const} */ ([
      {
        name: 'algorithm',
        defaultValue: 1,
        minValue: 1,
        maxValue: 32,
        automationRate: 'k-rate',
      },
      // Operator 1
      {
        name: 'op1Level',
        defaultValue: 1.0,
        minValue: 0.0,
        maxValue: 1.0,
      },
      {
        name: 'op1PitchShift',
        defaultValue: 0,
        minValue: -24,
        maxValue: 24,
        automationRate: 'k-rate',
      },
      {
        name: 'op1FineTune',
        defaultValue: 0,
        minValue: -100,
        maxValue: 100,
        automationRate: 'k-rate',
      },
      {
        name: 'op1Attack',
        defaultValue: 0.01,
        minValue: 0.0,
        maxValue: 2.0,
      },
      {
        name: 'op1Decay',
        defaultValue: 0.0,
        minValue: 0.0,
        maxValue: 2.0,
      },
      {
        name: 'op1Sustain',
        defaultValue: 1.0,
        minValue: 0.0,
        maxValue: 1.0,
      },
      {
        name: 'op1Release',
        defaultValue: 0.1,
        minValue: 0.001,
        maxValue: 2.0,
      },
      // Operator 2
      {
        name: 'op2Level',
        defaultValue: 1.0,
        minValue: 0.0,
        maxValue: 1.0,
      },
      {
        name: 'op2PitchShift',
        defaultValue: 0,
        minValue: -24,
        maxValue: 24,
        automationRate: 'k-rate',
      },
      {
        name: 'op2FineTune',
        defaultValue: 0,
        minValue: -100,
        maxValue: 100,
        automationRate: 'k-rate',
      },
      {
        name: 'op2Attack',
        defaultValue: 0.01,
        minValue: 0.0,
        maxValue: 2.0,
      },
      {
        name: 'op2Decay',
        defaultValue: 0.0,
        minValue: 0.0,
        maxValue: 2.0,
      },
      {
        name: 'op2Sustain',
        defaultValue: 1.0,
        minValue: 0.0,
        maxValue: 1.0,
      },
      {
        name: 'op2Release',
        defaultValue: 0.1,
        minValue: 0.001,
        maxValue: 2.0,
      },
      // Operator 3
      {
        name: 'op3Level',
        defaultValue: 1.0,
        minValue: 0.0,
        maxValue: 1.0,
      },
      {
        name: 'op3PitchShift',
        defaultValue: 0,
        minValue: -24,
        maxValue: 24,
        automationRate: 'k-rate',
      },
      {
        name: 'op3FineTune',
        defaultValue: 0,
        minValue: -100,
        maxValue: 100,
        automationRate: 'k-rate',
      },
      {
        name: 'op3Attack',
        defaultValue: 0.01,
        minValue: 0.0,
        maxValue: 2.0,
      },
      {
        name: 'op3Decay',
        defaultValue: 0.0,
        minValue: 0.0,
        maxValue: 2.0,
      },
      {
        name: 'op3Sustain',
        defaultValue: 1.0,
        minValue: 0.0,
        maxValue: 1.0,
      },
      {
        name: 'op3Release',
        defaultValue: 0.1,
        minValue: 0.001,
        maxValue: 2.0,
      },
      // Operator 4
      {
        name: 'op4Level',
        defaultValue: 1.0,
        minValue: 0.0,
        maxValue: 1.0,
      },
      {
        name: 'op4PitchShift',
        defaultValue: 0,
        minValue: -24,
        maxValue: 24,
        automationRate: 'k-rate',
      },
      {
        name: 'op4FineTune',
        defaultValue: 0,
        minValue: -100,
        maxValue: 100,
        automationRate: 'k-rate',
      },
      {
        name: 'op4Attack',
        defaultValue: 0.01,
        minValue: 0.0,
        maxValue: 2.0,
      },
      {
        name: 'op4Decay',
        defaultValue: 0.0,
        minValue: 0.0,
        maxValue: 2.0,
      },
      {
        name: 'op4Sustain',
        defaultValue: 1.0,
        minValue: 0.0,
        maxValue: 1.0,
      },
      {
        name: 'op4Release',
        defaultValue: 0.1,
        minValue: 0.001,
        maxValue: 2.0,
      },
      // Operator 5
      {
        name: 'op5Level',
        defaultValue: 1.0,
        minValue: 0.0,
        maxValue: 1.0,
      },
      {
        name: 'op5PitchShift',
        defaultValue: 0,
        minValue: -24,
        maxValue: 24,
        automationRate: 'k-rate',
      },
      {
        name: 'op5FineTune',
        defaultValue: 0,
        minValue: -100,
        maxValue: 100,
        automationRate: 'k-rate',
      },
      {
        name: 'op5Attack',
        defaultValue: 0.01,
        minValue: 0.0,
        maxValue: 2.0,
      },
      {
        name: 'op5Decay',
        defaultValue: 0.0,
        minValue: 0.0,
        maxValue: 2.0,
      },
      {
        name: 'op5Sustain',
        defaultValue: 1.0,
        minValue: 0.0,
        maxValue: 1.0,
      },
      {
        name: 'op5Release',
        defaultValue: 0.1,
        minValue: 0.001,
        maxValue: 2.0,
      },
      // Operator 6
      {
        name: 'op6Level',
        defaultValue: 1.0,
        minValue: 0.0,
        maxValue: 1.0,
      },
      {
        name: 'op6PitchShift',
        defaultValue: 0,
        minValue: -24,
        maxValue: 24,
        automationRate: 'k-rate',
      },
      {
        name: 'op6FineTune',
        defaultValue: 0,
        minValue: -100,
        maxValue: 100,
        automationRate: 'k-rate',
      },
      {
        name: 'op6Attack',
        defaultValue: 0.01,
        minValue: 0.0,
        maxValue: 2.0,
      },
      {
        name: 'op6Decay',
        defaultValue: 0.0,
        minValue: 0.0,
        maxValue: 2.0,
      },
      {
        name: 'op6Sustain',
        defaultValue: 1.0,
        minValue: 0.0,
        maxValue: 1.0,
      },
      {
        name: 'op6Release',
        defaultValue: 0.1,
        minValue: 0.001,
        maxValue: 2.0,
      },
    ]);
  }

  recoverMemory() {
    this.#outputBuffer.recoverMemory(this.#fmSynth.output_buffer_ptr());
    this.#frequencyInputBuffer.recoverMemory(this.#fmSynth.frequency_input_buffer_ptr());
    this.#triggerInputBuffer.recoverMemory(this.#fmSynth.trigger_input_buffer_ptr());
    this.#retriggerInputBuffer.recoverMemory(this.#fmSynth.retrigger_input_buffer_ptr());
    for (let i = 0; i < 6; i++) {
      this.#operatorLevelBuffers[i].recoverMemory(this.#fmSynth.operator_level_ptr(i));
      this.#operatorAttackBuffers[i].recoverMemory(this.#fmSynth.operator_attack_ptr(i));
      this.#operatorDecayBuffers[i].recoverMemory(this.#fmSynth.operator_decay_ptr(i));
      this.#operatorSustainBuffers[i].recoverMemory(this.#fmSynth.operator_sustain_ptr(i));
      this.#operatorReleaseBuffers[i].recoverMemory(this.#fmSynth.operator_release_ptr(i));
    }
  }

  /**
   * @param {Float32Array[][]} inputList 
   * @param {Float32Array[][]} outputList 
   * @param {Record<import('./types').ParameterName<typeof FMVoiceProcessor>, Float32Array>} parameters 
   */
  process(inputList, outputList, parameters) {
    if (this.#destroyed) {
      return false;
    }

    cachedF32Memory.ensureValid();

    // Set operator parameter buffers (shared across all voices)
    for (let i = 0; i < 6; i++) {
      this.#operatorLevelBuffers[i].setData(parameters[OP_LEVEL_KEYS[i]]);
      this.#operatorAttackBuffers[i].setData(parameters[OP_ATTACK_KEYS[i]]);
      this.#operatorDecayBuffers[i].setData(parameters[OP_DECAY_KEYS[i]]);
      this.#operatorSustainBuffers[i].setData(parameters[OP_SUSTAIN_KEYS[i]]);
      this.#operatorReleaseBuffers[i].setData(parameters[OP_RELEASE_KEYS[i]]);
    }

    const freqInput = inputList[0];
    const triggerInput = inputList[1];
    const retriggerInput = inputList[2];
    for (let voice = 0; voice < 8; voice++) {
      this.#frequencyInputBuffer.setChannelData(freqInput[voice], voice);
      this.#triggerInputBuffer.setChannelData(triggerInput[voice], voice);
      this.#retriggerInputBuffer.setChannelData(retriggerInput[voice], voice);
    }

    this.#fmSynth.process(
      parameters.algorithm[0],
      parameters.op1PitchShift[0],
      parameters.op2PitchShift[0],
      parameters.op3PitchShift[0],
      parameters.op4PitchShift[0],
      parameters.op5PitchShift[0],
      parameters.op6PitchShift[0],
      parameters.op1FineTune[0],
      parameters.op2FineTune[0],
      parameters.op3FineTune[0],
      parameters.op4FineTune[0],
      parameters.op5FineTune[0],
      parameters.op6FineTune[0],
    );

    outputList[0][0].set(this.#outputBuffer.getChannelData(0));
    outputList[0][1].set(this.#outputBuffer.getChannelData(1));
    // console.log([...outputList[0][0]], [...outputList[0][1]])

    return true;
  }

  #destroy() {
    this.#destroyed = true;
    this.port.onmessage = null;
    this.#fmSynth.free();
    this.#outputBuffer.free();
    this.#frequencyInputBuffer.free();
    this.#triggerInputBuffer.free();
    this.#retriggerInputBuffer.free();
    for (let i = 0; i < 6; i++) {
      this.#operatorLevelBuffers[i].free();
      this.#operatorAttackBuffers[i].free();
      this.#operatorDecayBuffers[i].free();
      this.#operatorSustainBuffers[i].free();
      this.#operatorReleaseBuffers[i].free();
    }
    cachedF32Memory.unregisterListener(this);
  }
}
registerProcessor('fm-voice', FMVoiceProcessor);
