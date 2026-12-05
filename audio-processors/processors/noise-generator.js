import { RENDER_QUANTUM_FRAMES } from './helpers/constants';

const CHANNELS = 2;
const RAMP_SECONDS = 0.05;

class NoiseGeneratorProcessor extends AudioWorkletProcessor {
    #brownianGenerator = new BrownianNoiseGenerator();
    #rampSamples = Math.trunc(RAMP_SECONDS * sampleRate);
    #mixB = 0;
    #targetMixB = 0;
    #countdown = 0;
    #step = 0;

    #destroyed = false;

    constructor() {
        super();

        this.port.onmessage = ((e) => {
            if (this.#destroyed) {
                return;
            }
            if (e.data === 'reset') {
                this.#brownianGenerator.reset();
            } else if (e.data === 'destroy') {
                this.#destroy();
            }
        });
    }

    static get parameterDescriptors() {
        return /** @type {const} */ ([
            {
                name: 'noiseType',
                defaultValue: 0,
                minValue: 0,
                maxValue: 1,
                automationRate: 'k-rate'
            }
        ]);
    }

    /**
     * @param {Float32Array[][]} inputList 
     * @param {Float32Array[][]} outputList 
     * @param {Record<import('./types').ParameterName<typeof NoiseGeneratorProcessor>, Float32Array>} parameters 
     */
    process(inputList, outputList, parameters) {
        if (this.#destroyed) {
            return false;
        }

        const target = parameters.noiseType[0] < 0.5 ? 0 : 1;
        if (target !== this.#targetMixB) {
            this.#targetMixB = target;
            if (this.#rampSamples <= 0) {
                this.#mixB = target;
                this.#countdown = 0;
            } else {
                this.#countdown = this.#rampSamples;
                this.#step = (target - this.#mixB) / this.#rampSamples;
            }
        }

        const o1 = outputList[0][0];
        if (this.#countdown === 0) {
            if (this.#mixB === 0) {
                for (let n = 0; n < RENDER_QUANTUM_FRAMES; n++) {
                    o1[n] = uniformRandomValue();
                }
            } else {
                this.#brownianGenerator.generateNormalisedSamples(o1);
            }
        } else {
            const brownian = this.#brownianGenerator.normalisedSamples;
            this.#brownianGenerator.generateNormalisedSamples(brownian);
            let mixB = this.#mixB;
            let countdown = this.#countdown;
            const step = this.#step;
            for (let n = 0; n < RENDER_QUANTUM_FRAMES; n++) {
                if (countdown > 0) {
                    countdown--;
                    mixB = countdown > 0 ? mixB + step : target;
                }
                o1[n] = (1 - mixB) * uniformRandomValue() + mixB * brownian[n];
            }
            this.#mixB = mixB;
            this.#countdown = countdown;
        }

        for (let channel = 1; channel < CHANNELS; channel++) {
            outputList[0][channel].set(o1);
        }

        return true;
    }

    #destroy() {
        this.#destroyed = true;
        this.port.onmessage = null;
    }
}
registerProcessor('noise-generator', NoiseGeneratorProcessor);

function uniformRandomValue() {
    const rnd = Math.random();
    return rnd + rnd - 1;
}

class BrownianNoiseGenerator {
    normalisedSamples = new Float32Array(RENDER_QUANTUM_FRAMES);
    #unnormalisedSamples = new Float32Array(RENDER_QUANTUM_FRAMES);

    /**
     * @param {Float32Array} target
     */
    generateNormalisedSamples(target) {
        const unnorm = this.#unnormalisedSamples;
        const init = unnorm[RENDER_QUANTUM_FRAMES - 1] + uniformRandomValue();
        unnorm[0] = init;
        let min = init;
        let max = init;
        for (let i = 1; i < RENDER_QUANTUM_FRAMES; i++) {
            const next = 0.95 * unnorm[i - 1] + uniformRandomValue();
            unnorm[i] = next;
            if (next < min) {
                min = next;
            } else if (next > max) {
                max = next;
            }
        }

        const rangeInv = 1 / (max - min);
        for (let i = 0; i < RENDER_QUANTUM_FRAMES; i++) {
            const diff = unnorm[i] - min;
            target[i] = 0.8 * ((diff + diff) * rangeInv - 1);
        }
    }

    reset() {
        this.#unnormalisedSamples[RENDER_QUANTUM_FRAMES - 1] = 0;
    }
}