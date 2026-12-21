import { defineConfig } from 'vitest/config'

export default defineConfig({
  root: import.meta.dirname,
  test: {
    globals: true,
    environment: 'node',
    coverage: {
      reportsDirectory: '../../coverage/tools/eslint-rules',
      provider: 'v8',
    },
  },
})
