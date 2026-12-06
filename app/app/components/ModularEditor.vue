<script lang="ts" setup>
import { Background, Controls, MiniMap, VueFlow } from '@xyflow/vue'
import type { Node, Edge, NodeProps, Viewport } from '@xyflow/vue'
import type { Component, FunctionalComponent } from 'vue'
import { ADSRModule, AmpModule, AudioSourceModule, BitCrusherModule, CabinetModule, DecimatorModule, DeepFryer2Module, DeepFryerModule, DelayLineModule, DestinationModule, DistortionModule, DynamicsCompressorModule, EnvelopeGeneratorModule, EnvelopeTrackerModule, FMOscillatorModule, FMVoiceModule, GainModule, GraindrModule, KaossPadModule, KeyboardModule, LFOModule, MidiInputModule, MultiFilterModule, MultiplierModule, NoiseModule, OscillatorModule, OscilloscopeModule, PhaserModule, PitchTrackerModule, SequencerModule, SpectrumAnalyzerModule, ValueModule, WaveshaperModule } from '#components'

export type ModuleEditorProps = {
  initialData: {
    nodes: Node[]
    edges: Edge[]
    viewport?: Viewport
  }
}
const { initialData } = defineProps<ModuleEditorProps>()

const moduleComponents: Record<string, Component> = {
  [AudioModuleType.ADSR]: ADSRModule,
  [AudioModuleType.EnvelopeGenerator]: EnvelopeGeneratorModule,
  [AudioModuleType.AudioSource]: AudioSourceModule,
  [AudioModuleType.Amp]: AmpModule,
  [AudioModuleType.BitCrusher]: BitCrusherModule,
  [AudioModuleType.Cabinet]: CabinetModule,
  [AudioModuleType.Decimator]: DecimatorModule,
  [AudioModuleType.DelayLine]: DelayLineModule,
  [AudioModuleType.Distortion]: DistortionModule,
  [AudioModuleType.Destination]: DestinationModule,
  [AudioModuleType.DynamicsCompressor]: DynamicsCompressorModule,
  [AudioModuleType.EnvelopeTracker]: EnvelopeTrackerModule,
  [AudioModuleType.Gain]: GainModule,
  [AudioModuleType.DeepFryer]: DeepFryerModule,
  [AudioModuleType.DeepFryer2]: DeepFryer2Module,
  [AudioModuleType.Graindr]: GraindrModule,
  [AudioModuleType.LFO]: LFOModule,
  [AudioModuleType.MidiInput]: MidiInputModule,
  [AudioModuleType.MultiFilter]: MultiFilterModule,
  [AudioModuleType.Phaser]: PhaserModule,
  [AudioModuleType.Multiplier]: MultiplierModule,
  [AudioModuleType.Noise]: NoiseModule,
  [AudioModuleType.Oscillator]: OscillatorModule,
  [AudioModuleType.FMOscillator]: FMOscillatorModule,
  [AudioModuleType.FMVoice]: FMVoiceModule,
  [AudioModuleType.Oscilloscope]: OscilloscopeModule,
  [AudioModuleType.SpectrumAnalyzer]: SpectrumAnalyzerModule,
  [AudioModuleType.PitchTracker]: PitchTrackerModule,
  [AudioModuleType.Sequencer]: SequencerModule,
  [AudioModuleType.Value]: ValueModule,
  [AudioModuleType.KaossPad]: KaossPadModule,
  [AudioModuleType.Keyboard]: KeyboardModule,
  [AudioModuleType.Waveshaper]: WaveshaperModule,
}
// Vue Flow renders a `#node-<type>` slot as the node's component type, and the
// slot functions are recreated whenever this editor re-renders, so a module
// would remount (and rebuild its audio) on its next update. These node types
// keep one component per module type.
const nodeTypes = Object.fromEntries(Object.entries(moduleComponents).map(([type, component]) => {
  const node: FunctionalComponent<NodeProps> = ({ id, data }) => h(component, { ...data, id, type })
  return [type, markRaw(node)]
}))

const audioCtxStore = useAudioContextStore()
await audioCtxStore.init()

const dataStore = useDataStore()

const { onConnect, onEdgesChange, addEdges, fitView, getNodes, getEdge } = useVueFlow()
const nodes = shallowRef(initialData.nodes)
const edges = shallowRef(initialData.edges)
// The flow store outlives this editor, so the viewport is set explicitly. The
// pane applies `default-viewport` only once it mounts, after the modules have
// taken the clean baseline; the viewport binding sets it during setup.
const initialViewport = initialData.viewport ?? { x: 0, y: 0, zoom: 1 }
const viewport = ref(initialViewport)

const isCanvasEmpty = computed(() => getNodes.value.length === 0)
const { addModuleAtViewportCenter } = useAddModule()
const modulePreferences = useModulePreferencesStore()

function addStarterModule(type: string) {
  addModuleAtViewportCenter(type)
  modulePreferences.recordModuleUsed(type)
}

// with no selection, `nodes: []` makes fitView fit every node
function fitToSelection() {
  fitView({ nodes: getNodes.value.filter(n => n.selected), padding: '8.3%' })
}

const starterModules = [
  { label: 'Add Oscillator', type: AudioModuleType.Oscillator },
  { label: 'Add Gain', type: AudioModuleType.Gain },
  { label: 'Add Destination', type: AudioModuleType.Destination },
]

const handleSignals = useHandleSignals()
provide(HandleSignalsKey, handleSignals)

const history = useEditorHistory()

onConnect((connection) => {
  if (history.isApplying.value) {
    return
  }
  const signal = handleSignals.resolve(connection.source, connection.sourceHandle!, connection.target, connection.targetHandle!)
  addEdges({
    ...connection,
    data: { signal },
    style: getEdgeStyle(signal),
  })
  audioCtxStore.connectModules(
    connection.source,
    connection.sourceHandle!,
    connection.target,
    connection.targetHandle!,
  )
})

onEdgesChange((changes) => {
  if (history.isApplying.value) {
    return
  }
  // A remove change only carries the edge id. This handler is registered
  // before <VueFlow> registers the one that applies the changes, so the
  // removed edges are still in the store here. removeNodes() emits one remove
  // change per removed endpoint, so an edge between two removed nodes shows up twice.
  const removedIds = new Set(changes.getByType('remove').map(change => change.id))
  for (const id of removedIds) {
    const edge = getEdge(id)
    if (edge) {
      audioCtxStore.disconnectModules(edge.source, edge.sourceHandle!, edge.target, edge.targetHandle!)
    }
  }
})

// Wire the loaded edges once every module they connect has registered, then
// take the clean baseline. Edges to nodes that are not in the patch can never
// register and would otherwise block wiring and dirty tracking forever.
const loadedNodeIds = new Set(initialData.nodes.map(n => n.id))
const { stop } = watch(() => audioCtxStore.registeredCount, () => {
  const requiredIds = new Set(initialData.edges.flatMap<string>(e => [e.source, e.target]).filter(id => loadedNodeIds.has(id)))
  if (!requiredIds.values().every(id => audioCtxStore.isRegistered(id))) {
    return
  }

  for (const { source, sourceHandle, target, targetHandle } of initialData.edges) {
    audioCtxStore.connectModules(source, sourceHandle!, target, targetHandle!)
  }
  if (dataStore.currentPatchId) {
    dataStore.markClean()
  }
  stop()
})
if (initialData.nodes.length === 0) {
  // Nothing will register on its own: the first registration would be a
  // module the user adds, which must not become the clean baseline. Mounted,
  // <VueFlow> has replaced the previous patch's viewport in the shared store.
  stop()
  onMounted(() => {
    if (dataStore.currentPatchId) {
      dataStore.markClean()
    }
  })
}

history.attach({
  audioConnect: (s, sh, t, th) => audioCtxStore.connectModules(s, sh, t, th),
  audioDisconnect: (s, sh, t, th) => audioCtxStore.disconnectModules(s, sh, t, th),
  startsEmpty: initialData.nodes.length === 0,
})

const clipboard = useEditorClipboard()
clipboard.attach({
  audioConnect: (s, sh, t, th) => audioCtxStore.connectModules(s, sh, t, th),
})

onBeforeUnmount(async () => {
  history.detach()
  clipboard.detach()
  await audioCtxStore.destroy()
})

const { onDragOver, onDrop, onDragLeave, isDragOver } = useDnDModule()
</script>

<template>
  <div
    class="relative flex-1 flex flex-col"
    @drop="onDrop"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
  >
    <VueFlow
      v-model:nodes="nodes"
      v-model:edges="edges"
      v-model:viewport="viewport"
      :default-viewport="initialViewport"
      :node-types="nodeTypes"
      force-color-mode="dark"
      :min-zoom="0.25"
      :max-zoom="2"
      class="flex-1 bg-black text-white"
    >
      <Background :class="{ 'bg-slate-900': isDragOver }" />
      <Controls
        position="bottom-right"
        orientation="horizontal"
      />
      <MiniMap
        pannable
        zoomable
        node-color="#333"
        mask-color="rgba(0,0,0,0.5)"
      />
      <UButton
        icon="ph:arrows-out"
        size="sm"
        variant="outline"
        color="neutral"
        class="absolute bottom-4 right-36 z-10"
        title="Fit to selection"
        @click="fitToSelection"
      />
    </VueFlow>

    <!-- Empty-state overlay -->
    <div
      v-if="isCanvasEmpty"
      class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-20"
    >
      <div class="text-center space-y-4 opacity-60">
        <p class="text-lg text-white/80">
          This patch is empty
        </p>
        <p class="text-sm text-neutral-400">
          Press
          <kbd class="px-1.5 py-0.5 bg-neutral-800 rounded text-xs text-white/70 font-mono border border-neutral-700">
            A
          </kbd>
          to add a module
        </p>
        <div class="flex gap-3 justify-center mt-4 pointer-events-auto">
          <UButton
            v-for="m in starterModules"
            :key="m.type"
            :label="m.label"
            size="sm"
            variant="outline"
            color="neutral"
            @click="addStarterModule(m.type)"
          />
        </div>
      </div>
    </div>
  </div>
</template>
