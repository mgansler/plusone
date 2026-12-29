const { join } = require('node:path')

const { NxAppWebpackPlugin } = require('@nx/webpack/app-plugin')

const configValues = {
  default: {
    compiler: 'tsc',
    generatePackageJson: true,
    main: './src/main.ts',
    target: 'node',
    tsConfig: join(__dirname, 'tsconfig.app.json'),
    outputHashing: 'none',
    runtimeDependencies: ['@prisma/orm-sqlite', 'prisma'],
    assets: [
      {
        input: 'dist/apps/energy/energy-web',
        glob: '**',
        output: 'web',
      },
    ],
  },
  'api-spec': {
    main: './src/generate-openapi-spec.ts',
  },
  development: {},
  production: {
    optimization: true,
    extractLicenses: true,
    assets: [
      {
        input: 'libs/energy/energy-persistence/',
        glob: 'prisma.config.ts',
        output: '',
      },
      {
        input: 'libs/energy/energy-persistence/',
        glob: 'schema.prisma',
        output: '',
      },
      {
        input: 'libs/energy/energy-persistence/',
        glob: 'migrations',
        output: 'migrations',
      },
      {
        input: 'libs/energy/energy-persistence/src/lib/contract',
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
        input: 'dist/apps/energy/energy-web',
        glob: '**',
        output: 'web',
      },
    ],
  },
}

const configuration = process.env.NX_TASK_TARGET_CONFIGURATION || 'default'

module.exports = {
  output: {
    path: join(__dirname, '../../../dist/apps/energy/energy-backend'),
  },
  plugins: [new NxAppWebpackPlugin({ ...configValues.default, ...configValues[configuration] })],
}
