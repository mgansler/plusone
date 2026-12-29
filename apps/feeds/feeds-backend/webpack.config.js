const { join } = require('path')

const { NxAppWebpackPlugin } = require('@nx/webpack/app-plugin')

// These options were migrated from the removed @nx/webpack:webpack executor in project.json.
const configValues = {
  default: {
    assets: ['./src/assets'],
    compiler: 'tsc',
    generatePackageJson: true,
    runtimeDependencies: ['@prisma/orm-postgres', 'prisma', 'pg'],
    main: './src/main.ts',
    target: 'node',
    tsConfig: join(__dirname, 'tsconfig.app.json'),
    outputHashing: 'none',
  },
  'api-spec': {
    main: './src/generate-openapi-spec.ts',
  },
  development: {},
  production: {
    optimization: true,
    extractLicenses: true,
    assets: [
      './src/assets',
      {
        input: 'libs/feeds/persistence/',
        glob: 'prisma.config.ts',
        output: '',
      },
      {
        input: 'libs/feeds/persistence/',
        glob: 'schema.prisma',
        output: '',
      },
      {
        input: 'libs/feeds/persistence/',
        glob: 'migrations',
        output: 'migrations',
      },
      {
        input: 'libs/feeds/persistence/src/lib/contract',
        glob: '**/*',
        output: 'src/lib/contract',
      },
      {
        input: 'tools/prisma',
        glob: '*.ts',
        ignore: ['**/*.test.ts'],
        output: 'tools/prisma',
      },
      {
        input: 'tools/prisma',
        glob: 'package.json',
        output: 'tools/prisma',
      },
      {
        input: 'dist/apps/feeds/feeds-web',
        glob: '**',
        output: 'web',
      },
    ],
  },
}

// Determine the correct configValue to use based on the configuration
const configuration = process.env.NX_TASK_TARGET_CONFIGURATION || 'default'

const options = {
  ...configValues.default,
  ...configValues[configuration],
}

module.exports = {
  output: {
    path: join(__dirname, '../../../dist/apps/feeds/feeds-backend'),
  },
  plugins: [new NxAppWebpackPlugin(options)],
}
