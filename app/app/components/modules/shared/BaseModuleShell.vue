<script lang="ts" setup>
import { NodeToolbar } from '@vue-flow/node-toolbar'
import { Position } from '@vue-flow/core'

export type BaseModuleShellProps = {
  id: string
  type: string
  title?: string
}

const props = defineProps<BaseModuleShellProps>()

const { findNode, updateNodeData } = useVueFlow()
const { commit: historyCommit } = useEditorHistory()
const { duplicateNode, deleteNode, disconnectAll } = useEditorActions()

provide(ParentNodeIdKey, props.id)

const moduleEntry = computed(() => getModuleCatalogEntry(props.type))
const moduleLabel = computed(() => moduleEntry.value?.label ?? props.type)
const moduleIcon = computed(() => moduleEntry.value?.icon ?? 'ph:package')

const isEditing = ref(false)
const isSelected = computed(() => findNode(props.id)?.selected ?? false)

function onTitleCommit(title: string) {
  if (findNode(props.id)) {
    updateNodeData(props.id, { title })
    historyCommit()
  }
}
</script>

<template>
  <section
    class="module-shell flex flex-col rounded-md border border-neutral-400 bg-mist-900 px-1 pb-1 gap-1 shadow-sm transition-[box-shadow,border-color] duration-150"
    :data-node-id="id"
    :data-module-type="type"
  >
    <NodeToolbar
      :is-visible="isSelected || isEditing"
      :position="Position.Top"
      :align="'end'"
      :offset="8"
      class="nodrag"
    >
      <div
        class="flex items-center gap-1 rounded-md border border-neutral-400 bg-neutral-900/90 px-1.5 py-1 shadow-lg backdrop-blur-sm"
      >
        <ModuleActionBar
          @rename="isEditing = true"
          @duplicate="duplicateNode(id)"
          @delete="deleteNode(id)"
          @disconnect-all="disconnectAll(id)"
        />
        <slot name="toolbar" />
      </div>
    </NodeToolbar>

    <header class="flex items-center gap-1 min-w-0">
      <UIcon
        :name="moduleIcon"
        class="text-xs opacity-80 shrink-0"
      />
      <InlineEditableTitle
        :model-value="title || moduleLabel"
        :node-id="id"
        :active="isEditing"
        class="flex-1 min-w-0 text-xs text-white truncate"
        @commit="onTitleCommit"
        @done="isEditing = false"
      />
    </header>

    <slot />
  </section>
</template>

<style>
.vue-flow__node.selected>.module-shell {
  border-color: rgb(255 255 255);
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.6), 0 4px 12px rgba(0, 0, 0, 0.4);
}
</style>
