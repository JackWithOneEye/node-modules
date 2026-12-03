<script lang="ts" setup>
const store = useDataStore()
await store.fetchPatchList()

const showOpenDialog = ref(false)

const sortedPatches = computed(() => {
  return store.patches.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
})

function requestLocale(): string | undefined {
  // e.g. "de-DE,de;q=0.9,en;q=0.8" → "de-DE"
  const tag = useRequestHeaders(['accept-language'])['accept-language']?.split(/[,;]/)[0]
  try {
    return tag ? Intl.DateTimeFormat.supportedLocalesOf(tag)[0] : undefined
  }
  catch {
    return undefined
  }
}

// The server renders these labels and the client hydrates them, so both must
// format against the same clock and locale; otherwise a label crossing a minute
// boundary or a different browser locale changes (and resizes) it on hydration.
// Client-side navigations format afresh.
const clock = useState('recent-patches-clock', () => ({
  now: Date.now(),
  locale: import.meta.server ? requestLocale() : navigator.language,
}))
if (import.meta.client && !useNuxtApp().isHydrating) {
  clock.value = { now: Date.now(), locale: navigator.language }
}

function formatRelativeTime(iso: string): string {
  if (!iso) {
    return ''
  }
  const d = new Date(iso)
  const diffMs = clock.value.now - d.getTime()
  const diffSec = Math.floor(diffMs / 1000)
  if (diffSec < 60) {
    return 'just now'
  }
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) {
    return `${diffMin}m ago`
  }
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) {
    return `${diffHour}h ago`
  }
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay < 7) {
    return `${diffDay}d ago`
  }
  return d.toLocaleDateString(clock.value.locale, { month: 'short', day: 'numeric' })
}
</script>

<template>
  <div class="min-h-screen bg-neutral-950 text-white flex flex-col items-center justify-center px-4">
    <div class="text-center space-y-8 max-w-md w-full">
      <!-- Title -->
      <div class="space-y-2">
        <h1 class="text-5xl font-bold tracking-tight">
          Node Modules
        </h1>
        <p class="text-neutral-400 text-lg">
          Modular audio synthesis environment
        </p>
      </div>

      <!-- CTAs -->
      <div class="flex gap-3 justify-center">
        <UButton
          label="New Patch"
          icon="ph:plus"
          class="bg-white text-black border-white hover:bg-neutral-200 hover:border-neutral-200"
          @click="store.newPatch()"
        />
        <UButton
          label="Open Patch"
          icon="ph:folder-open"
          variant="outline"
          color="neutral"
          @click="showOpenDialog = true"
        />
      </div>

      <!-- Recent patches -->
      <div
        v-if="sortedPatches.length > 0"
        class="text-left"
      >
        <h2 class="text-xs uppercase tracking-wide text-neutral-500 mb-3 px-1">
          Recent patches
        </h2>
        <div class="space-y-1">
          <UButton
            v-for="p in sortedPatches.slice(0, 5)"
            :key="p.id"
            variant="ghost"
            color="neutral"
            class="w-full justify-start px-3 py-2.5 h-auto"
            @click="navigateTo(`/patches/${p.id}`)"
          >
            <div class="flex items-center justify-between w-full">
              <span class="text-sm text-neutral-300 group-hover:text-white truncate mr-3">
                {{ p.name }}
              </span>
              <span class="text-neutral-600 text-xs whitespace-nowrap">
                {{ formatRelativeTime(p.updatedAt) }}
              </span>
            </div>
          </UButton>
        </div>
      </div>

      <!-- Empty hint -->
      <div
        v-else
        class="text-neutral-600 text-sm"
      >
        Create your first patch to get started.
      </div>
    </div>

    <!-- Open dialog (local to this page) -->
    <PatchOpenDialog
      :visible="showOpenDialog"
      @update:visible="showOpenDialog = $event"
    />
  </div>
</template>
