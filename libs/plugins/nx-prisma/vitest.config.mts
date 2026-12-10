import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['libs/plugins/nx-prisma/src/executors/e2e-db-setup/**/*.spec.ts'],
  },
})
