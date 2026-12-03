// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({

  modules: [
    '@nuxt/eslint',
    '@pinia/nuxt',
    '@nuxt/ui',
  ],
  // dev-only tooling (e.g. /dev/perf) is not part of the product
  $production: {
    // relative to rootDir, not srcDir
    ignore: ['app/pages/dev/**'],
  },

  components: [
    {
      path: '~/components',
      pathPrefix: false,
    },
  ],

  imports: {
    presets: [
      {
        from: '@vue-flow/core',
        imports: [
          'Position',
          'useHandleConnections',
          'useNode',
          'useNodesInitialized',
          'useVueFlow',
        ],
      },
    ],
  },
  devtools: { enabled: true },

  app: {
    head: {
      htmlAttrs: { class: 'dark' },
    },
  },

  css: [
    '~/assets/css/tailwind.css',
  ],
  compatibilityDate: '2026-05-20',

  nitro: {
    // Serve gzip/brotli copies of the built JS and CSS (written at build time).
    // Uncompressed, the render-blocking stylesheet alone is ~200 kB and nothing
    // paints until it arrives.
    compressPublicAssets: true,
  },
  vite: {
    optimizeDeps: {
      include: [
        '@vue/devtools-core',
        '@vue/devtools-kit',
        '@vue-flow/core',
        '@vue-flow/controls',
        '@vue-flow/background',
        '@vue-flow/minimap',
        'pts',
        'webmidi',
        '@vue-flow/node-toolbar',
      ],
    },

  },
  eslint: {
    config: {
      stylistic: true,
    },
  },

  icon: {
    // Most of the UI renders client-side (editor, modals). Icons missing from the
    // client bundle are fetched on first render and show up at zero size until
    // they arrive, which shifts their neighbours. Bundle every icon the app uses;
    // `.ts` files are scanned too because the module catalog lists its icons there.
    clientBundle: {
      scan: { globInclude: ['app/**/*.{vue,ts}'] },
      // Nuxt UI's own icons (app.config `ui.icons` defaults) for the components we
      // use: modal/toast close, select/dropdown indicators, number steppers, loading
      icons: [
        'lucide:x',
        'lucide:check',
        'lucide:chevron-down',
        'lucide:chevron-right',
        'lucide:plus',
        'lucide:minus',
        'lucide:loader-circle',
      ],
    },
  },
})
