import { Destroyable, Resettable } from './mixins'

export const enum LFOPolarity {
  Bipolar = 0,
  Unipolar = 1,
}

export const enum LFOWaveform {
  Sine = 0,
  Triangle = 1,
  Saw = 2,
  Ramp = 3,
  Square = 4,
  RSH = 5,
}

type ParamOptions = {
  frequency: number
  phase: number
  polarity: LFOPolarity
  waveform: LFOWaveform
}

class LFOOwrkletNodeBase extends AudioWorkletNode {
  readonly frequency = this.parameters.get('frequency')!
  readonly phase = this.parameters.get('phase')!
  readonly polarity = this.parameters.get('polarity')!
  readonly waveform = this.parameters.get('waveform')!

  constructor(context: AudioContext, options?: Partial<ParamOptions>) {
    super(context, 'lfo', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      parameterData: options,
    })
  }
}
export const LFOWorkletNode = Destroyable(Resettable(LFOOwrkletNodeBase))
