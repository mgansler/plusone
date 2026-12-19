const nx = require('@nx/eslint-plugin')
const baseConfig = require('../../../eslint.config.js')

module.exports = [...nx.configs['flat/base'], ...baseConfig]
