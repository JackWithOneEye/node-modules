<script lang="ts" setup>
const visible = defineModel<boolean>('open', { default: false })

const sections = [
  { title: 'Palette', rows: [{ label: 'Open QuickAdd palette', keys: ['A', '/', '⌘K'] }] },
  { title: 'Patch', rows: [{ label: 'Save', keys: ['⌘S'] }] },
  { title: 'History', rows: [{ label: 'Undo', keys: ['⌘Z'] }, { label: 'Redo', keys: ['⇧⌘Z', '⌘Y'] }] },
  {
    title: 'Editing',
    rows: [
      { label: 'Select all modules', keys: ['⌘A'] },
      { label: 'Copy selection', keys: ['⌘C'] },
      { label: 'Paste', keys: ['⌘V'] },
      { label: 'Duplicate selection', keys: ['⌘D'] },
      { label: 'Delete selection', keys: ['Delete'] },
    ],
  },
]
</script>

<template>
  <UModal
    v-model:open="visible"
    :close="false"
  >
    <template #body>
      <div class="flex flex-col">
        <div class="flex items-center justify-between border-b border-white/20 px-4 py-3">
          <h2 class="text-sm font-semibold text-white">
            Keyboard Shortcuts
          </h2>
          <UButton
            icon="ph:x"
            variant="ghost"
            color="neutral"
            size="xs"
            class="justify-center"
            @click="() => { visible = false }"
          />
        </div>
        <div class="px-4 py-4 space-y-4 max-h-[32rem] overflow-y-auto">
          <section
            v-for="section in sections"
            :key="section.title"
          >
            <h3 class="text-[10px] font-medium text-neutral-500 uppercase tracking-wide mb-2">
              {{ section.title }}
            </h3>
            <div class="space-y-1.5 text-sm text-neutral-300">
              <div
                v-for="row in section.rows"
                :key="row.label"
                class="flex justify-between items-center"
              >
                <span>{{ row.label }}</span>
                <div
                  v-if="row.keys.length > 1"
                  class="flex gap-1"
                >
                  <kbd
                    v-for="key in row.keys"
                    :key="key"
                    class="px-1.5 py-0.5 bg-neutral-800 rounded text-xs font-mono"
                  >{{ key }}</kbd>
                </div>
                <kbd
                  v-else
                  class="px-1.5 py-0.5 bg-neutral-800 rounded text-xs font-mono"
                >{{ row.keys[0] }}</kbd>
              </div>
            </div>
          </section>
        </div>
        <div class="border-t border-white/20 px-4 py-2 text-[0.65rem] font-mono text-white/40 text-center">
          Press <kbd class="px-1 bg-neutral-800 rounded">?</kbd> to toggle this dialog
        </div>
      </div>
    </template>
  </UModal>
</template>
