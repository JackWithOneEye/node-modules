// Benchmark scenario registry covering all 19 AudioWorklet processors + GainNode baseline.
// Each scenario exercises realistic inputs/modulation and validates output sanity (errors, NaN, silence).

export const SAMPLE_RATE = 48000;

function sawSource(ctx, R, freq = 220, gain = 0.4) {
  const osc = new R.OscillatorNode(ctx, { type: 'sawtooth', frequency: freq });
  const level = new R.GainNode(ctx, { gain });
  osc.connect(level);
  osc.start(0);
  return level;
}

function stereoEffect(id, { parameterData = {}, seconds = 6, instances = 8, modulate } = {}) {
  return {
    id,
    processor: id,
    seconds,
    instances,
    channels: 2,
    deterministic: true,
    build(ctx, n, R) {
      const src = sawSource(ctx, R);
      const mix = new R.GainNode(ctx, { gain: 1 / n });
      mix.connect(ctx.destination);
      const nodes = [];
      let lfoOut = null;
      if (modulate) {
        const lfo = new R.OscillatorNode(ctx, { type: 'sine', frequency: 2.5 });
        lfoOut = new R.GainNode(ctx, { gain: modulate.amount });
        lfo.connect(lfoOut);
        lfo.start(0);
      }
      for (let i = 0; i < n; i++) {
        const node = new R.AudioWorkletNode(ctx, id, {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          parameterData,
        });
        src.connect(node);
        if (lfoOut && modulate) {
          for (const param of modulate.params) {
            lfoOut.connect(node.parameters.get(param));
          }
        }
        node.connect(mix);
        nodes.push(node);
      }
      return { nodes };
    },
  };
}

export const BASELINE_SCENARIO = {
  id: 'baseline',
  processor: null,
  seconds: 6,
  instances: 8,
  channels: 2,
  deterministic: true,
  build(ctx, n, R) {
    const src = sawSource(ctx, R);
    const mix = new R.GainNode(ctx, { gain: 1 / n });
    mix.connect(ctx.destination);
    for (let i = 0; i < n; i++) {
      const g = new R.GainNode(ctx, { gain: 0.5 });
      src.connect(g);
      g.connect(mix);
    }
    return { nodes: [] };
  },
};

export const SCENARIOS = [
  {
    id: 'adsr',
    processor: 'adsr',
    seconds: 6,
    instances: 12,
    channels: 1,
    deterministic: true,
    build(ctx, n, R) {
      const trig = new R.ConstantSourceNode(ctx, { offset: 1 });
      const lfo = new R.OscillatorNode(ctx, { type: 'sine', frequency: 2 });
      const lfoGain = new R.GainNode(ctx, { gain: 0.05 });
      lfo.connect(lfoGain);
      const mix = new R.GainNode(ctx, { gain: 1 / n });
      mix.connect(ctx.destination);
      const nodes = [];
      for (let i = 0; i < n; i++) {
        const node = new R.AudioWorkletNode(ctx, 'adsr', {
          numberOfInputs: 2,
          numberOfOutputs: 1,
          outputChannelCount: [1],
          parameterData: { attack: 0.05, decay: 0.1, sustain: 0.7, release: 0.2 },
        });
        trig.connect(node, 0, 0);
        lfoGain.connect(node.parameters.get('attack'));
        lfoGain.connect(node.parameters.get('decay'));
        lfoGain.connect(node.parameters.get('release'));
        node.connect(mix);
        nodes.push(node);
      }
      trig.start(0);
      lfo.start(0);
      return { nodes };
    },
  },
  stereoEffect('amp', {
    parameterData: { gain: 20, bass: 3, mid: -3, treble: 2, bright: 1, master: -6 },
  }),
  stereoEffect('bit-crusher', {
    parameterData: { bits: 8 },
  }),
  stereoEffect('decimator', {
    parameterData: { reduction: 0.25, stereoShift: 0.2 },
  }),
  stereoEffect('deep-fryer', {
    seconds: 3,
    instances: 4,
    parameterData: { dryWetMix: 1.0, magnitude: 10, overlap: 0.5, generations: 1, ampBits: 8 },
  }),
  stereoEffect('deep-fryer-2', {
    seconds: 3,
    instances: 4,
    parameterData: { dryWetMix: 1.0, kbps: 32, hopSize: 5 },
  }),
  stereoEffect('distortion', {
    parameterData: { inputGain: 10, wf: 2, wh: 1, outputGain: -3, dcFilter: 1 },
  }),
  {
    id: 'envelope-generator',
    processor: 'envelope-generator',
    seconds: 6,
    instances: 12,
    channels: 1,
    deterministic: true,
    build(ctx, n, R) {
      const trig = new R.ConstantSourceNode(ctx, { offset: 1 });
      const lfo = new R.OscillatorNode(ctx, { type: 'sine', frequency: 2 });
      const lfoGain = new R.GainNode(ctx, { gain: 20 });
      lfo.connect(lfoGain);
      const mix = new R.GainNode(ctx, { gain: 1 / n });
      mix.connect(ctx.destination);
      const nodes = [];
      for (let i = 0; i < n; i++) {
        const node = new R.AudioWorkletNode(ctx, 'envelope-generator', {
          numberOfInputs: 3,
          numberOfOutputs: 1,
          outputChannelCount: [1],
          parameterData: { attack: 50, decay: 100, sustain: 0.7, release: 200, applyVelocity: 0 },
        });
        trig.connect(node, 0, 0);
        lfoGain.connect(node.parameters.get('attack'));
        lfoGain.connect(node.parameters.get('decay'));
        lfoGain.connect(node.parameters.get('release'));
        node.connect(mix);
        nodes.push(node);
      }
      trig.start(0);
      lfo.start(0);
      return { nodes };
    },
  },
  {
    id: 'envelope-tracker',
    processor: 'envelope-tracker',
    seconds: 6,
    instances: 8,
    channels: 1,
    deterministic: true,
    build(ctx, n, R) {
      const src = sawSource(ctx, R, 220, 0.5);
      const mix = new R.GainNode(ctx, { gain: 1 / n });
      mix.connect(ctx.destination);
      const nodes = [];
      for (let i = 0; i < n; i++) {
        const node = new R.AudioWorkletNode(ctx, 'envelope-tracker', {
          numberOfInputs: 1,
          numberOfOutputs: 2,
          outputChannelCount: [1, 1],
          parameterData: { sensitivity: 1.5, threshold: -40 },
        });
        src.connect(node);
        node.connect(mix, 0, 0);
        nodes.push(node);
      }
      return { nodes };
    },
  },
  {
    id: 'fm-oscillator',
    processor: 'fm-oscillator',
    seconds: 6,
    instances: 8,
    channels: 2,
    deterministic: true,
    build(ctx, n, R) {
      const lfo = new R.OscillatorNode(ctx, { type: 'sine', frequency: 5 });
      const lfoGain = new R.GainNode(ctx, { gain: 40 });
      lfo.connect(lfoGain);
      const mix = new R.GainNode(ctx, { gain: 1 / n });
      mix.connect(ctx.destination);
      const nodes = [];
      for (let i = 0; i < n; i++) {
        const node = new R.AudioWorkletNode(ctx, 'fm-oscillator', {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          parameterData: { frequency: 220, pitchShift: 0, phaseShift: 0.1 },
        });
        lfoGain.connect(node.parameters.get('frequency'));
        node.connect(mix);
        nodes.push(node);
      }
      lfo.start(0);
      return { nodes };
    },
  },
  {
    id: 'fm-voice',
    processor: 'fm-voice',
    seconds: 3,
    instances: 4,
    channels: 2,
    deterministic: true,
    build(ctx, n, R) {
      const freq = new R.ConstantSourceNode(ctx, { offset: 220 });
      const trig = new R.ConstantSourceNode(ctx, { offset: 1 });
      const lfo = new R.OscillatorNode(ctx, { type: 'sine', frequency: 3 });
      const lfoGain = new R.GainNode(ctx, { gain: 0.25 });
      lfo.connect(lfoGain);
      const mix = new R.GainNode(ctx, { gain: 1 / n });
      mix.connect(ctx.destination);
      const nodes = [];
      for (let i = 0; i < n; i++) {
        const node = new R.AudioWorkletNode(ctx, 'fm-voice', {
          numberOfInputs: 3,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          parameterData: { algorithm: 1 },
        });
        freq.connect(node, 0, 0);
        trig.connect(node, 0, 1);
        lfoGain.connect(node.parameters.get('op1Level'));
        lfoGain.connect(node.parameters.get('op2Level'));
        node.connect(mix);
        nodes.push(node);
      }
      freq.start(0);
      trig.start(0);
      lfo.start(0);
      return { nodes };
    },
  },
  stereoEffect('graindr', {
    seconds: 3,
    instances: 4,
    parameterData: {
      dryWetMix: 0.5,
      grainSizeMs: 50,
      pitchShift: 0,
      fineTune: 0,
      texture: 0.5,
      stretch: 1,
      shimmer: 0.2,
      feedback: 0.2,
      hiCut: 16000,
    },
  }),
  {
    id: 'lfo',
    processor: 'lfo',
    seconds: 6,
    instances: 12,
    channels: 1,
    deterministic: true,
    build(ctx, n, R) {
      const mix = new R.GainNode(ctx, { gain: 1 / n });
      mix.connect(ctx.destination);
      const nodes = [];
      for (let i = 0; i < n; i++) {
        const node = new R.AudioWorkletNode(ctx, 'lfo', {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [1],
          parameterData: { frequency: 4, phase: 0, polarity: 0, waveform: 0 },
        });
        node.connect(mix);
        nodes.push(node);
      }
      return { nodes };
    },
  },
  {
    id: 'multi-filter',
    processor: 'multi-filter',
    seconds: 6,
    instances: 8,
    channels: 2,
    deterministic: true,
    build(ctx, n, R) {
      const src = sawSource(ctx, R);
      const lfo = new R.OscillatorNode(ctx, { type: 'sine', frequency: 2 });
      const lfoGain = new R.GainNode(ctx, { gain: 400 });
      lfo.connect(lfoGain);
      const mix = new R.GainNode(ctx, { gain: 1 / n });
      mix.connect(ctx.destination);
      const nodes = [];
      for (let i = 0; i < n; i++) {
        const node = new R.AudioWorkletNode(ctx, 'multi-filter', {
          numberOfInputs: 1,
          numberOfOutputs: 4,
          outputChannelCount: [2, 2, 2, 2],
          parameterData: { cutoff: 1200, q: 1.5 },
        });
        src.connect(node);
        lfoGain.connect(node.parameters.get('cutoff'));
        node.connect(mix, 3, 0);
        nodes.push(node);
      }
      lfo.start(0);
      return { nodes };
    },
  },
  {
    id: 'multiplier',
    processor: 'multiplier',
    seconds: 6,
    instances: 8,
    channels: 2,
    deterministic: true,
    build(ctx, n, R) {
      const src1 = sawSource(ctx, R, 220, 0.5);
      const src2 = sawSource(ctx, R, 330, 0.5);
      const mix = new R.GainNode(ctx, { gain: 1 / n });
      mix.connect(ctx.destination);
      const nodes = [];
      for (let i = 0; i < n; i++) {
        const node = new R.AudioWorkletNode(ctx, 'multiplier', {
          numberOfInputs: 2,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        src1.connect(node, 0, 0);
        src2.connect(node, 0, 1);
        node.connect(mix);
        nodes.push(node);
      }
      return { nodes };
    },
  },
  {
    id: 'noise-generator',
    processor: 'noise-generator',
    seconds: 6,
    instances: 8,
    channels: 2,
    deterministic: false,
    build(ctx, n, R) {
      const mix = new R.GainNode(ctx, { gain: 1 / n });
      mix.connect(ctx.destination);
      const nodes = [];
      for (let i = 0; i < n; i++) {
        const node = new R.AudioWorkletNode(ctx, 'noise-generator', {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          parameterData: { noiseType: i % 2 },
        });
        node.connect(mix);
        nodes.push(node);
      }
      return { nodes };
    },
  },
  stereoEffect('phaser', {
    parameterData: { modulation: 0.2, depth: 0.6, intensity: 0.3, stages: 4, modulationMapping: 0 },
    modulate: { params: ['modulation'], amount: 0.4 },
  }),
  {
    id: 'pitch-tracker',
    processor: 'pitch-tracker',
    seconds: 3,
    instances: 4,
    channels: 1,
    deterministic: true,
    build(ctx, n, R) {
      const src = sawSource(ctx, R, 220, 0.6);
      const mix = new R.GainNode(ctx, { gain: 1 / n });
      mix.connect(ctx.destination);
      const nodes = [];
      for (let i = 0; i < n; i++) {
        const node = new R.AudioWorkletNode(ctx, 'pitch-tracker', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [1],
          parameterData: { harmonicThreshold: 0.1 },
          processorOptions: { windowSizeSamples: 1320 },
        });
        src.connect(node);
        node.connect(mix);
        nodes.push(node);
      }
      return { nodes };
    },
  },
  {
    id: 'sequencer',
    processor: 'sequencer',
    seconds: 6,
    instances: 8,
    channels: 1,
    deterministic: true,
    // 4 Hz square clock over 6s = 24 rising edges + initial step 0 = 25 messages per instance (200 total).
    // Allow small tolerance around 25/instance while still failing if worklet dedup regresses (which sends ~18,000 msgs).
    maxMessagesPerInstance: 40,
    build(ctx, n, R) {
      const clock = new R.OscillatorNode(ctx, { type: 'square', frequency: 4 });
      const mix = new R.GainNode(ctx, { gain: 1 / n });
      mix.connect(ctx.destination);
      const nodes = [];
      let messages = 0;
      for (let i = 0; i < n; i++) {
        const node = new R.AudioWorkletNode(ctx, 'sequencer', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [1],
          parameterData: {
            gateThreshold: 0.5,
            numSteps: 8,
            value0: 100,
            value1: 200,
            value2: 300,
            value3: 400,
            value4: 500,
            value5: 600,
            value6: 700,
            value7: 800,
          },
        });
        node.port.onmessage = () => {
          messages++;
        };
        clock.connect(node);
        node.connect(mix);
        nodes.push(node);
      }
      clock.start(0);
      return {
        nodes,
        getMeta: () => ({ messages, messagesPerInstance: messages / n }),
      };
    },
  },
];

export const ALL_SCENARIOS = [BASELINE_SCENARIO, ...SCENARIOS];

export function analyzeAudio(rendered) {
  const ch = rendered.getChannelData(0);
  let sumSq = 0;
  let hash = 0;
  let nonFinite = 0;
  const start = ch.length >> 2;
  for (let i = start; i < ch.length; i++) {
    const v = ch[i];
    if (!Number.isFinite(v)) {
      nonFinite++;
      continue;
    }
    sumSq += v * v;
    if ((i & 31) === 0) {
      hash += v * ((i % 97) + 1);
    }
  }
  const count = Math.max(1, ch.length - start);
  return {
    rms: Number(Math.sqrt(sumSq / count).toFixed(6)),
    hash: Number(hash.toFixed(4)),
    nonFinite,
  };
}

export async function renderOnce(spec, bundleUrl, R) {
  const ctx = new R.OfflineAudioContext(spec.channels, Math.round(spec.seconds * SAMPLE_RATE), SAMPLE_RATE);
  if (spec.processor && bundleUrl) {
    await ctx.audioWorklet.addModule(bundleUrl);
  }
  const errors = [];
  const handle = spec.build(ctx, spec.instances, R);
  for (const node of handle.nodes) {
    node.onprocessorerror = (e) => {
      errors.push(e.message || String(e));
    };
  }
  const t0 = performance.now();
  const rendered = await ctx.startRendering();
  const ms = performance.now() - t0;
  let meta = null;
  if (handle.getMeta) {
    await new Promise((res) => setTimeout(res, 15));
    meta = handle.getMeta();
  }
  const audio = analyzeAudio(rendered);
  return { ms, errors, ...audio, meta };
}
