module.exports = {
  api: {
    input: { target: './openapi.json' },
    output: {
      httpClient: 'axios',
      client: 'react-query',
      target: './src/generated/client.ts',
      override: {
        mutator: {
          path: './src/custom-axios.ts',
          name: 'customAxiosInstance',
        },
      },
    },
  },
}
