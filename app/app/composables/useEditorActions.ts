/**
 * Centralized editor actions for toolbar buttons and context menus.
 *
 * Wraps Vue Flow + clipboard + history into one composable so that
 * toolbar buttons, keyboard shortcuts, and future context menus all
 * call the same code paths.
 */

export function useEditorActions() {
  const { getNode, getEdges, getSelectedNodes, removeNodes, removeEdges, removeSelectedEdges, addSelectedNodes } = useVueFlow()
  const { duplicate } = useEditorClipboard()

  function duplicateNode(nodeId: string) {
    const node = getNode(nodeId)
    if (node && !node.selected) {
      // duplicate it along with the current selection, without selected edges
      removeSelectedEdges()
      addSelectedNodes([...getSelectedNodes.value, node])
    }
    duplicate()
  }

  function deleteNode(nodeId: string) {
    removeNodes([nodeId])
  }

  function disconnectAll(nodeId: string) {
    const ids = getEdges.value.filter(e => e.source === nodeId || e.target === nodeId).map(e => e.id)
    if (ids.length > 0) {
      removeEdges(ids)
    }
  }

  return { duplicateNode, deleteNode, disconnectAll }
}
