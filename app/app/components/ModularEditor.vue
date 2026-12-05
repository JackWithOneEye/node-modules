<script lang="ts" setup>
import { VueFlow } from '@vue-flow/core'
import { Controls } from '@vue-flow/controls'
import { Background } from '@vue-flow/background'
import { MiniMap } from '@vue-flow/minimap'
import type { Node, Edge, ViewportTransform } from '@vue-flow/core'

export type ModuleEditorProps = {
  initialData: {
    nodes: Node[]
    edges: Edge[]
    viewport?: ViewportTransform
  }
}
const { initialData } = defineProps<ModuleEditorProps>()

const audioCtxStore = useAudioContextStore()
await audioCtxStore.init()

const dataStore = useDataStore()

const { onConnect, onEdgesChange, addEdges, fitView, getNodes } = useEditorFlow()
const nodes = ref(initialData.nodes)
const edges = ref(initialData.edges)
const viewport = ref(initialData.viewport)

const isCanvasEmpty = computed(() => getNodes.value.length === 0)
const { addModuleAtViewportCenter } = useAddModule()
const modulePreferences = useModulePreferencesStore()

function addStarterModule(type: string) {
  addModuleAtViewportCenter(type)
  modulePreferences.recordModuleUsed(type)
}

function fitToSelection() {
  const selectedIds: string[] = []
  for (const n of getNodes.value) {
    if (n.selected) {
      selectedIds.push(n.id)
    }
  }
  if (selectedIds.length === 0) {
    fitView({ padding: 0.2 })
    return
  }
  fitView({ nodes: selectedIds, padding: 0.2 })
}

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
  // removeNodes() emits one remove change per removed endpoint, so an edge
  // between two removed nodes shows up twice.
  const removedIds = new Set<string>()
  for (const change of changes) {
    if (change.type === 'remove' && !removedIds.has(change.id)) {
      removedIds.add(change.id)
      audioCtxStore.disconnectModules(
        change.source,
        change.sourceHandle!,
        change.target,
        change.targetHandle!,
      )
    }
  }
})

// Wire the loaded edges once every module they connect has registered, then
// take the clean baseline. Edges to nodes that are not in the patch can never
// register and would otherwise block wiring and dirty tracking forever.
const loadedNodeIds = new Set(initialData.nodes.map(n => n.id))
const { stop } = watch(() => audioCtxStore.registeredCount, () => {
  const requiredIds = new Set<string>()
  for (const { source, target } of edges.value) {
    requiredIds.add(source)
    requiredIds.add(target)
  }
  for (const id of requiredIds) {
    if (!loadedNodeIds.has(id)) {
      requiredIds.delete(id)
    }
  }

  const allRegistered = requiredIds.size === 0 || requiredIds.values().every(id => audioCtxStore.isRegistered(id))
  if (!allRegistered) {
    return
  }

  for (const { source, sourceHandle, target, targetHandle } of edges.value) {
    audioCtxStore.connectModules(source, sourceHandle!, target, targetHandle!)
  }
  if (dataStore.currentPatchId) {
    dataStore.markClean()
  }
  stop()
})
if (initialData.nodes.length === 0) {
  // Nothing will register on its own: the first registration would be a
  // module the user adds, which must not become the clean baseline.
  stop()
  void nextTick(() => {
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
      :nodes="nodes as Node[]"
      :edges="edges"
      :default-viewport="viewport"
      :min-zoom="0.25"
      :max-zoom="2"
      class="flex-1 bg-black text-white"
    >
      <template #[`node-${AudioModuleType.ADSR}`]="{ id, type, data }">
        <ADSRModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.EnvelopeGenerator}`]="{ id, type, data }">
        <EnvelopeGeneratorModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.AudioSource}`]="{ id, type, data }">
        <AudioSourceModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Amp}`]="{ id, type, data }">
        <AmpModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.BitCrusher}`]="{ id, type, data }">
        <BitCrusherModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Cabinet}`]="{ id, type, data }">
        <CabinetModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Decimator}`]="{ id, type, data }">
        <DecimatorModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.DelayLine}`]="{ id, type, data }">
        <DelayLineModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Distortion}`]="{ id, type, data }">
        <DistortionModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Destination}`]="{ id, type, data }">
        <DestinationModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.DynamicsCompressor}`]="{ id, type, data }">
        <DynamicsCompressorModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.EnvelopeTracker}`]="{ id, type, data }">
        <EnvelopeTrackerModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Gain}`]="{ id, type, data }">
        <GainModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.DeepFryer}`]="{ id, type, data }">
        <DeepFryerModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.DeepFryer2}`]="{ id, type, data }">
        <DeepFryer2Module v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Graindr}`]="{ id, type, data }">
        <GraindrModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.LFO}`]="{ id, type, data }">
        <LFOModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.MidiInput}`]="{ id, type, data }">
        <MidiInputModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.MultiFilter}`]="{ id, type, data }">
        <MultiFilterModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Phaser}`]="{ id, type, data }">
        <PhaserModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Multiplier}`]="{ id, type, data }">
        <MultiplierModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Noise}`]="{ id, type, data }">
        <NoiseModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Oscillator}`]="{ id, type, data }">
        <OscillatorModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.FMOscillator}`]="{ id, type, data }">
        <FMOscillatorModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.FMVoice}`]="{ id, type, data }">
        <FMVoiceModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Oscilloscope}`]="{ id, type, data }">
        <OscilloscopeModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.SpectrumAnalyzer}`]="{ id, type, data }">
        <SpectrumAnalyzerModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.PitchTracker}`]="{ id, type, data }">
        <PitchTrackerModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Sequencer}`]="{ id, type, data }">
        <SequencerModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Value}`]="{ id, type, data }">
        <ValueModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.KaossPad}`]="{ id, type, data }">
        <KaossPadModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Keyboard}`]="{ id, type, data }">
        <KeyboardModule v-bind="{ ...data, id, type }" />
      </template>
      <template #[`node-${AudioModuleType.Waveshaper}`]="{ id, type, data }">
        <WaveshaperModule v-bind="{ ...data, id, type }" />
      </template>
      <Background :class="{ 'bg-slate-900': isDragOver }" />
      <Controls position="bottom-right" />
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
            label="Add Oscillator"
            size="sm"
            variant="outline"
            color="neutral"
            @click="addStarterModule(AudioModuleType.Oscillator)"
          />
          <UButton
            label="Add Gain"
            size="sm"
            variant="outline"
            color="neutral"
            @click="addStarterModule(AudioModuleType.Gain)"
          />
          <UButton
            label="Add Destination"
            size="sm"
            variant="outline"
            color="neutral"
            @click="addStarterModule(AudioModuleType.Destination)"
          />
        </div>
      </div>
    </div>
  </div>
</template>
