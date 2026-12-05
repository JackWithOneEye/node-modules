import { Destroyable, Resettable } from './mixins'

class MultiFilterWorklerNodeBase extends AudioWorkletNode {
  readonly cutoff = this.parameters.get('cutoff')!
  readonly q = this.parameters.get('q')!

  constructor(context: AudioContext, options?: Partial<{ cutoff: number, q: number }>) {
    super(context, 'multi-filter', {
      numberOfInputs: 1,
      numberOfOutputs: 4,
      outputChannelCount: [2, 2, 2, 2],
      parameterData: options,
    })
  }
}
export const MultiFilterWorkletNode = Destroyable(Resettable(MultiFilterWorklerNodeBase))
