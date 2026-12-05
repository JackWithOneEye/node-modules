import { Multiplier } from '../pkg/audio_processors';
import { RENDER_QUANTUM_FRAMES } from './helpers/constants';
import { HeapAudioBuffer } from './helpers/heap-audio-buffer';
import { cachedF32Memory } from './memory';

const CHANNELS = 2;

class MultiplierProcessor extends AudioWorkletProcessor {
    #multiplier = new Multiplier(RENDER_QUANTUM_FRAMES, CHANNELS);

    #input1Buffer = new HeapAudioBuffer(this.#multiplier.input_1_buffer_ptr(), CHANNELS);
    #input2Buffer = new HeapAudioBuffer(this.#multiplier.input_2_buffer_ptr(), CHANNELS);

    #outputBuffer = new HeapAudioBuffer(this.#multiplier.output_buffer_ptr(), CHANNELS);

    #destroyed = false;

    constructor() {
        super();

        this.port.onmessage = ((e) => {
            if (this.#destroyed) {
                return;
            }
            if (e.data === 'destroy') {
                this.#destroy();
            }
        });

        cachedF32Memory.registerListener(this);
    }

    recoverMemory() {
        this.#input1Buffer.recoverMemory(this.#multiplier.input_1_buffer_ptr());
        this.#input2Buffer.recoverMemory(this.#multiplier.input_2_buffer_ptr());
        this.#outputBuffer.recoverMemory(this.#multiplier.output_buffer_ptr());
    }

    /**
     * @param {Float32Array[][]} inputList 
     * @param {Float32Array[][]} outputList 
     */
    process(inputList, outputList) {
        if (this.#destroyed) {
            return false;
        }

        cachedF32Memory.ensureValid();

        const input1 = inputList[0];
        const input1Channels = input1.length - 1;
        const input2 = inputList[1];
        const input2Channels = input2.length - 1;

        for (let channel = 0; channel < CHANNELS; channel++) {
            this.#input1Buffer.setChannelData(input1[Math.min(channel, input1Channels)], channel);
            this.#input2Buffer.setChannelData(input2[Math.min(channel, input2Channels)], channel);
        }

        this.#multiplier.process();

        for (let channel = 0; channel < CHANNELS; channel++) {
            outputList[0][channel].set(this.#outputBuffer.getChannelData(channel));
        }

        return true;
    }

    #destroy() {
        this.#destroyed = true;
        this.port.onmessage = null;
        this.#multiplier.free();
        this.#input1Buffer.free();
        this.#input2Buffer.free();
        this.#outputBuffer.free();
        cachedF32Memory.unregisterListener(this);
    }
}
registerProcessor('multiplier', MultiplierProcessor);