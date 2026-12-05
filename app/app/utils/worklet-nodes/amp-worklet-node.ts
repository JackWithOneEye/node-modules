import { Destroyable, Resettable } from './mixins'

type AmpParamOptions = {
  gain: number
  bass: number
  mid: number
  treble: number
  bright: number
  master: number
}

class AmpWorkletNodeBase extends AudioWorkletNode {
  readonly gain = this.parameters.get('gain')!
  readonly bass = this.parameters.get('bass')!
  readonly mid = this.parameters.get('mid')!
  readonly treble = this.parameters.get('treble')!
  readonly bright = this.parameters.get('bright')!
  readonly master = this.parameters.get('master')!

  constructor(context: AudioContext, options?: Partial<AmpParamOptions>) {
    super(context, 'amp', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      parameterData: options,
    })
  }
}
export const AmpWorkletNode = Destroyable(Resettable(AmpWorkletNodeBase))
