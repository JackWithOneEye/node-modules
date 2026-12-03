<script lang="ts" setup>
const store = useDataStore()
const toast = useToast()
const { confirm: showConfirm } = useConfirmModal()
const confirmDiscard = useConfirmDiscard()
const route = useRoute()

watch(() => route.path, (path) => {
  if (path === '/patches/new' && store.currentPatchId !== 'new') {
    store.resetForNewPatch()
  }
}, { immediate: true })
const { canUndo, canRedo, undo, redo } = useEditorHistory()
const { copy, paste, duplicate, deleteSelection } = useEditorClipboard()
const { open: openQuickAdd, visible: quickAddVisible } = useQuickAdd()
const { getNodes, getEdges } = useEditorFlow()

const showOpenDialog = ref(false)
const showSaveAsDialog = ref(false)
const importInput = ref<HTMLInputElement>()
const infoModalRef = ref<{ open: () => void, toggle: () => void } | null>(null)

const statusLabel = computed(() => {
  // a patch that was never saved must not claim to be "Saved"
  if (store.currentPatchId === 'new' && store.saveState === 'saved') {
    return 'Not saved'
  }
  switch (store.saveState) {
    case 'saved': return 'Saved'
    case 'dirty': return 'Unsaved changes'
    case 'saving': return 'Saving…'
    case 'error': return 'Error'
    default: return ''
  }
})

async function saveData() {
  if (!store.currentPatchId || store.saveState === 'saving') {
    return
  }
  await store.save()
  if (store.saveState === 'saved') {
    toast.add({ color: 'success', title: 'Saved', description: `Saved "${store.currentPatchName}"`, duration: 3000 })
  }
  else if (store.saveState === 'error') {
    toast.add({ color: 'error', title: 'Save failed', description: `Could not save "${store.currentPatchName}"`, duration: 5000 })
  }
}

async function newPatch() {
  if (await confirmDiscard()) {
    await store.newPatch()
  }
}

async function chooseImportFile() {
  if (await confirmDiscard()) {
    importInput.value?.click()
  }
}

function onBeforeUnload(e: BeforeUnloadEvent) {
  if (store.dirty) {
    e.preventDefault()
  }
}

async function onImportFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) {
    return
  }
  try {
    await store.importPatch(file)
    toast.add({ color: 'success', title: 'Imported', description: `Imported "${file.name}"`, duration: 3000 })
  }
  catch (e) {
    toast.add({ color: 'error', title: 'Import failed', description: e instanceof Error ? e.message : 'Unknown error', duration: 5000 })
  }
  input.value = ''
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false
  }
  if (target.isContentEditable) {
    return true
  }
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

const patchOpen = computed(() => !!store.currentPatchId)
const canDelete = computed(() => !!store.currentPatchId && store.currentPatchId !== 'new')

function confirmDeleteCurrentPatch() {
  if (!canDelete.value) {
    return
  }
  showConfirm({
    title: 'Delete Patch',
    message: `Are you sure you want to delete "${store.currentPatchName}"? This cannot be undone.`,
    confirmLabel: 'Delete',
    confirmVariant: 'error',
    onConfirm: async () => {
      try {
        await store.deletePatch(store.currentPatchId!)
      }
      catch {
        toast.add({ color: 'error', title: 'Delete failed', description: `Could not delete "${store.currentPatchName}"`, duration: 5000 })
        return
      }
      toast.add({ color: 'success', title: 'Deleted', description: 'Patch deleted', duration: 3000 })
    },
  })
}

function selectAllModules() {
  for (const n of getNodes.value) {
    n.selected = true
  }
  for (const edge of getEdges.value) {
    edge.selected = false
  }
}

function onShortcut(e: KeyboardEvent) {
  // save also works while typing, e.g. right after renaming the patch
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 's') {
    e.preventDefault()
    void saveData()
    return
  }

  // the quick-add palette handles its own keys while it is open
  if (isTypingTarget(e.target) || quickAddVisible.value) {
    return
  }

  if (e.key === 'Delete' && !(e.metaKey || e.ctrlKey || e.altKey)) {
    e.preventDefault()
    deleteSelection()
    return
  }

  if (e.key === '?') {
    e.preventDefault()
    infoModalRef.value?.toggle()
    return
  }

  if (!(e.metaKey || e.ctrlKey)) {
    return
  }
  const k = e.key.toLowerCase()
  if (k === 'z' && !e.shiftKey) {
    e.preventDefault()
    undo()
  }
  else if ((k === 'z' && e.shiftKey) || k === 'y') {
    e.preventDefault()
    redo()
  }
  else if (k === 'c') {
    e.preventDefault()
    copy()
  }
  else if (k === 'v') {
    e.preventDefault()
    paste()
  }
  else if (k === 'd') {
    e.preventDefault()
    duplicate()
  }
  else if (k === 'a') {
    e.preventDefault()
    selectAllModules()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onShortcut)
  window.addEventListener('beforeunload', onBeforeUnload)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onShortcut)
  window.removeEventListener('beforeunload', onBeforeUnload)
})
</script>

<template>
  <div class="flex flex-col min-h-screen">
    <header class="h-12 z-10 bg-neutral-950 border-b-2 border-neutral-700 flex items-center px-3 gap-2 shrink-0">
      <!-- Left zone -->
      <div class="flex items-center gap-2 flex-1 min-w-0">
        <!-- this layout only serves patch routes: the editing controls are always
             laid out and disabled while no patch is open (loading, not found), so
             the toolbar keeps its size when the patch arrives -->
        <ModuleDropdown :disabled="!patchOpen" />
        <UButton
          icon="ph:plus"
          variant="ghost"
          color="neutral"
          size="md"
          :disabled="!patchOpen"
          @click="openQuickAdd()"
        >
          <span class="hidden [@media(min-width:1200px)]:inline">Add</span>
        </UButton>
        <div class="h-5 w-px bg-neutral-800" />
        <UInput
          v-model="store.currentPatchName"
          :disabled="!patchOpen"
          variant="none"
          :ui="{ base: 'w-36 lg:w-48 text-sm py-1 px-2 bg-neutral-900 border border-neutral-700 text-neutral-200 placeholder-neutral-500 h-8 rounded' }"
          @keydown.enter="($event.target as HTMLInputElement).blur()"
        />
        <span
          v-if="store.currentPatchId"
          class="text-xs leading-none rounded-sm px-1.5 py-0.5 whitespace-nowrap"
          :class="{
            'bg-neutral-800 text-neutral-500': store.saveState === 'saved' || store.saveState === 'saving',
            'bg-amber-900/40 text-amber-400': store.saveState === 'dirty',
            'bg-red-900/40 text-red-400': store.saveState === 'error',
          }"
        >{{ statusLabel }}</span>
      </div>

      <!-- Right zone -->
      <div class="flex items-center gap-1">
        <ToolbarButton
          icon="ph:arrow-bend-up-left"
          label="Undo"
          :disabled="!patchOpen || !canUndo"
          @click="undo"
        />
        <ToolbarButton
          icon="ph:arrow-bend-up-right"
          label="Redo"
          :disabled="!patchOpen || !canRedo"
          @click="redo"
        />
        <div class="h-5 w-px bg-neutral-800 mx-1" />

        <!-- Desktop file buttons -->
        <div class="hidden md:flex items-center gap-1">
          <ToolbarButton
            icon="ph:file"
            label="New"
            @click="newPatch"
          />
          <ToolbarButton
            icon="ph:folder-open"
            label="Open"
            @click="showOpenDialog = true"
          />
          <SaveDropdown
            :disabled="!patchOpen"
            @save="saveData"
            @save-as="showSaveAsDialog = true"
          />
          <ActionsDropdown
            :can-delete="canDelete"
            @copy="store.copyCurrentPatch()"
            @import="chooseImportFile"
            @export="store.exportPatch()"
            @delete="confirmDeleteCurrentPatch"
          />
        </div>

        <!-- Mobile file dropdown -->
        <FileDropdown
          class="md:hidden"
          :has-patch="patchOpen"
          :can-delete="canDelete"
          @new-patch="newPatch"
          @open-patch="showOpenDialog = true"
          @save-patch="saveData"
          @save-as-patch="showSaveAsDialog = true"
          @copy-patch="store.copyCurrentPatch()"
          @import-patch="chooseImportFile"
          @export-patch="store.exportPatch()"
          @delete-patch="confirmDeleteCurrentPatch"
        />

        <div class="h-5 w-px bg-neutral-800 mx-1" />
        <PlayButton :disabled="!patchOpen" />
        <div class="h-5 w-px bg-neutral-800 mx-1" />
        <ThemeSwitcher />
        <UButton
          icon="ph:question"
          variant="outline"
          color="neutral"
          size="md"
          class="rounded-full w-9 h-9 p-0 justify-center"
          title="Keyboard shortcuts (?)"
          @click="infoModalRef?.open()"
        />
      </div>
    </header>

    <input
      ref="importInput"
      type="file"
      accept=".json"
      class="hidden"
      @change="onImportFile"
    >

    <PatchOpenDialog
      :visible="showOpenDialog"
      @update:visible="showOpenDialog = $event"
    />
    <PatchSaveAsDialog
      :visible="showSaveAsDialog"
      @update:visible="showSaveAsDialog = $event"
    />

    <slot />
    <QuickAddPalette v-if="store.currentPatchId" />
    <InfoModal ref="infoModalRef" />
  </div>
</template>
