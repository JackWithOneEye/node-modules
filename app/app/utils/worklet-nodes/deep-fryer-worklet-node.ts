import { Destroyable, Resettable } from './mixins'

type DeepFryerParamOptions = {
  dryWetMix: number
  magnitude: number
  overlap: number
  generations: number
  ampBits: number
  phaseBits: number
  sigBits: number
}

class DeepFryerWorkletNodeBase extends AudioWorkletNode {
  readonly dryWetMix = this.parameters.get('dryWetMix')!
  readonly magnitude = this.parameters.get('magnitude')!
  readonly overlap = this.parameters.get('overlap')!
  readonly generations = this.parameters.get('generations')!
  readonly ampBits = this.parameters.get('ampBits')!
  readonly phaseBits = this.parameters.get('phaseBits')!
  readonly sigBits = this.parameters.get('sigBits')!

  constructor(context: AudioContext, options?: Partial<DeepFryerParamOptions>) {
    super(context, 'deep-fryer', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      parameterData: options,
    })
  }
}
export const DeepFryerWorkletNode = Destroyable(Resettable(DeepFryerWorkletNodeBase))
