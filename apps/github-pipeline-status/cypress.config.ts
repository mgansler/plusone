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
  reporter: 'junit',
  reporterOptions: {
    mochaFile: '../../reports/component-test/github-pipeline-status-[hash].xml',
    testCaseSwitchClassnameAndName: true,
  },
  component: {
    ...nxComponentTestingPreset(__filename, {
      bundler: 'vite',
    }),
    setupNodeEvents(on, config) {
      return registerCodeCoverageTasks(on, config)
    },
  } as Cypress.ConfigOptions['component'],
})
