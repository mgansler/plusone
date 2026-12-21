import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import istanbul from 'vite-plugin-istanbul'

export default defineConfig({
  cacheDir: '../../node_modules/.vite/libs/components',
  build: {
    sourcemap: true,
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
  ],

  resolve: {
    tsconfigPaths: true,
  },

  test: {
    reporters: ['default', 'junit'],
    outputFile: '../../reports/test/components.xml',
    globals: true,
    environment: 'happy-dom',
    include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    setupFiles: ['./setupTests.ts'],
    coverage: {
      reporter: ['html', 'clover', 'json', 'cobertura'],
      include: ['src/**/*.{ts,tsx}'],
      reportsDirectory: '../../coverage/libs/components',
      provider: 'v8',
    },
  },
})
