import { initSync } from '../pkg/audio_processors';
import wasmBinary from '../pkg/audio_processors_bg.wasm';

class CachedWasmF32Memory {
  /** @type {Float32Array} */
  #cache;

  /** @type {WebAssembly.Memory} */
  #memory;

  /** @type {Set<{ recoverMemory(): void }>} */
  #listeners = new Set();

  /**
   * @param {WebAssembly.Memory} memory
   */
  constructor(memory) {
    this.#memory = memory;
    this.#cache = new Float32Array(this.#memory.buffer);
  }

  get() {
    if (this.#cache.byteLength === 0) {
      this.#refresh();
    }
    return this.#cache;
  }

  ensureValid() {
    if (this.#cache.byteLength === 0) {
      this.#refresh();
    }
  }

  #refresh() {
    this.#cache = new Float32Array(this.#memory.buffer);
    for (const listener of this.#listeners) {
      listener.recoverMemory();
    }
  }

  /**
   * @param {{ recoverMemory(): void }} listener
   */
  registerListener(listener) {
    this.#listeners.add(listener);
  }

  /**
   * @param {{ recoverMemory(): void }} listener
   */
  unregisterListener(listener) {
    this.#listeners.delete(listener);
  }
}

const io = initSync({ module: wasmBinary });

export const cachedF32Memory = new CachedWasmF32Memory(io.memory);
