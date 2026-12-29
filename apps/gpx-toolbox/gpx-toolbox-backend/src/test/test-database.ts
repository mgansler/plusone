import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { PrismaService } from '@plusone/gpx-toolbox-persistence'

const WORKSPACE_ROOT = resolve(__dirname, '../../../../../')
const PRISMA_CONFIG = join(WORKSPACE_ROOT, 'libs/gpx-toolbox/persistence/prisma.config.ts')

export type TestDatabase = {
  prisma: PrismaService
  /** Delete all rows, call between tests */
  reset: () => Promise<void>
  /** Disconnect and delete the database file */
  close: () => Promise<void>
}

/**
 * Create a fresh SQLite database in a temp directory with the Prisma 8 baseline applied, and a
 * `PrismaService` connected to it. Used by the integration tests to run the real queries.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  const dir = mkdtempSync(join(tmpdir(), 'gpx-toolbox-test-'))
  const file = join(dir, 'test.db')
  const originalDatabaseUrl = process.env['GPX_TOOLBOX_DATABASE_URL']

  process.env.GPX_TOOLBOX_DATABASE_URL = `file:${file}`
  execFileSync('yarn', ['prisma', 'db', 'migrate', '--config', PRISMA_CONFIG], {
    cwd: WORKSPACE_ROOT,
    env: process.env,
  })
  const prisma = new PrismaService()
  await prisma.db.connect()

  return {
    prisma,
    reset: async () => {
      const activities = await prisma.orm.Activity.select('id').all()
      if (activities.length > 0) {
        await prisma.orm.Activity.where((activity) => activity.id.in(activities.map(({ id }) => id))).deleteAll()
      }
      const routes = await prisma.orm.Route.select('id').all()
      if (routes.length > 0) {
        await prisma.orm.Route.where((route) => route.id.in(routes.map(({ id }) => id))).deleteAll()
      }
      const stravaConnections = await prisma.orm.StravaConnection.select('userId').all()
      if (stravaConnections.length > 0) {
        await prisma.orm.StravaConnection.where((connection) =>
          connection.userId.in(stravaConnections.map(({ userId }) => userId)),
        ).deleteAll()
      }
      const identities = await prisma.orm.Identity.select('id').all()
      if (identities.length > 0) {
        await prisma.orm.Identity.where((identity) => identity.id.in(identities.map(({ id }) => id))).deleteAll()
      }
      const users = await prisma.orm.User.select('id').all()
      if (users.length > 0) {
        await prisma.orm.User.where((user) => user.id.in(users.map(({ id }) => id))).deleteAll()
      }
    },
    close: async () => {
      await prisma.db.close()
      rmSync(dir, { recursive: true, force: true })
      if (originalDatabaseUrl === undefined) {
        delete process.env['GPX_TOOLBOX_DATABASE_URL']
      } else {
        process.env['GPX_TOOLBOX_DATABASE_URL'] = originalDatabaseUrl
      }
    },
  }
}
