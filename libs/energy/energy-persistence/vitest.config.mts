import { defineConfig } from 'vitest/config'

export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../../node_modules/.vite/libs/energy/energy-persistence',
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    name: 'energy-persistence',
    watch: false,
    globals: true,
    environment: 'node',
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    coverage: {
      reportsDirectory: '../../../coverage/libs/energy/energy-persistence',
      provider: 'v8' as const,
    },
  },
}))
