import { nxE2EPreset } from '@nx/cypress/plugins/cypress-preset'
import { defineConfig } from 'cypress'

const registerCodeCoverageTasks: (
  on: Cypress.PluginEvents,
  config: Cypress.PluginConfigOptions,
) => Cypress.PluginConfigOptions = (on, config) => {
  if (process.env.CYPRESS_COVERAGE !== 'true') {
    return config
  }
  require('node:fs').rmSync(require('node:path').join(process.cwd(), '.nyc_output'), { recursive: true, force: true })
  return require('@cypress/code-coverage/task')(on, config)
}

// The isolated database prepared by the e2e-db-setup target, instead of the dev database of the backend's .local.env.
// Relative to the persistence lib, as Prisma resolves it relative to its prisma.config.ts.
process.env.STGTRAILS_DATABASE_URL = 'file:./stgtrails-e2e.db'

const preset = nxE2EPreset(__filename, {
  webServerCommands: {
    default: 'npx nx run stgtrails-backend:serve:production',
    production: 'npx nx run stgtrails-backend:serve:production',
  },
  cypressDir: 'src',
  bundler: 'vite',
})

export default defineConfig({
  reporter: 'junit',
  reporterOptions: {
    mochaFile: '../../../reports/e2e/stgtrails-[hash].xml',
    testCaseSwitchClassnameAndName: true,
  },
  e2e: {
    ...preset,
    setupNodeEvents(on, config) {
      const coverageConfig = registerCodeCoverageTasks(on, config)
      return preset.setupNodeEvents(on, coverageConfig)
    },
    baseUrl: 'http://localhost:3104',
  },
  retries: 2,
})
