import type { UnwrapRef } from 'vue'

export const useParam = <T>(name: string, defaultValue: T, onChange?: (value: UnwrapRef<T>) => void) => {
  const param = ref(defaultValue)
  const { node: { id } } = useNode()
  const { updateNodeData } = useVueFlow()
  watch(param, (curr, prev) => {
    if (curr !== prev) {
      onChange?.(curr)
      updateNodeData(id, { [name]: curr })
    }
  })
  return param
}
