import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const DATABASE_FILE_NAME = 'gpx-toolbox-e2e.db'

/**
 * For the backend: it resolves a relative path against its working directory and falls back to the persistence lib,
 * where the `e2e-db-setup` target creates the file. Must match the target's `databaseFile`.
 */
export const DATABASE_URL = `file:./${DATABASE_FILE_NAME}`

/** Created by the `e2e-db-setup` target */
const DATABASE_FILE = join(__dirname, '../../../../../libs/gpx-toolbox/persistence', DATABASE_FILE_NAME)

/** Delete all data, so every test starts with an empty database */
export function resetDatabase(): null {
  if (!existsSync(DATABASE_FILE)) {
    throw new Error(`E2E database '${DATABASE_FILE}' has not been initialized`)
  }
  const db = new DatabaseSync(DATABASE_FILE)
  try {
    db.exec('DELETE FROM activities; DELETE FROM routes; DELETE FROM identities; DELETE FROM users;')
  } finally {
    db.close()
  }
  return null
}
