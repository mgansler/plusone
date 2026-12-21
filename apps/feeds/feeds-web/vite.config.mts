import react from '@vitejs/plugin-react'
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

export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../../node_modules/.vite/apps/feeds/feeds-web',
  server: {
    port: 4200,
    host: 'localhost',
    hmr: options.hmr,
    proxy: {
      '/api': {
        target: 'http://localhost:3333',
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
    react(),
    nxReadySignal(),
  ],

  resolve: {
    tsconfigPaths: true,
  },

  build: {
    outDir: '../../../dist/apps/feeds/feeds-web',
    sourcemap: true,
    emptyOutDir: true,
    reportCompressedSize: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },

  test: {
    watch: false,
    globals: true,
    environment: 'happy-dom',
    outputFile: '../../../reports/test/feeds-web.xml',
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default', 'junit'],
    coverage: {
      reporter: ['html', 'clover', 'json', 'cobertura'],
      include: ['src/**/*.{ts,tsx}'],
      reportsDirectory: '../../../coverage/apps/feeds/feeds-web',
      provider: 'v8' as const,
    },
  },
}))
