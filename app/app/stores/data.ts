import type { Node, Edge, Viewport, VueFlowInstance } from '@xyflow/vue'

// Vue Flow state that is not part of a patch: UI state, plus fields that
// Vue Flow 1 filled in and stored in patches (edge endpoint coordinates,
// default edge type and label, node `initialized`). The editor uses neither
// edge types nor labels.
const TRANSIENT_NODE_KEYS = new Set(['selected', 'dragging', 'resizing', 'measured', 'initialized'])
const TRANSIENT_EDGE_KEYS = new Set(['selected', 'sourceX', 'sourceY', 'targetX', 'targetY', 'type', 'label'])

function withoutKeys<T extends object>(element: T, keys: Set<string>): T {
  return Object.fromEntries(Object.entries(element).filter(([key]) => !keys.has(key))) as T
}

export type ImportData = { nodes: Node[], edges: Edge[], viewport?: Viewport }

/**
 * Save state of the open patch. `baseline` is the hash of the content last
 * loaded or saved; edits are compared against it.
 *
 * - untracked: a patch is loading; no baseline yet, edits are not compared
 * - saved / dirty: the patch matches / differs from the baseline
 * - saving: a save request is in flight; `dirty` tracks edits meanwhile
 * - error: the last save failed; `dirty` tracks unsaved edits
 *
 * Transitions: `patchLoadStarted` → untracked, `markClean` → saved, an edit
 * → `onEdit` (saved ⇄ dirty), `save`/`saveAs` → saving → saved | dirty (edits
 * made during the request) | error. A save is refused while one is in flight.
 */
export type SaveStatus
  = | { kind: 'untracked' }
    | { kind: 'saved', baseline: string }
    | { kind: 'dirty', baseline: string }
    | { kind: 'saving', baseline: string | null, dirty: boolean }
    | { kind: 'error', baseline: string | null, dirty: boolean }

export const useDataStore = defineStore('data', () => {
  /** The editor's flow, attached by the editor layout while it is mounted. */
  const flow = shallowRef<VueFlowInstance | null>(null)
  const nodes = computed(() => flow.value?.getNodes.value ?? [])
  const edges = computed(() => flow.value?.getEdges.value ?? [])

  function attachFlow(instance: VueFlowInstance) {
    flow.value = instance
  }
  function detachFlow(instance: VueFlowInstance) {
    if (flow.value === instance) {
      flow.value = null
    }
  }

  /** The open patch's content, detached from the editor. */
  function toObject(): ImportData {
    if (!flow.value) {
      return { nodes: [], edges: [] }
    }
    const { nodes, edges, viewport } = flow.value.toObject()
    return JSON.parse(JSON.stringify({
      nodes: nodes.map(n => withoutKeys(n, TRANSIENT_NODE_KEYS)),
      edges: edges.map(e => withoutKeys(e, TRANSIENT_EDGE_KEYS)),
      viewport,
    }))
  }

  const currentPatchId = ref<string | null>(null)
  const currentPatchName = ref('New patch')
  const patches = ref<{ id: string, name: string, updatedAt: string }[]>([])
  const sortedPatches = computed(() => patches.value.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
  const saveStatus = shallowRef<SaveStatus>({ kind: 'untracked' })
  /** What the toolbar shows; an untracked (loading) patch counts as saved. */
  const saveState = computed(() => saveStatus.value.kind === 'untracked' ? 'saved' : saveStatus.value.kind)
  /** Whether replacing the open patch would lose edits. */
  const dirty = computed(() => {
    const s = saveStatus.value
    return s.kind === 'dirty' || ((s.kind === 'saving' || s.kind === 'error') && s.dirty)
  })
  const pendingImportData = shallowRef<ImportData | null>(null)

  function patchBody(name: string, obj: ImportData) {
    return { name, nodes: obj.nodes, edges: obj.edges, viewport: obj.viewport }
  }

  function hashOf(name: string, obj: ImportData): string {
    return JSON.stringify(
      patchBody(name, obj),
      // drags leave transient fields such as `distance` on node positions
      (key, value) => key === 'position' ? { x: value.x, y: value.y } : value,
    )
  }

  function computeHash(): string {
    return hashOf(currentPatchName.value, toObject())
  }

  function baselineOf(s: SaveStatus): string | null {
    return s.kind === 'untracked' ? null : s.baseline
  }

  /** The loading patch only exists in memory (copied or imported), so it starts unsaved. */
  let loadingUnsavedContent = false

  function patchLoadStarted(unsavedContent = false) {
    loadingUnsavedContent = unsavedContent
    saveStatus.value = { kind: 'untracked' }
  }

  function markClean() {
    if (loadingUnsavedContent) {
      loadingUnsavedContent = false
      // no stored version to return to: stays dirty until saved
      saveStatus.value = { kind: 'dirty', baseline: '' }
      return
    }
    saveStatus.value = { kind: 'saved', baseline: computeHash() }
  }

  function onEdit() {
    const s = saveStatus.value
    if (s.kind === 'untracked' || s.baseline === null) {
      return
    }
    const changed = computeHash() !== s.baseline
    if (s.kind === 'saving' || s.kind === 'error') {
      if (s.dirty !== changed) {
        saveStatus.value = { ...s, dirty: changed }
      }
      return
    }
    // reverting the edits makes the patch clean again
    const kind = changed ? 'dirty' : 'saved'
    if (s.kind !== kind) {
      saveStatus.value = { kind, baseline: s.baseline }
    }
  }

  function saveStarted() {
    saveStatus.value = { kind: 'saving', baseline: baselineOf(saveStatus.value), dirty: dirty.value }
  }

  /** `sentHash` is what the request stored; edits made meanwhile stay dirty. */
  function saveSucceeded(sentHash: string) {
    saveStatus.value = computeHash() === sentHash
      ? { kind: 'saved', baseline: sentHash }
      : { kind: 'dirty', baseline: sentHash }
  }

  function saveFailed() {
    saveStatus.value = { kind: 'error', baseline: baselineOf(saveStatus.value), dirty: dirty.value }
  }

  watch([nodes, edges, currentPatchName], onEdit, { deep: true })

  async function fetchPatchList() {
    try {
      patches.value = await $fetch('/api/patches')
    }
    catch {
      patches.value = []
    }
  }

  async function save() {
    if (!currentPatchId.value || saveStatus.value.kind === 'saving') {
      return
    }
    saveStarted()
    let navigateToUrl: string | null = null
    const obj = toObject()
    const sentHash = hashOf(currentPatchName.value, obj)
    try {
      const isNew = currentPatchId.value === 'new'
      const res = await $fetch<{ id: string }>(isNew ? '/api/patches' : `/api/patches/${currentPatchId.value}`, {
        method: 'post',
        body: patchBody(currentPatchName.value, obj),
      })
      if (isNew) {
        currentPatchId.value = res.id
        navigateToUrl = `/patches/${res.id}`
      }
      saveSucceeded(sentHash)
      await fetchPatchList()
    }
    catch {
      saveFailed()
    }
    if (navigateToUrl) {
      await navigateTo(navigateToUrl, { replace: true })
    }
  }

  async function saveAs(name: string): Promise<string | null> {
    if (saveStatus.value.kind === 'saving') {
      return null
    }
    saveStarted()
    try {
      const obj = toObject()
      const sentHash = hashOf(name, obj)
      const created = await $fetch('/api/patches', { method: 'post', body: patchBody(name, obj) })
      currentPatchId.value = created.id
      currentPatchName.value = name
      saveSucceeded(sentHash)
      await fetchPatchList()
      return created.id
    }
    catch {
      saveFailed()
      return null
    }
  }

  /** `null`: nothing is open (loading another patch, or it was not found / deleted). */
  function resetPatch(id: 'new' | null) {
    currentPatchId.value = id
    currentPatchName.value = 'New patch'
    flow.value?.setNodes([])
    flow.value?.setEdges([])
    pendingImportData.value = null
    patchLoadStarted()
  }
  const resetForNewPatch = () => resetPatch('new')
  const closePatch = () => resetPatch(null)

  async function newPatch() {
    resetForNewPatch()
    await navigateTo('/patches/new', { replace: true })
  }

  async function exportPatch() {
    if (!currentPatchId.value) {
      return
    }
    const data = { version: 1, ...patchBody(currentPatchName.value, toObject()) }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${currentPatchName.value.replace(/\s+/g, '_')}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function importPatch(file: File) {
    const text = await file.text()
    let parsed: Record<string, unknown>
    try {
      parsed = JSON.parse(text)
    }
    catch {
      throw new Error('Invalid JSON')
    }
    if (parsed.version !== 1 || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
      throw new Error('Invalid patch file format')
    }
    await openUnsaved(
      { nodes: parsed.nodes as Node[], edges: parsed.edges as Edge[], viewport: parsed.viewport as Viewport | undefined },
      (parsed.name as string) ?? 'Imported Patch',
    )
  }

  /** Opens in-memory content (imported or copied) as a new, unsaved patch. */
  async function openUnsaved(data: ImportData, name: string) {
    pendingImportData.value = data
    currentPatchId.value = 'new'
    currentPatchName.value = name
    patchLoadStarted(true)
    await navigateTo('/patches/new', { replace: true })
  }

  /** Throws when the server could not delete the patch. */
  async function deletePatch(id: string) {
    await $fetch(`/api/patches/${id}`, { method: 'delete' })
    await fetchPatchList()
    if (currentPatchId.value === id) {
      closePatch()
      await navigateTo('/', { replace: true })
    }
  }

  async function copyCurrentPatch() {
    if (!currentPatchId.value) {
      return
    }
    await openUnsaved(toObject(), `Copy of ${currentPatchName.value}`)
  }

  return {
    currentPatchId,
    currentPatchName,
    patches,
    sortedPatches,
    dirty,
    saveState,
    fetchPatchList,
    save,
    saveAs,
    newPatch,
    resetForNewPatch,
    closePatch,
    patchLoadStarted,
    markClean,
    exportPatch,
    importPatch,
    deletePatch,
    copyCurrentPatch,
    pendingImportData,
    attachFlow,
    detachFlow,
  }
})
