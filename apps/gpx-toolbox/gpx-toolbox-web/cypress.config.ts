import { nxComponentTestingPreset } from '@nx/react/plugins/component-testing'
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

export default defineConfig({
  viewportWidth: 1920,
  viewportHeight: 1080,
  reporter: 'junit',
  reporterOptions: {
    mochaFile: '../../../reports/component-test/gpx-toolbox-web-[hash].xml',
    testCaseSwitchClassnameAndName: true,
  },
  component: {
    ...nxComponentTestingPreset(__filename, { buildTarget: 'gpx-toolbox-web:serve', bundler: 'vite' }),
    setupNodeEvents(on, config) {
      return registerCodeCoverageTasks(on, config)
    },
  },
})
