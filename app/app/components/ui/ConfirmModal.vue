<script lang="ts" setup>
const { open, config, confirming, handleConfirm, handleCancel } = useConfirmModal()

// `config` is cleared as soon as the modal closes; keep showing the last request
// while the close animation runs, so the title and labels do not collapse mid-fade
const shown = shallowRef(config.value)
watch(config, (c) => {
  if (c) {
    shown.value = c
  }
})

function onOpenChange(value: boolean) {
  if (!value) {
    handleCancel()
  }
}
</script>

<template>
  <UModal
    :open="open"
    :title="shown?.title"
    @update:open="onOpenChange"
  >
    <template #body>
      <div class="flex items-start gap-3">
        <UIcon
          name="ph:warning"
          class="w-6 h-6 text-white shrink-0 mt-0.5"
        />
        <p class="text-neutral-300 text-sm">
          {{ shown?.message }}
        </p>
      </div>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2">
        <UButton
          variant="ghost"
          color="neutral"
          label="Cancel"
          @click="handleCancel"
        />
        <!-- the spinner covers the label instead of being added next to it, so the
             button keeps its width and Cancel stays where it is -->
        <UButton
          :color="shown?.confirmVariant ?? 'primary'"
          :disabled="confirming"
          class="relative"
          @click="handleConfirm"
        >
          <span :class="{ invisible: confirming }">{{ shown?.confirmLabel ?? 'Confirm' }}</span>
          <UIcon
            v-if="confirming"
            name="lucide:loader-circle"
            class="absolute inset-0 m-auto size-5 animate-spin"
          />
        </UButton>
      </div>
    </template>
  </UModal>
</template>
