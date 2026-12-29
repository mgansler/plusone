const { join } = require('path')

const { NxAppWebpackPlugin } = require('@nx/webpack/app-plugin')

const configValues = {
  default: {
    assets: [],
    compiler: 'tsc',
    generatePackageJson: true,
    runtimeDependencies: ['@prisma/orm-sqlite', 'prisma'],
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
      {
        input: 'libs/market-news-trader/persistence/',
        glob: 'schema.prisma',
        output: '',
      },
      {
        input: 'libs/market-news-trader/persistence/',
        glob: 'migrations',
        output: 'migrations',
      },
      {
        input: 'libs/market-news-trader/persistence/src/lib/contract',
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
        input: 'dist/apps/market-news-trader/market-news-trader-web',
        glob: '**',
        output: 'web',
      },
      {
        input: 'libs/market-news-trader/persistence/',
        glob: 'prisma.config.ts',
        output: '',
      },
    ],
  },
}

const configuration = process.env.NX_TASK_TARGET_CONFIGURATION || 'default'

module.exports = {
  output: {
    path: join(__dirname, '../../../dist/apps/market-news-trader/market-news-trader-backend'),
  },
  plugins: [new NxAppWebpackPlugin({ ...configValues.default, ...configValues[configuration] })],
}
