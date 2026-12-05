<script lang="ts" setup>
import KnobInput from '~/components/ui/KnobInput.vue'

export type ParamControllerProps = {
  name: string
  defaultValue: number
  label: string
  min: number
  max: number

  centerLabel?: boolean
  scalingFactor?: number
  step?: number
  unit?: string
}
const props = withDefaults(defineProps<ParamControllerProps>(), {
  centerLabel: false,
  scalingFactor: 1,
  step: 1,
  unit: '',
})
const emit = defineEmits<{ (e: 'onChange', value: number): void }>()

const [paramRef] = useAudioParam(props.name, props.defaultValue, value => emit('onChange', value), linearConverter(props.scalingFactor))
// show as many decimals as the step has, so e.g. a 0.01 step is not rounded to whole numbers
const decimals = (String(props.step).split('.')[1] ?? '').length
</script>

<template>
  <div class="flex flex-col items-center">
    <KnobInput
      v-model="paramRef"
      :label="label"
      :center-label="centerLabel"
      :size="60"
      :min="min"
      :max="max"
      :step="step"
      :format-fn="(v) => v.toFixed(decimals) + unit"
    />
  </div>
</template>
