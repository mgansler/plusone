import { resolve } from 'node:path'

import 'dotenv/config'

import { definePrismaConfig } from 'prisma/config'
import { defineConfig as ormConfig } from '@prisma/orm-sqlite/config'

const configuredDatabaseUrl = process.env['ENERGY_DATABASE_URL'] ?? 'file:./tmp/energy.db'
const databaseUrl = normalizeSqliteUrl(configuredDatabaseUrl)

export default definePrismaConfig({
  orm: ormConfig({
    contract: './schema.prisma',
    output: './src/lib/contract',
    migrations: { dir: './migrations' },
    db: { connection: databaseUrl },
  }),
})

function normalizeSqliteUrl(url: string): string {
  if (!url.startsWith('file:')) {
    return url
  }
  const path = url.slice('file:'.length)
  return path.startsWith('/') ? url : `file:${resolve(process.cwd(), path)}`
}
