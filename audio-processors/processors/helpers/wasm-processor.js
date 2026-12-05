import { cachedF32Memory } from '../memory';
import { RENDER_QUANTUM_FRAMES } from './constants';
import { HeapAudioBuffer, HeapParameterBuffer } from './heap-buffers';

/**
 * Base AudioWorkletProcessor owning WASM lifecycle, message handling,
 * memory-detachment recovery, and cleanup. Subclasses implement `process()`
 * directly so V8 compiles each processor's hot path monomorphically.
 *
 * @template {import('../types').WasmModule} W
 */
export class WasmProcessorBase extends AudioWorkletProcessor {
  /** @type {W} */
  wasm;
  destroyed = false;
  /** @type {(HeapAudioBuffer | HeapParameterBuffer)[]} */
  #buffers = [];
  /** @type {((wasm: W) => number)[]} */
  #ptrFns = [];

  /**
   * @param {W} wasm
   * @param {{ checkMemoryAfterReset?: boolean }} [options]
   */
  constructor(wasm, options) {
    super();
    this.wasm = wasm;
    const checkAfterReset = options?.checkMemoryAfterReset === true;

    this.port.onmessage = (e) => {
      if (this.destroyed) {
        return;
      }
      if (e.data === 'reset') {
        if (this.wasm.reset) {
          this.wasm.reset();
        }
        this.onReset();
        if (checkAfterReset) {
          cachedF32Memory.ensureValid();
        }
      } else if (e.data === 'destroy') {
        this.#destroy();
      }
    };

    cachedF32Memory.registerListener(this);
  }

  /**
   * Allocates and tracks a HeapAudioBuffer for automatic recovery and cleanup.
   * @param {(wasm: W) => number} ptrFn
   * @param {number} [channels = 1]
   * @param {number} [frameLength = RENDER_QUANTUM_FRAMES]
   */
  audioBuffer(ptrFn, channels = 1, frameLength = RENDER_QUANTUM_FRAMES) {
    const buf = new HeapAudioBuffer(ptrFn(this.wasm), channels, frameLength);
    this.#buffers.push(buf);
    this.#ptrFns.push(ptrFn);
    return buf;
  }

  /**
   * Allocates and tracks a HeapParameterBuffer for automatic recovery and cleanup.
   * @param {(wasm: W) => number} ptrFn
   */
  paramBuffer(ptrFn) {
    const buf = new HeapParameterBuffer(ptrFn(this.wasm));
    this.#buffers.push(buf);
    this.#ptrFns.push(ptrFn);
    return buf;
  }

  onReset() {}

  recoverMemory() {
    const wasm = this.wasm;
    for (let i = 0; i < this.#buffers.length; i++) {
      this.#buffers[i].recoverMemory(this.#ptrFns[i](wasm));
    }
  }

  #destroy() {
    this.destroyed = true;
    this.port.onmessage = null;
    this.wasm.free();
    for (let i = 0; i < this.#buffers.length; i++) {
      this.#buffers[i].free();
    }
    cachedF32Memory.unregisterListener(this);
  }
}
