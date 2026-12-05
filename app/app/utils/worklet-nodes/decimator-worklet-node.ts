import { Destroyable, Resettable } from './mixins'

class DecimatorWorkletNodeBase extends AudioWorkletNode {
  readonly reduction = this.parameters.get('reduction')!
  readonly stereoShift = this.parameters.get('stereoShift')!

  constructor(context: AudioContext, options?: Partial<{ reduction: number, stereoShift: number }>) {
    super(context, 'decimator', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      parameterData: options,
    })
  }
}
export const DecimatorWorkletNode = Destroyable(Resettable(DecimatorWorkletNodeBase))
