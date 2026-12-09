import react from '@vitejs/plugin-react'
import { nxReadySignal } from '@nx/vite/plugins/nx-ready-signal.plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: '../../../node_modules/.vite/apps/market-news-trader/market-news-trader-web',
  server: {
    port: 4210,
    host: '127.0.0.1',
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3105',
      },
    },
  },
  preview: {
    port: 4310,
    host: '127.0.0.1',
  },
  plugins: [react(), nxReadySignal()],
  resolve: {
    tsconfigPaths: true,
  },
  build: {
    outDir: '../../../dist/apps/market-news-trader/market-news-trader-web',
    emptyOutDir: true,
    reportCompressedSize: true,
  },
  test: {
    watch: false,
    globals: true,
    environment: 'happy-dom',
    include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    passWithNoTests: true,
    coverage: {
      include: ['src/**/*.{ts,tsx}'],
      reportsDirectory: '../../../coverage/apps/market-news-trader/market-news-trader-web',
      provider: 'v8' as const,
    },
  },
})
