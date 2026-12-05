import { Destroyable, Resettable } from './mixins'

type ParamOptions = {
  frequency: number
  algorithm: number
  op1PitchShift: number
  op2PitchShift: number
  op3PitchShift: number
  op4PitchShift: number
  op5PitchShift: number
  op6PitchShift: number
  op1FineTune: number
  op2FineTune: number
  op3FineTune: number
  op4FineTune: number
  op5FineTune: number
  op6FineTune: number
  op1Level: number
  op2Level: number
  op3Level: number
  op4Level: number
  op5Level: number
  op6Level: number
  op1Attack: number
  op2Attack: number
  op3Attack: number
  op4Attack: number
  op5Attack: number
  op6Attack: number
  op1Decay: number
  op2Decay: number
  op3Decay: number
  op4Decay: number
  op5Decay: number
  op6Decay: number
  op1Sustain: number
  op2Sustain: number
  op3Sustain: number
  op4Sustain: number
  op5Sustain: number
  op6Sustain: number
  op1Release: number
  op2Release: number
  op3Release: number
  op4Release: number
  op5Release: number
  op6Release: number
}

class FMVoiceWorkletNodeBase extends AudioWorkletNode {
  // Global parameters
  readonly frequency = this.parameters.get('frequency')!
  readonly algorithm = this.parameters.get('algorithm')!

  // Per-operator pitch shifts
  readonly op1PitchShift = this.parameters.get('op1PitchShift')!
  readonly op2PitchShift = this.parameters.get('op2PitchShift')!
  readonly op3PitchShift = this.parameters.get('op3PitchShift')!
  readonly op4PitchShift = this.parameters.get('op4PitchShift')!
  readonly op5PitchShift = this.parameters.get('op5PitchShift')!
  readonly op6PitchShift = this.parameters.get('op6PitchShift')!

  // Per-operator fine tune
  readonly op1FineTune = this.parameters.get('op1FineTune')!
  readonly op2FineTune = this.parameters.get('op2FineTune')!
  readonly op3FineTune = this.parameters.get('op3FineTune')!
  readonly op4FineTune = this.parameters.get('op4FineTune')!
  readonly op5FineTune = this.parameters.get('op5FineTune')!
  readonly op6FineTune = this.parameters.get('op6FineTune')!

  // Per-operator levels
  readonly op1Level = this.parameters.get('op1Level')!
  readonly op2Level = this.parameters.get('op2Level')!
  readonly op3Level = this.parameters.get('op3Level')!
  readonly op4Level = this.parameters.get('op4Level')!
  readonly op5Level = this.parameters.get('op5Level')!
  readonly op6Level = this.parameters.get('op6Level')!

  // Per-operator ADSR parameters
  readonly op1Attack = this.parameters.get('op1Attack')!
  readonly op2Attack = this.parameters.get('op2Attack')!
  readonly op3Attack = this.parameters.get('op3Attack')!
  readonly op4Attack = this.parameters.get('op4Attack')!
  readonly op5Attack = this.parameters.get('op5Attack')!
  readonly op6Attack = this.parameters.get('op6Attack')!

  readonly op1Decay = this.parameters.get('op1Decay')!
  readonly op2Decay = this.parameters.get('op2Decay')!
  readonly op3Decay = this.parameters.get('op3Decay')!
  readonly op4Decay = this.parameters.get('op4Decay')!
  readonly op5Decay = this.parameters.get('op5Decay')!
  readonly op6Decay = this.parameters.get('op6Decay')!

  readonly op1Sustain = this.parameters.get('op1Sustain')!
  readonly op2Sustain = this.parameters.get('op2Sustain')!
  readonly op3Sustain = this.parameters.get('op3Sustain')!
  readonly op4Sustain = this.parameters.get('op4Sustain')!
  readonly op5Sustain = this.parameters.get('op5Sustain')!
  readonly op6Sustain = this.parameters.get('op6Sustain')!

  readonly op1Release = this.parameters.get('op1Release')!
  readonly op2Release = this.parameters.get('op2Release')!
  readonly op3Release = this.parameters.get('op3Release')!
  readonly op4Release = this.parameters.get('op4Release')!
  readonly op5Release = this.parameters.get('op5Release')!
  readonly op6Release = this.parameters.get('op6Release')!

  constructor(context: AudioContext, options?: Partial<ParamOptions>) {
    super(context, 'fm-voice', {
      numberOfInputs: 3, // trigger, retrigger
      numberOfOutputs: 1,
      outputChannelCount: [2],
      parameterData: options,
    })
  }
}

export const FMVoiceWorkletNode = Destroyable(Resettable(FMVoiceWorkletNodeBase))
