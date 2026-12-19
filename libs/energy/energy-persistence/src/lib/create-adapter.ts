import { resolve } from 'node:path'

import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'

export function createAdapter(databaseUrl: string): PrismaBetterSqlite3 {
  const path = databaseUrl.slice('file:'.length)
  const url = path.startsWith('/') ? databaseUrl : `file:${resolve(process.cwd(), path)}`

  return new PrismaBetterSqlite3({ url }, { timestampFormat: 'unixepoch-ms' })
}
