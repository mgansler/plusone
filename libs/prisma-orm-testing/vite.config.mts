import { defineConfig } from 'vitest/config'

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/libs/prisma-orm-testing',

  plugins: [],

  resolve: {
    tsconfigPaths: true,
  },

  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default', 'junit'],
    outputFile: '../../reports/test/prisma-orm-testing.xml',
    coverage: {
      include: ['src/**/*.{ts,tsx}'],
      reportsDirectory: '../../coverage/libs/prisma-orm-testing',
      provider: 'v8' as const,
    },
  },
})
