import { Destroyable, Resettable } from './mixins'

type DistortionParamOptions = {
  inputGain: number
  wf: number
  wh: number
  uf: number
  uh: number
  bf: number
  outputGain: number
  dcFilter: number
}

class DistortionWorkletNodeBase extends AudioWorkletNode {
  readonly inputGain = this.parameters.get('inputGain')!
  readonly wf = this.parameters.get('wf')!
  readonly wh = this.parameters.get('wh')!
  readonly uf = this.parameters.get('uf')!
  readonly uh = this.parameters.get('uh')!
  readonly bf = this.parameters.get('bf')!
  readonly outputGain = this.parameters.get('outputGain')!
  readonly dcFilter = this.parameters.get('dcFilter')!

  constructor(context: AudioContext, options?: Partial<DistortionParamOptions>) {
    super(context, 'distortion', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      parameterData: options,
    })
  }
}
export const DistortionWorkletNode = Destroyable(Resettable(DistortionWorkletNodeBase))
