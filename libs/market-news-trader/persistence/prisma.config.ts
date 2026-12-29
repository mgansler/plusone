import 'dotenv/config'

import { isAbsolute, resolve } from 'node:path'

import { definePrismaConfig } from 'prisma/config'
import { defineConfig as ormConfig } from '@prisma/orm-sqlite/config'

export default definePrismaConfig({
  orm: ormConfig({
    contract: './schema.prisma',
    output: './src/lib/contract',
    migrations: { dir: './migrations' },
    db: { connection: resolveSqliteUrl(process.env['MARKET_NEWS_TRADER_DATABASE_URL']) },
  }),
})

/**
 * Resolves a relative SQLite URL against this directory, as Prisma 7 did and the runtime falls back to. Prisma 8
 * resolves it against the working directory, which would put the database wherever a command runs.
 */
function resolveSqliteUrl(url: string | undefined): string | undefined {
  if (!url?.startsWith('file:')) {
    return url
  }
  const path = url.slice('file:'.length)
  return isAbsolute(path) ? url : `file:${resolve(__dirname, path)}`
}
