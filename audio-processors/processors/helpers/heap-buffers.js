import { cachedF32Memory } from '../memory';
import { RENDER_QUANTUM_FRAMES } from './constants';

const EMPTY_F32 = new Float32Array(0);

export class HeapAudioBuffer {
  /** @type {number} */
  #frameLength;
  /** @type {number} */
  #channelCount;
  /** @type {Float32Array[]} */
  #data = [];
  /** @type {number} */
  #zeroedMask = 0;

  /**
   * @param {number} dataPtr
   * @param {number} channelCount
   * @param {number} [frameLength = RENDER_QUANTUM_FRAMES]
   */
  constructor(dataPtr, channelCount, frameLength = RENDER_QUANTUM_FRAMES) {
    this.#frameLength = frameLength;
    this.#channelCount = channelCount;
    this.#bind(dataPtr);
  }

  /**
   * @param {number} channelIndex
   */
  getChannelData(channelIndex) {
    return this.#data[channelIndex];
  }

  /**
   * @param {Float32Array | undefined} buffer
   * @param {number} channelIndex
   */
  setChannelData(buffer, channelIndex) {
    const bit = 1 << channelIndex;
    if (!buffer) {
      // a disconnected input is silence, not a replay of the last block
      if ((this.#zeroedMask & bit) === 0) {
        this.#data[channelIndex].fill(0);
        this.#zeroedMask |= bit;
      }
      return;
    }
    this.#data[channelIndex].set(buffer);
    this.#zeroedMask &= ~bit;
  }

  /**
   * Copies mono or stereo channels into a 2-channel WASM buffer, upmixing mono to stereo.
   * @param {Float32Array[]} input
   */
  setStereoUpmix(input) {
    const last = input.length - 1;
    this.setChannelData(input[0], 0);
    this.setChannelData(input[last > 0 ? 1 : last], 1);
  }

  /**
   * Copies a 2-channel WASM output buffer into a Web Audio output channel array.
   * @param {Float32Array[]} output
   */
  copyStereoTo(output) {
    output[0].set(this.#data[0]);
    output[1].set(this.#data[1]);
  }

  /**
   * @param {number} dataPtr
   */
  recoverMemory(dataPtr) {
    this.free();
    this.#bind(dataPtr);
  }

  free() {
    this.#data.length = 0;
    this.#zeroedMask = 0;
  }

  /**
   * @param {number} dataPtr
   */
  #bind(dataPtr) {
    const memory = cachedF32Memory.get();
    const channelBytes = this.#frameLength * Float32Array.BYTES_PER_ELEMENT;
    for (let i = 0; i < this.#channelCount; i++) {
      const start = dataPtr + i * channelBytes;
      this.#data[i] = memory.subarray(start >>> 2, (start + channelBytes) >>> 2);
    }
  }
}

export class HeapParameterBuffer {
  /** @type {number} */
  #frameLength;
  /** @type {Float32Array} */
  #data;
  /** @type {number} */
  #lastConst = NaN;

  /**
   * @param {number} dataPtr
   * @param {number} [frameLength = RENDER_QUANTUM_FRAMES]
   */
  constructor(dataPtr, frameLength = RENDER_QUANTUM_FRAMES) {
    this.#frameLength = frameLength;
    this.#data = this.#bind(dataPtr);
  }

  /**
   * @param {Float32Array} buffer
   */
  setData(buffer) {
    if (!buffer) {
      return;
    }
    if (buffer.length === 1) {
      const value = buffer[0];
      if (value === this.#lastConst) {
        return;
      }
      this.#data.fill(value);
      this.#lastConst = value;
      return;
    }
    this.#data.set(buffer);
    this.#lastConst = NaN;
  }

  /**
   * @param {number} dataPtr
   */
  recoverMemory(dataPtr) {
    this.#data = this.#bind(dataPtr);
    this.#lastConst = NaN;
  }

  free() {
    this.#data = EMPTY_F32;
    this.#lastConst = NaN;
  }

  /**
   * @param {number} dataPtr
   */
  #bind(dataPtr) {
    const memory = cachedF32Memory.get();
    const bytes = this.#frameLength * Float32Array.BYTES_PER_ELEMENT;
    return memory.subarray(dataPtr >>> 2, (dataPtr + bytes) >>> 2);
  }
}
