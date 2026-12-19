const baseConfig = require('../../../eslint.config.js')

module.exports = [
  ...baseConfig,
  {
    ignores: ['src/gen/**'],
  },
  {
    files: ['**/*.ts'],
    rules: {},
  },
]
