import type { Edge, Node } from '@xyflow/vue'

/**
 * In-memory copy/paste/duplicate for editor selections.
 *
 * `attach({ audioConnect })` must be called once from the editor root.
 * After that, `copy()` / `paste()` / `duplicate()` / `deleteSelection()`
 * can be invoked from anywhere.
 *
 * Pasted nodes get fresh UUIDs and a small position offset so they
 * don't perfectly overlap their originals. Edges between copied nodes
 * are preserved (with new ids); edges that referenced an unselected
 * node are dropped.
 */

type Clipboard = {
  nodes: Array<Pick<Node, 'id' | 'type' | 'position' | 'data'>>
  edges: Array<Pick<Edge, 'id' | 'source' | 'target' | 'sourceHandle' | 'targetHandle'> & Partial<Pick<Edge, 'data' | 'style'>>>
}

const buffer = ref<Clipboard | null>(null)

type AttachedFlow = {
  getNodes: () => readonly Node[]
  getEdges: () => readonly Edge[]
  addNodes: (nodes: Node[]) => void
  addEdges: (edges: Edge[]) => void
  removeNodes: (ids: string[]) => void
  removeEdges: (ids: string[]) => void
  selectOnly: (nodes: Node[]) => void
  onNodesInitialized: (cb: () => void) => { off: () => void }
  audioConnect: AudioWire
}
let attached: AttachedFlow | null = null
const pendingPasteOffs = new Set<() => void>()

const PASTE_OFFSET = 32

function selectedSnapshot(): Clipboard | null {
  if (!attached) {
    return null
  }
  const ids = new Set<string>()
  const nodes: Clipboard['nodes'] = []
  for (const n of attached.getNodes()) {
    if (!n.selected) {
      continue
    }
    ids.add(n.id)
    nodes.push({
      id: n.id,
      type: n.type,
      position: { x: n.position.x, y: n.position.y },
      data: clone(n.data),
    })
  }
  if (nodes.length === 0) {
    return null
  }
  // Keep only edges fully inside the selection.
  const edges: Clipboard['edges'] = []
  for (const e of attached.getEdges()) {
    if (ids.has(e.source) && ids.has(e.target)) {
      const clipEdge: Clipboard['edges'][number] = {
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle,
        targetHandle: e.targetHandle,
      }
      if (e.data) {
        clipEdge.data = clone(e.data)
      }
      if (e.style) {
        clipEdge.style = clone(e.style)
      }
      edges.push(clipEdge)
    }
  }
  return { nodes, edges }
}

function pasteClipboard(clip: Clipboard) {
  if (!attached || clip.nodes.length === 0) {
    return
  }

  // Map original ids to new uuids so edges stay valid.
  const idMap = new Map(clip.nodes.map(n => [n.id, crypto.randomUUID()]))

  const newNodes: Node[] = clip.nodes.map(n => ({
    id: idMap.get(n.id)!,
    type: n.type,
    position: { x: n.position.x + PASTE_OFFSET, y: n.position.y + PASTE_OFFSET },
    data: clone(n.data),
  }))
  const expectedIds = new Set(newNodes.map(n => n.id))

  const newEdges: Edge[] = []
  for (const e of clip.edges) {
    const newEdge: Edge = {
      id: crypto.randomUUID(),
      source: idMap.get(e.source)!,
      target: idMap.get(e.target)!,
      sourceHandle: e.sourceHandle,
      targetHandle: e.targetHandle,
    }
    if (e.data) {
      newEdge.data = clone(e.data)
    }
    if (e.style) {
      newEdge.style = clone(e.style)
    }
    newEdges.push(newEdge)
  }

  attached.addNodes(newNodes)
  attached.addEdges(newEdges)

  // Commit history immediately so that an undo pressed the next
  // moment (before nodes have finished mounting) still rolls back
  // this paste.
  const { commit } = useEditorHistory()
  commit()

  // Schedule audio re-wire once the new nodes have mounted and
  // registered themselves in the audio store. Each paste tracks its
  // own listener — multiple pending pastes coexist and only invalid
  // ones (editor detached, our nodes missing) bail out.
  const flowRef = attached
  const { off } = flowRef.onNodesInitialized(() => {
    off()
    pendingPasteOffs.delete(off)
    if (attached !== flowRef || !expectedIds.isSubsetOf(new Set(flowRef.getNodes().map(n => n.id)))) {
      return
    }
    for (const e of newEdges) {
      if (!e.sourceHandle || !e.targetHandle) {
        continue
      }
      flowRef.audioConnect(e.source, e.sourceHandle, e.target, e.targetHandle)
    }
  })
  pendingPasteOffs.add(off)

  // Select the freshly pasted nodes & clear any stale edge selection
  // so an immediate Delete only affects the paste.
  attached.selectOnly(newNodes)
}

function copy() {
  const snap = selectedSnapshot()
  if (snap) {
    buffer.value = snap
  }
}

function paste() {
  if (!buffer.value) {
    return
  }
  pasteClipboard(buffer.value)
}

function duplicate() {
  const snap = selectedSnapshot()
  if (snap) {
    buffer.value = snap
    pasteClipboard(snap)
  }
}

function deleteSelection() {
  if (!attached) {
    return
  }
  const nodeIds = attached.getNodes().filter(n => n.selected).map(n => n.id)
  if (nodeIds.length > 0) {
    attached.removeNodes(nodeIds)
  }
  const edgeIds = attached.getEdges().filter(e => e.selected).map(e => e.id)
  if (edgeIds.length > 0) {
    attached.removeEdges(edgeIds)
  }
}

function detach() {
  for (const off of pendingPasteOffs) {
    off()
  }
  pendingPasteOffs.clear()
  attached = null
}

export function useEditorClipboard() {
  function attach(opts: { audioConnect: AudioWire }) {
    detach()
    const flow = useVueFlow()
    attached = {
      getNodes: () => flow.getNodes.value,
      getEdges: () => flow.getEdges.value,
      addNodes: nodes => flow.addNodes(nodes),
      addEdges: edges => flow.addEdges(edges),
      removeNodes: ids => flow.removeNodes(ids),
      removeEdges: ids => flow.removeEdges(ids),
      selectOnly: (nodes) => {
        // selection changes, not in-place `selected` writes: Vue Flow does not track those
        flow.removeSelectedNodes()
        flow.removeSelectedEdges()
        flow.addSelectedNodes(nodes)
      },
      onNodesInitialized: cb => flow.onNodesInitialized(cb),
      audioConnect: opts.audioConnect,
    }
  }

  return {
    copy,
    paste,
    duplicate,
    deleteSelection,
    attach,
    detach,
  }
}
