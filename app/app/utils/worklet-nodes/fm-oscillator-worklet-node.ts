import { Destroyable, Resettable } from './mixins'

type ParamOptions = {
  frequency: number
  pitchShift: number
  phaseShift: number
}

class FMOscillatorWorkletNodeBase extends AudioWorkletNode {
  readonly frequency = this.parameters.get('frequency')!
  readonly pitchShift = this.parameters.get('pitchShift')!
  readonly phaseShift = this.parameters.get('phaseShift')!

  constructor(context: AudioContext, options?: Partial<ParamOptions>) {
    super(context, 'fm-oscillator', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      parameterData: options,
    })
  }
}

export const FMOscillatorWorkletNode = Destroyable(Resettable(FMOscillatorWorkletNodeBase))
