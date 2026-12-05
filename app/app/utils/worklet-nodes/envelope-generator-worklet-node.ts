import { Destroyable, Resettable } from './mixins'

class EnvelopeGeneratorWorkletNodeBase extends AudioWorkletNode {
  readonly attack = this.parameters.get('attack')!
  readonly decay = this.parameters.get('decay')!
  readonly sustain = this.parameters.get('sustain')!
  readonly release = this.parameters.get('release')!
  readonly applyVelocity = this.parameters.get('applyVelocity')!

  constructor(context: AudioContext, options?: Partial<{ attack: number, decay: number, sustain: number, release: number, applyVelocity: number }>) {
    super(context, 'envelope-generator', {
      numberOfInputs: 3,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      parameterData: options,
    })
  }
}
export const EnvelopeGeneratorWorkletNode = Destroyable(Resettable(EnvelopeGeneratorWorkletNodeBase))
