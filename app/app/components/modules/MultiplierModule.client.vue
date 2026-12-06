<script lang="ts" setup>
export type MultiplierModuleProps = {
  id: string
  type: string
  title?: string
}
const props = withDefaults(defineProps<MultiplierModuleProps>(), {
  title: 'Multiplier',
})
const store = useAudioContextStore()
const multiplierNode = new MultiplierWorkletNode(store.getAudioContext())

store.registerModule(props.id, {
  meta: { id: props.id, type: props.type },
  getSource: () => ({ node: multiplierNode, outputIndex: 0 }),
  getTarget: {
    input1: { type: 'audioNode', node: multiplierNode, inputIndex: 0 },
    input2: { type: 'audioNode', node: multiplierNode, inputIndex: 1 },
  },
})

onUnmounted(() => {
  multiplierNode.destroy()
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
        :ports="[
          { id: 'input1', label: 'in1', signal: 'audio' },
          { id: 'input2', label: 'in2', signal: 'audio' },
        ]"
      />
      <ModulePortRail
        position="right"
        :ports="[{ id: 'output', label: 'out', signal: 'audio' }]"
      />
    </div>
  </BaseModuleShell>
</template>
