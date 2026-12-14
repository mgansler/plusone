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

const preset = nxE2EPreset(__filename, { cypressDir: 'src', bundler: 'vite' })

export default defineConfig({
  reporter: 'junit',
  reporterOptions: {
    mochaFile: '../../../reports/e2e/feeds-[hash].xml',
    testCaseSwitchClassnameAndName: true,
  },
  e2e: {
    ...preset,
    setupNodeEvents(on, config) {
      const coverageConfig = registerCodeCoverageTasks(on, config)
      return preset.setupNodeEvents(on, coverageConfig)
    },
    baseUrl: 'http://localhost:4102',
  },
  retries: 2,
})
