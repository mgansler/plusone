import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { nxReadySignal } from '@nx/vite/plugins/nx-ready-signal.plugin'
import istanbul from 'vite-plugin-istanbul'

// These options were migrated by @nx/vite:convert-to-inferred from the project.json file.
const configValues = { default: { hmr: false }, development: { hmr: true }, production: { hmr: false } }

// Determine the correct configValue to use based on the configuration
const nxConfiguration = (process.env.NX_TASK_TARGET_CONFIGURATION as keyof typeof configValues) ?? 'default'

const options = {
  ...configValues.default,
  ...(configValues[nxConfiguration] ?? {}),
}

export default defineConfig({
  root: import.meta.dirname,
  build: {
    outDir: '../../../dist/apps/elgato/elgato-web',
    sourcemap: true,
    emptyOutDir: true,
    reportCompressedSize: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },
  cacheDir: '../../../node_modules/.vite/apps/elgato/elgato-web',

  server: {
    port: 4200,
    host: 'localhost',
    hmr: options.hmr,
    proxy: {
      '/api': {
        target: 'http://localhost:3101',
        secure: false,
      },
    },
  },

  preview: {
    port: 4300,
    host: 'localhost',
  },

  plugins: [
    istanbul({
      cypress: true,
      requireEnv: true,
      forceBuildInstrument: true,
      cwd: import.meta.dirname,
      include: ['src/**/*.{js,jsx,ts,tsx}'],
      exclude: ['**/*.cy.*', '**/*.spec.*', '**/*.test.*', '**/*.gen.*', '**/test-*.{js,jsx,ts,tsx}'],
    }),
    tanstackRouter({ target: 'react', autoCodeSplitting: false, routeFileIgnorePattern: '\\.(spec|cy)\\.tsx?$' }),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      includeAssets: [
        'favicon.ico',
        'elgato-icon.svg',
        'elgato-icon-192.png',
        'elgato-icon-512.png',
        'apple-touch-icon.png',
      ],
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,ico,png,woff2}'],
      },
      manifest: {
        name: 'Elgato Home',
        short_name: 'Elgato',
        description: 'Control Elgato lights on your local network.',
        theme_color: '#f5f3ed',
        background_color: '#f5f3ed',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: '/elgato-icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/elgato-icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/elgato-icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
    }),
    tailwindcss(),
    nxReadySignal(),
  ],

  resolve: {
    tsconfigPaths: true,
  },

  test: {
    reporters: ['default', 'junit'],
    outputFile: '../../../reports/test/elgato-web.xml',
    coverage: {
      reporter: ['html', 'clover', 'json', 'cobertura'],
      include: ['src/**/*.{ts,tsx}'],
      reportsDirectory: '../../../coverage/apps/elgato/elgato-web',
      provider: 'v8',
    },
    globals: true,
    environment: 'happy-dom',
    include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
  },
})
