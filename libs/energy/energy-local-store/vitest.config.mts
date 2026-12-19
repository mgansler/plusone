import { defineConfig } from 'vitest/config'

export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../../node_modules/.vite/libs/energy/energy-local-store',
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    name: 'energy-local-store',
    watch: false,
    globals: true,
    environment: 'node',
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    coverage: {
      reportsDirectory: '../../../coverage/libs/energy/energy-local-store',
      provider: 'v8' as const,
    },
  },
}))
