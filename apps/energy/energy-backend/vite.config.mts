import { nxReadySignal } from '@nx/vite/plugins/nx-ready-signal.plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: '../../../node_modules/.vite/apps/energy/energy-backend',
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [nxReadySignal()],
  test: {
    name: 'energy-backend',
    watch: false,
    globals: true,
    environment: 'node',
    include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
  },
})
