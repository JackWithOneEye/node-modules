import { ADSR } from '../pkg/audio_processors';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { HeapAudioBuffer } from './helpers/heap-audio-buffer';
import { cachedF32Memory } from './memory';

class ADSRProcessor extends AudioWorkletProcessor {
  #adsr = new ADSR(RENDER_QUANTUM_FRAMES, sampleRate);

  #triggerInputBuffer = new HeapAudioBuffer(this.#adsr.trigger_input_buffer_ptr(), 1);
  #retriggerInputBuffer = new HeapAudioBuffer(this.#adsr.retrigger_input_buffer_ptr(), 1);
  #outputBuffer = new HeapAudioBuffer(this.#adsr.output_buffer_ptr(), 1);

  #destroyed = false;

  constructor() {
    super();

    this.port.onmessage = ((e) => {
      if (this.#destroyed) {
        return;
      }
      if (e.data === 'reset') {
        this.#adsr.reset();
      } else if (e.data === 'destroy') {
        this.#destroy();
      }
    });

    cachedF32Memory.registerListener(this);
  }

  static get parameterDescriptors() {
    return /** @type {const} */ ([
      {
        name: 'attack',
        defaultValue: 0.01,
        minValue: 0.0,
        maxValue: 2.0,
        automationRate: 'k-rate'
      },
      {
        name: 'decay',
        defaultValue: 0.0,
        minValue: 0.0,
        maxValue: 2.0,
        automationRate: 'k-rate'
      },
      {
        name: 'sustain',
        defaultValue: 1.0,
        minValue: 0.0,
        maxValue: 1.0,
        automationRate: 'k-rate'
      },
      {
        name: 'release',
        defaultValue: 0.1,
        minValue: 0.001,
        maxValue: 2.0,
        automationRate: 'k-rate'
      }
    ]);
  }

  recoverMemory() {
    this.#triggerInputBuffer.recoverMemory(this.#adsr.trigger_input_buffer_ptr());
    this.#retriggerInputBuffer.recoverMemory(this.#adsr.retrigger_input_buffer_ptr());
    this.#outputBuffer.recoverMemory(this.#adsr.output_buffer_ptr());
  }

  /**
   * @param {Float32Array[][]} inputList 
   * @param {Float32Array[][]} outputList 
   * @param {Record<import('./types').ParameterName<typeof ADSRProcessor>, Float32Array>} parameters 
   */
  process(inputList, outputList, parameters) {
    if (this.#destroyed) {
      return false;
    }

    cachedF32Memory.ensureValid();

    this.#triggerInputBuffer.setChannelData(inputList[0][0], 0);
    this.#retriggerInputBuffer.setChannelData(inputList[1][0], 0);

    this.#adsr.process(
      parameters['attack'][0],
      parameters['decay'][0],
      parameters['sustain'][0],
      parameters['release'][0]
    );

    outputList[0][0].set(this.#outputBuffer.getChannelData(0));

    return true;
  }

  #destroy() {
    this.#destroyed = true;
    this.port.onmessage = null;
    this.#adsr.free();
    this.#triggerInputBuffer.free();
    this.#retriggerInputBuffer.free();
    this.#outputBuffer.free();
    cachedF32Memory.unregisterListener(this);
  }
}
registerProcessor('adsr', ADSRProcessor);
