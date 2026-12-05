import { Destroyable, Resettable } from './mixins'

class ADSRWorkletNodeBase extends AudioWorkletNode {
  readonly attack = this.parameters.get('attack')!
  readonly decay = this.parameters.get('decay')!
  readonly sustain = this.parameters.get('sustain')!
  readonly release = this.parameters.get('release')!

  constructor(context: AudioContext, options?: Partial<{ attack: number, decay: number, sustain: number, release: number }>) {
    super(context, 'adsr', {
      numberOfInputs: 2,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      parameterData: options,
    })
  }
}
export const ADSRWorkletNode = Destroyable(Resettable(ADSRWorkletNodeBase))
