import { resolve } from 'node:path'

import { defineConfig } from 'prisma/config'

const configuredDatabaseUrl = process.env['ENERGY_DATABASE_URL'] ?? 'file:./tmp/energy.db'
const databaseUrl = normalizeSqliteUrl(configuredDatabaseUrl)

export default defineConfig({
  schema: './schema.prisma',
  migrations: {
    path: './migrations',
  },
  datasource: {
    url: databaseUrl,
  },
})

function normalizeSqliteUrl(url: string): string {
  if (!url.startsWith('file:')) {
    return url
  }
  const path = url.slice('file:'.length)
  return path.startsWith('/') ? url : `file:${resolve(process.cwd(), path)}`
}
