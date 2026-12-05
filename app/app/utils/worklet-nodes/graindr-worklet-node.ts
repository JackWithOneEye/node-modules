import { Destroyable, Resettable } from './mixins'

export const enum Direction {
  Forward,
  Reverse,
  Alternate,
}

export const enum ToneType {
  Digital,
  Tape,
}

type ParamOptions = {
  dryWetMix: number
  grainSizeMs: number
  pitchShift: number
  fineTune: number
  texture: number
  stretch: number
  shimmer: number
  feedback: number
  hicut: number
  playbackDirection: Direction
  toneType: ToneType
}

class GraindrWorkletNodeBase extends AudioWorkletNode {
  readonly dryWetMix = this.parameters.get('dryWetMix')!
  readonly grainSizeMs = this.parameters.get('grainSizeMs')!
  readonly pitchShift = this.parameters.get('pitchShift')!
  readonly fineTune = this.parameters.get('fineTune')!
  readonly texture = this.parameters.get('texture')!
  readonly stretch = this.parameters.get('stretch')!
  readonly shimmer = this.parameters.get('shimmer')!
  readonly feedback = this.parameters.get('feedback')!
  readonly hiCut = this.parameters.get('hiCut')!
  readonly playbackDirection = this.parameters.get('playbackDirection')!
  readonly toneType = this.parameters.get('toneType')!

  constructor(context: AudioContext, options?: Partial<ParamOptions>) {
    super(context, 'graindr', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      parameterData: options,
    })
  }
}
export const GraindrWorkletNode = Destroyable(Resettable(GraindrWorkletNodeBase))
