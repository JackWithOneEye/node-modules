import { Destroyable, Resettable } from './mixins'

export const enum ModulationMapping {
  Linear,
  Exponential,
}

type PhaserParamOptions = {
  depth: number
  intensity: number
  stages: number
  modulationMapping: ModulationMapping
}

class PhaserWorkletNodeBase extends AudioWorkletNode {
  readonly modulation = this.parameters.get('modulation')!
  readonly depth = this.parameters.get('depth')!
  readonly intensity = this.parameters.get('intensity')!
  readonly stages = this.parameters.get('stages')!
  readonly modulationMapping = this.parameters.get('modulationMapping')!

  constructor(context: AudioContext, options?: Partial<PhaserParamOptions>) {
    super(context, 'phaser', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      parameterData: options,
    })
  }
}
export const PhaserWorkletNode = Destroyable(Resettable(PhaserWorkletNodeBase))
