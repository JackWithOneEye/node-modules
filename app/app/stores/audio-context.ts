export const useAudioContextStore = defineStore('audioContextStore', () => {
  const audioContext = ref<AudioContext>()
  /** Mirrors `audioContext.state`; `closed` also means there is no context. */
  const state = ref<AudioContextState>('closed')
  /** A suspend/resume in flight; further toggles wait for it instead of racing it. */
  let transition: Promise<void> | null = null
  const moduleRegistry = ref<Map<string, ModuleRegistration>>(new Map())

  function syncState(this: AudioContext) {
    if (this === audioContext.value) {
      state.value = this.state
    }
  }

  async function init() {
    const ctx = new AudioContext({ latencyHint: 0 })
    try {
      await ctx.audioWorklet.addModule('/api/audio-processors-script')
    }
    catch (e) {
      void ctx.close()
      throw e
    }
    audioContext.value = ctx
    transition = null
    // the browser can also suspend or interrupt the context on its own
    ctx.addEventListener('statechange', syncState)
    state.value = ctx.state
  }

  async function destroy() {
    const ctx = audioContext.value!
    // Clear now: by the time close() resolves a new editor may have
    // initialised and registered its modules.
    moduleRegistry.value.clear()
    state.value = 'closed'
    await ctx.close()
  }

  function getAudioContext() {
    return audioContext.value!
  }

  function suspend() {
    return enqueue(() => transitionTo('suspended'))
  }

  function resume() {
    return enqueue(() => transitionTo('running'))
  }

  /** Runs `fn` after the transition in flight, even if that one failed. */
  function enqueue(fn: () => Promise<void>) {
    const t = (transition ?? Promise.resolve()).catch(() => {}).then(fn)
    transition = t
    // only the newest transition may clear the queue; an earlier one
    // settling must not let the next call skip a transition still running
    void t.catch(() => {}).finally(() => {
      if (transition === t) {
        transition = null
      }
    })
    return t
  }

  async function transitionTo(target: 'suspended' | 'running') {
    if (audioContext.value!.state === 'closed' || audioContext.value!.state === target) {
      return
    }
    await (target === 'suspended' ? audioContext.value!.suspend() : audioContext.value!.resume())
    for (const { onSuspend, onResume } of moduleRegistry.value.values()) {
      try {
        (target === 'suspended' ? onSuspend : onResume)?.()
      }
      catch (e) {
        console.warn(e)
      }
    }
    state.value = audioContext.value!.state
  }

  function setParamValue(param: AudioParam, value: number, ramp: Ramp = 'none', rampTime = 0.5) {
    internalSetParamValue(param, value, ramp, audioContext.value!.currentTime, rampTime)
  }

  function setMultipleParamValues(...args: Parameters<typeof setParamValue>[]) {
    const currentTime = audioContext.value!.currentTime
    for (const [param, value, ramp, rampTime] of args) {
      internalSetParamValue(param, value, ramp ?? 'none', currentTime, rampTime ?? 0.5)
    }
  }

  function internalSetParamValue(param: AudioParam, value: number, ramp: Ramp, currentTime: number, rampTime: number) {
    const clampedVal = Math.max(param.minValue, Math.min(param.maxValue, value))
    // the newest value wins: drop ramps still pending from earlier changes
    param.cancelScheduledValues(currentTime)
    if (ramp === 'none') {
      param.setValueAtTime(clampedVal, currentTime)
      return
    }
    if (ramp === 'pulse') {
      param.setValueAtTime(clampedVal, currentTime)
        .setValueAtTime(0, currentTime + (2 / audioContext.value!.sampleRate))
      return
    }

    param.setValueAtTime(param.value, currentTime)
    if (ramp === 'exp') {
      param.exponentialRampToValueAtTime(clampedVal, currentTime + rampTime)
      return
    }
    if (ramp === 'lin') {
      param.linearRampToValueAtTime(clampedVal, currentTime + rampTime)
      return
    }
  }

  function registerModule(id: string, registration: ModuleRegistration) {
    console.log(`register module ${id} of type ${registration.meta.type}`)
    moduleRegistry.value.set(id, registration)
  }

  function unregisterModule(id: string) {
    console.log(`unregister module ${id}`)
    moduleRegistry.value.delete(id)
  }

  function getSourceAndTarget(sourceId: string, sourceOutputId: string, targetId: string, targetInputId: string) {
    const sourceModule = moduleRegistry.value.get(sourceId)
    if (!sourceModule) {
      console.warn(`Source module ${sourceId} not registered!`)
      return
    }
    if (!sourceModule.getSource) {
      console.warn(`Source module ${sourceId} did not register getSource()!`)
      return
    }
    const targetModule = moduleRegistry.value.get(targetId)
    if (!targetModule) {
      console.warn(`Target module ${targetId} not registered!`)
      return
    }
    if (!targetModule.getTarget) {
      console.warn(`Target module ${targetId} did not register getTarget()!`)
      return
    }
    const target = targetModule.getTarget[targetInputId]
    if (!target) {
      console.warn(`Target module ${targetId} has no target node or param for input Id ${targetInputId}!`)
      return
    }
    const source = sourceModule.getSource(sourceOutputId)
    if (!source) {
      console.warn(`Source module ${sourceId} has no source node for output Id ${sourceOutputId}!`)
      return
    }

    return [source, target] as const
  }

  function connectModules(sourceId: string, sourceOutputId: string, targetId: string, targetInputId: string) {
    const found = getSourceAndTarget(sourceId, sourceOutputId, targetId, targetInputId)
    if (!found) {
      return
    }
    const [source, target] = found
    if (target.type === 'audioNode') {
      console.log(`connect source module ${sourceId}[${sourceOutputId}] to target ${targetId}[${targetInputId}] (index ${target.inputIndex})`)
      source.node.connect(target.node, source.outputIndex, target.inputIndex)
    }
    else {
      console.log(`connect source module ${sourceId}[${sourceOutputId}] to target param ${targetId}[${targetInputId}]`)
      source.node.connect(target.param, source.outputIndex)
    }
  }

  function disconnectModules(sourceId: string, sourceOutputId: string, targetId: string, targetInputId: string) {
    const found = getSourceAndTarget(sourceId, sourceOutputId, targetId, targetInputId)
    if (!found) {
      return
    }
    const [source, target] = found
    // Web Audio throws when the connection does not exist; that must not abort
    // the editor change (e.g. a node removal) that triggered this disconnect.
    try {
      if (target.type === 'audioNode') {
        console.log(`disconnect source module ${sourceId}[${sourceOutputId}] from target ${targetId}[${targetInputId}] (index ${target.inputIndex})`)
        source.node.disconnect(target.node, source.outputIndex, target.inputIndex)
      }
      else {
        console.log(`disconnect source module ${sourceId}[${sourceOutputId}] from target param ${targetId}[${targetInputId}]`)
        source.node.disconnect(target.param, source.outputIndex)
      }
    }
    catch (e) {
      console.warn(e)
    }
  }

  function isRegistered(id: string) {
    return moduleRegistry.value.has(id)
  }

  const registeredCount = computed(() => moduleRegistry.value.size)

  return {
    state,

    init,
    destroy,
    getAudioContext,

    suspend,
    resume,
    setParamValue,
    setMultipleParamValues,

    connectModules,
    disconnectModules,
    registerModule,
    unregisterModule,

    isRegistered,
    registeredCount,
  }
})

export type Source = { node: AudioNode, outputIndex: number }

export type Target = { type: 'audioNode', node: AudioNode | AudioWorkletNode, inputIndex: number } | { type: 'param', param: AudioParam }

export type ModuleRegistration = {
  meta: {
    id: string
    type: string
  }
  getSource?: (outputId: string) => Source | undefined
  getTarget?: Record<string, Target>
  onResume?: () => void
  onSuspend?: () => void
}

type Ramp = 'none' | 'lin' | 'exp' | 'pulse'
