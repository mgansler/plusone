import { nxReadySignal } from '@nx/vite/plugins/nx-ready-signal.plugin'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: '../../../node_modules/.vite/apps/energy/energy-web',
  server: {
    port: 4225,
    host: 'localhost',
    proxy: {
      '/api': { target: 'http://127.0.0.1:3105' },
    },
  },
  preview: {
    port: 4325,
    host: '127.0.0.1',
  },
  resolve: {
    tsconfigPaths: true,
    extensions: ['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs', '.json'],
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      includeAssets: ['icon.svg'],
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,ico,png,woff2}'],
      },
      manifest: {
        name: 'Energie',
        short_name: 'Energie',
        description: 'Privater Überblick über deine Strom- und Gaszählerstände.',
        theme_color: '#007a8c',
        background_color: '#f3f8f6',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
    nxReadySignal(),
  ],
  build: {
    outDir: '../../../dist/apps/energy/energy-web',
    emptyOutDir: true,
    reportCompressedSize: true,
  },
  test: {
    name: 'energy-web',
    watch: false,
    globals: true,
    environment: 'jsdom',
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    coverage: {
      reportsDirectory: '../../../coverage/apps/energy/energy-web',
      provider: 'v8' as const,
    },
  },
})
