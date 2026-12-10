import { nxE2EPreset } from '@nx/cypress/plugins/cypress-preset'
import { defineConfig } from 'cypress'

// The isolated database prepared by the e2e-db-setup target, instead of the dev database of the backend's .local.env.
// Relative to the persistence lib, as Prisma resolves it relative to its prisma.config.ts.
process.env.STGTRAILS_DATABASE_URL = 'file:./stgtrails-e2e.db'

export default defineConfig({
  reporter: 'junit',
  reporterOptions: {
    mochaFile: '../../../reports/e2e/stgtrails-[hash].xml',
    testCaseSwitchClassnameAndName: true,
  },
  e2e: {
    ...nxE2EPreset(__filename, {
      webServerCommands: {
        default: 'npx nx run stgtrails-backend:serve:production',
        production: 'npx nx run stgtrails-backend:serve:production',
      },
      cypressDir: 'src',
      bundler: 'vite',
    }),
    baseUrl: 'http://localhost:3104',
  },
  retries: 2,
})
