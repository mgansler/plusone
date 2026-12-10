import { join } from 'node:path'

import Database from 'better-sqlite3'

const DATABASE_FILE_NAME = 'gpx-toolbox-e2e.db'

/**
 * Relative to the persistence lib, as Prisma resolves it relative to its prisma.config.ts
 * and the backend falls back to the lib directory. Must match the `e2e-db-setup` target.
 */
export const DATABASE_URL = `file:./${DATABASE_FILE_NAME}`

/** Created by the `e2e-db-setup` target */
const DATABASE_FILE = join(__dirname, '../../../../../libs/gpx-toolbox/persistence', DATABASE_FILE_NAME)

/** Delete all data, so every test starts with an empty database */
export function resetDatabase(): null {
  // fileMustExist: never create an empty database without tables, which the backend would then pick up
  const db = new Database(DATABASE_FILE, { fileMustExist: true })
  try {
    db.exec('DELETE FROM activities; DELETE FROM routes; DELETE FROM identities; DELETE FROM users;')
  } finally {
    db.close()
  }
  return null
}
