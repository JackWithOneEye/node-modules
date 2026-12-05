export const useAudioContextStore = defineStore('audioContextStore', () => {
  const audioContext = ref<AudioContext>()
  /** Mirrors `audioContext.state`; `closed` also means there is no context. */
  const state = ref<AudioContextState>('closed')
  /** A suspend/resume in flight; further toggles wait for it instead of racing it. */
  let transition: Promise<void> | null = null
  const moduleRegistry = ref<Map<ModuleId, ModuleRegistration>>(new Map())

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
    return enqueue(doSuspend)
  }

  function resume() {
    return enqueue(doResume)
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

  async function doSuspend() {
    if (audioContext.value!.state === 'closed' || audioContext.value!.state === 'suspended') {
      return
    }

    await audioContext.value!.suspend()
    for (const { onSuspend } of moduleRegistry.value.values()) {
      try {
        onSuspend?.()
      }
      catch (e) {
        console.warn(e)
      }
    }
    state.value = audioContext.value!.state
  }

  async function doResume() {
    if (audioContext.value!.state === 'closed' || audioContext.value!.state === 'running') {
      return
    }
    await audioContext.value!.resume()
    for (const { onResume } of moduleRegistry.value.values()) {
      try {
        onResume?.()
      }
      catch (e) {
        console.warn(e)
      }
    }
    state.value = audioContext.value!.state
  }

  function setParamValue(param: AudioParam, value: number, ramp: Ramp = 'none', rampTime = 0.5) {
    internalSetParamValue(param, value, ramp ?? 'none', audioContext.value!.currentTime, rampTime)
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

  function getSourceModuleAndTarget(sourceId: string, targetId: string, targetInputId: string) {
    const sourceModule = moduleRegistry.value.get(sourceId)
    if (!sourceModule) {
      console.warn(`Source module ${sourceId} not registered!`)
      return
    }
    if (!sourceModule.sourceInterfaces) {
      console.warn(`Source module ${sourceId} did not register source interfaces!`)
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

    return [sourceModule, target] as const
  }

  function connectModules(sourceId: string, sourceOutputId: string, targetId: string, targetInputId: string) {
    const found = getSourceModuleAndTarget(sourceId, targetId, targetInputId)
    if (!found) {
      return
    }
    const [sourceModule, target] = found
    if (target.type === 'audioNode') {
      console.log(`connect source module ${sourceId}[${sourceOutputId}] to target ${targetId}[${targetInputId}] (index ${target.inputIndex})`)
      sourceModule.sourceInterfaces!.connect(sourceOutputId, target.node, target.inputIndex)
    }
    else {
      console.log(`connect source module ${sourceId}[${sourceOutputId}] to target param ${targetId}[${targetInputId}]`)
      sourceModule.sourceInterfaces!.connect(sourceOutputId, target.param, 0)
    }
  }

  function disconnectModules(sourceId: string, sourceOutputId: string, targetId: string, targetInputId: string) {
    const found = getSourceModuleAndTarget(sourceId, targetId, targetInputId)
    if (!found) {
      return
    }
    const [sourceModule, target] = found
    // Web Audio throws when the connection does not exist; that must not abort
    // the editor change (e.g. a node removal) that triggered this disconnect.
    try {
      if (target.type === 'audioNode') {
        console.log(`disconnect source module ${sourceId}[${sourceOutputId}] from target ${targetId}[${targetInputId}] (index ${target.inputIndex})`)
        sourceModule.sourceInterfaces!.disconnect(sourceOutputId, target.node, target.inputIndex)
      }
      else {
        console.log(`disconnect source module ${sourceId}[${sourceOutputId}] from target param ${targetId}[${targetInputId}]`)
        sourceModule.sourceInterfaces!.disconnect(sourceOutputId, target.param, 0)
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

export interface SourceInterfaces {
  connect: (outputId: string, target: AudioNode | AudioWorkletNode | AudioParam, targetIndex: number) => void
  disconnect: (outputId: string, target: AudioNode | AudioWorkletNode | AudioParam, targetIndex: number) => void
}

export type Target = { type: 'audioNode', node: AudioNode | AudioWorkletNode, inputIndex: number } | { type: 'param', param: AudioParam }

export interface GetTarget {
  // (inputId: string): Target | undefined
  [id: string]: Target
}

export type ModuleRegistration = {
  meta: {
    id: string
    type: string
  }
  sourceInterfaces?: SourceInterfaces
  getTarget?: GetTarget
  onResume?: () => void
  onSuspend?: () => void
}

type ModuleId = string

type Ramp = 'none' | 'lin' | 'exp' | 'pulse'
