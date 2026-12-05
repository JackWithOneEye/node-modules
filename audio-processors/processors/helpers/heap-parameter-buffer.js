import { cachedF32Memory } from '../memory';
import { RENDER_QUANTUM_FRAMES } from './constants';

const EMPTY_F32 = new Float32Array(0);

export class HeapParameterBuffer {
    /** @type {number} */
    #bufferFrameLength;

    /** @type {Float32Array} */
    #data;

    /** @type {number} */
    #dataPtr;

    /** @type {number} */
    #lastConst = NaN;

    /**
     * @param {number} dataPtr 
     * @param {number} [bufferFrameLength = RENDER_QUANTUM_FRAMES] 
     */
    constructor(
        dataPtr,
        bufferFrameLength = RENDER_QUANTUM_FRAMES,
    ) {
        this.#bufferFrameLength = bufferFrameLength;
        this.#dataPtr = dataPtr;
        this.#data = this.#allocateHeap();
    }

    free() {
        this.#data = EMPTY_F32;
        this.#lastConst = NaN;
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

    isMemoryDetached() {
        return this.#data.byteLength === 0;
    }

    /**
     * @param {number} dataPtr 
     */
    recoverMemory(dataPtr) {
        this.#dataPtr = dataPtr;
        this.#data = this.#allocateHeap();
        this.#lastConst = NaN;
    }

    #allocateHeap() {
        const memory = cachedF32Memory.get();
        const bufferSizeBytes = this.#bufferFrameLength * Float32Array.BYTES_PER_ELEMENT;
        return memory.subarray(
            this.#dataPtr >>> 2,
            (this.#dataPtr + bufferSizeBytes) >>> 2
        );
    }
}