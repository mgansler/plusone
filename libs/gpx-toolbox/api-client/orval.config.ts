module.exports = {
  api: {
    input: { target: './openapi.json' },
    output: {
      httpClient: 'axios',
      client: 'react-query',
      target: './src/gen/client.ts',
      override: {
        enumGenerationType: 'enum',
        query: {
          isQuery: (_operation, verb) => verb === 'query',
        },
        mutator: {
          path: './src/custom-axios.ts',
          name: 'customAxiosInstance',
        },
      },
    },
    hooks: {
      afterAllFilesWrite: 'nx format --files libs/gpx-toolbox/api-client/src/gen/client.ts',
    },
  },
  strava: {
    input: {
      target: './strava.preprocessed.json',
      parserOptions: {
        externalRefs: {
          allow: ['*'],
        },
      },
    },
    output: {
      mode: 'tags',
      client: 'axios-functions',
      target: './src/gen/strava',
    },
    hooks: {
      afterAllFilesWrite: 'nx format --files libs/gpx-toolbox/api-client/src/gen/strava',
    },
  },
}
