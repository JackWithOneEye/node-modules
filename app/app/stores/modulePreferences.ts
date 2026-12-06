const MAX_FAVORITES = 5
const MAX_RECENTS = 5
const FAVORITES_KEY = 'node-modules:favorite-types'
const RECENTS_KEY = 'node-modules:recent-types'

export const useModulePreferencesStore = defineStore('module-preferences', () => {
  const recentTypes = ref<string[]>([])
  const favoriteTypes = ref<string[]>([])

  function loadState() {
    if (typeof window === 'undefined') {
      return
    }
    load(favoriteTypes, FAVORITES_KEY, MAX_FAVORITES, 'favorite')
    load(recentTypes, RECENTS_KEY, MAX_RECENTS, 'recent')
  }

  function load(target: Ref<string[]>, key: string, max: number, what: string) {
    try {
      const raw = localStorage.getItem(key)
      if (raw) {
        target.value = (JSON.parse(raw) as string[]).slice(0, max)
      }
    }
    catch (e) {
      console.warn(`Failed to load ${what} types from localStorage`, e)
      target.value = []
    }
  }

  function saveState(key: string, items: string[]) {
    if (typeof window === 'undefined') {
      return
    }
    try {
      localStorage.setItem(key, JSON.stringify(items))
    }
    catch (e) {
      console.warn(`Failed to save preferences with key ${key} to localStorage`, e)
    }
  }

  watch(favoriteTypes, curr => saveState(FAVORITES_KEY, curr), { deep: true })
  watch(recentTypes, curr => saveState(RECENTS_KEY, curr), { deep: true })

  function recordModuleUsed(type: string) {
    recentTypes.value = [type, ...recentTypes.value.filter(t => t !== type)].slice(0, MAX_RECENTS)
  }

  function toggleFavorite(type: string) {
    const i = favoriteTypes.value.indexOf(type)
    if (i >= 0) {
      favoriteTypes.value.splice(i, 1)
    }
    else if (favoriteTypes.value.length < MAX_FAVORITES) {
      favoriteTypes.value.push(type)
    }
  }

  function isFavorite(type: string): boolean {
    return favoriteTypes.value.includes(type)
  }

  loadState()

  return {
    recentTypes,
    favoriteTypes,
    recordModuleUsed,
    toggleFavorite,
    isFavorite,
  }
})
