<script lang="ts" setup>
export type DelayLineModuleProps = {
  id: string
  type: string
  title?: string
  delayTime?: number // seconds
}

const props = withDefaults(defineProps<DelayLineModuleProps>(), {
  title: 'Delay Line',
  delayTime: 0.1,
})

const store = useAudioContextStore()
const delayNode = new DelayNode(store.getAudioContext(), {
  maxDelayTime: 2,
  delayTime: props.delayTime,
})

const delayTime = useParam('delayTime', props.delayTime, value => store.setParamValue(delayNode.delayTime, value, 'lin'))

store.registerModule(props.id, {
  meta: { id: props.id, type: props.type },
  getSource: () => ({ node: delayNode, outputIndex: 0 }),
  getTarget: {
    input: { type: 'audioNode', inputIndex: 0, node: delayNode },
    delayTime: { type: 'param', param: delayNode.delayTime },
  },
})

onUnmounted(() => {
  delayNode.disconnect()
  store.unregisterModule(props.id)
})
</script>

<template>
  <BaseModuleShell
    :id="id"
    :type="type"
    :title="props.title"
  >
    <div class="flex">
      <ModulePortRail
        position="left"
        :ports="[{ id: 'input', label: 'in', signal: 'audio' }]"
      />
      <WithHandle
        handle-id="delayTime"
        handle-signal="cv"
      >
        <KnobInput
          v-model="delayTime"
          label="delay"
          :min="0"
          :max="2"
          :step="0.01"
          :format-fn="(v) => `${(v * 1000).toFixed()}ms`"
        />
      </WithHandle>
      <ModulePortRail
        position="right"
        :ports="[{ id: 'output', label: 'out', signal: 'audio' }]"
      />
    </div>
  </BaseModuleShell>
</template>
