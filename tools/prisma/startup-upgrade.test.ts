import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { after, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { persistenceProjects } from './persistence-projects.ts'
import { prisma7Migrations } from './prisma7-migrations.ts'
import {
  assertPrisma7MigrationsApplied,
  decideStartupAction,
  isUnsigned,
  runStartupUpgrade,
} from './startup-upgrade.ts'

const toolsDirectory = fileURLToPath(new URL('.', import.meta.url))
const workspaceRoot = resolve(toolsDirectory, '../..')
const fixturesDirectory = join(toolsDirectory, 'fixtures/prisma7')

const temporaryDirectories: Array<string> = []
after(() => {
  for (const directory of temporaryDirectories) rmSync(directory, { force: true, recursive: true })
})

function temporaryDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'prisma8-startup-'))
  temporaryDirectories.push(directory)
  return directory
}

/** Builds the database Prisma 7 left behind: every fixture migration applied, recorded in `_prisma_migrations`. */
function createPrisma7Database(projectName: string, path: string, migrations = prisma7Migrations[projectName]) {
  const database = new DatabaseSync(path)
  try {
    database.exec(`CREATE TABLE "_prisma_migrations" (
      "id" TEXT PRIMARY KEY NOT NULL, "checksum" TEXT NOT NULL, "finished_at" DATETIME, "migration_name" TEXT NOT NULL,
      "logs" TEXT, "rolled_back_at" DATETIME, "started_at" DATETIME NOT NULL DEFAULT current_timestamp,
      "applied_steps_count" INTEGER UNSIGNED NOT NULL DEFAULT 0)`)
    for (const name of migrations) {
      database.exec(readFileSync(join(fixturesDirectory, projectName, name, 'migration.sql'), 'utf8'))
      database
        .prepare(
          'INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name, applied_steps_count) VALUES (?, ?, ?, ?, 1)',
        )
        .run(name, 'checksum', Date.now(), name)
    }
  } finally {
    database.close()
  }
}

async function upgrade(projectName: string, path: string, backupDir: string, log: Array<string> = []) {
  const project = persistenceProjects[projectName]
  await runStartupUpgrade(projectName, {
    cwd: join(workspaceRoot, project.projectRoot),
    env: {
      ...process.env,
      DO_NOT_TRACK: '1',
      [project.envName]: `file:${path}`,
      PRISMA_UPGRADE_BACKUP_DIR: backupDir,
    },
    log: (message) => log.push(message),
  })
  return log
}

async function openPrisma8(projectName: string, path: string) {
  const { default: sqlite } = await import('@prisma/orm-sqlite/runtime')
  const { contractFromJson } = await import('@prisma/orm-sqlite/static')
  const contractPath = join(
    workspaceRoot,
    persistenceProjects[projectName].projectRoot,
    'src/lib/contract/contract.json',
  )
  const contract = contractFromJson(JSON.parse(readFileSync(contractPath, 'utf8')))
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the contract type is emitted per project
  const db = sqlite({ contract, path }) as any
  await db.connect()
  return db
}

const sqliteProjects = Object.entries(persistenceProjects)
  .filter(([, project]) => project.database === 'sqlite')
  .map(([name]) => name)

describe('startup decisions', () => {
  test('adopts only unsigned databases with Prisma 7 traces', () => {
    assert.equal(
      decideStartupAction({ unsigned: false, hasApplicationTables: true, hasPrisma7History: true }),
      'migrate',
    )
    assert.equal(
      decideStartupAction({ unsigned: true, hasApplicationTables: false, hasPrisma7History: false }),
      'migrate',
    )
    assert.equal(decideStartupAction({ unsigned: true, hasApplicationTables: true, hasPrisma7History: false }), 'adopt')
    assert.equal(decideStartupAction({ unsigned: true, hasApplicationTables: false, hasPrisma7History: true }), 'adopt')
  })

  test('reads the signature state from migration status', () => {
    assert.equal(isUnsigned({ result: { spaces: [{ origin: 'unsigned' }] } }), true)
    assert.equal(isUnsigned({ spaces: [{ origin: 'signed' }] }), false)
    assert.throws(() => isUnsigned({ result: {} }), /did not include contract-space origins/)
  })

  test('requires exactly the Prisma 7 migrations the baseline starts from', () => {
    assertPrisma7MigrationsApplied('trailcare', prisma7Migrations['trailcare'])
    assert.throws(() => assertPrisma7MigrationsApplied('trailcare', undefined), /no Prisma 7 migration history/)
    assert.throws(
      () => assertPrisma7MigrationsApplied('trailcare', prisma7Migrations['trailcare'].slice(0, -1)),
      /lacks Prisma 7 migrations the Prisma 8 baseline starts from: 20261210142000_trail_reports/,
    )
    assert.throws(
      () => assertPrisma7MigrationsApplied('trailcare', [...prisma7Migrations['trailcare'], '20270101000000_later']),
      /does not know: 20270101000000_later/,
    )
  })

  test('lists every Prisma 7 migration kept as a fixture', () => {
    for (const projectName of Object.keys(persistenceProjects)) {
      assert.deepEqual(readdirSync(join(fixturesDirectory, projectName)).sort(), [...prisma7Migrations[projectName]])
    }
  })
})

describe('adopting Prisma 7 SQLite databases', { concurrency: false }, () => {
  for (const projectName of sqliteProjects) {
    test(`${projectName}: rebuilds the database on the Prisma 8 baseline and signs it`, async () => {
      const directory = temporaryDirectory()
      const path = join(directory, `${projectName}.db`)
      createPrisma7Database(projectName, path)

      const log = await upgrade(projectName, path, join(directory, 'backups'))

      assert.ok(log.some((message) => message.startsWith('Replaced')))
      assert.equal(readdirSync(join(directory, 'backups')).length, 1)
      assert.deepEqual(readdirSync(directory).sort(), ['backups', `${projectName}.db`])

      const secondRun = await upgrade(projectName, path, join(directory, 'backups'))
      assert.deepEqual(secondRun, [], 'a signed database is only migrated')
    })
  }

  test('trailcare: keeps every row and converts DateTime values', async () => {
    const directory = temporaryDirectory()
    const path = join(directory, 'trailcare.db')
    createPrisma7Database('trailcare', path)
    const legacy = new DatabaseSync(path)
    legacy.exec(`
      INSERT INTO TrailArea (id, name, createdAt, updatedAt) VALUES (7, 'Area', 1735470000123, 1735470000456);
      INSERT INTO Trail (id, name, trailAreaId, createdAt, updatedAt) VALUES (3, 'Trail', 7, '2024-12-29 11:00:00', 1735470000123);
      INSERT INTO AccessPassword (id, label, passwordHash, isCareTeam, createdAt, updatedAt)
        VALUES (42, 'Team', 'hash', true, 1735470000123, 1735470000123);
      DELETE FROM AccessPassword WHERE id = 42;
      INSERT INTO AccessPassword (id, label, passwordHash, isCareTeam, createdAt, updatedAt)
        VALUES (5, 'Team', 'hash', true, 1735470000123, 1735470000123);
    `)
    legacy.close()

    await upgrade('trailcare', path, join(directory, 'backups'))

    const raw = new DatabaseSync(path, { readOnly: true })
    assert.deepEqual(
      { ...(raw.prepare('SELECT createdAt, updatedAt FROM TrailArea').get() as object) },
      { createdAt: '2024-12-29T11:00:00.123Z', updatedAt: '2024-12-29T11:00:00.456Z' },
    )
    assert.deepEqual(
      { ...(raw.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'AccessPassword'").get() as object) },
      { seq: 42 },
      'AUTOINCREMENT does not hand out deleted ids again',
    )
    raw.close()

    const db = await openPrisma8('trailcare', path)
    try {
      const trail = await db.orm.Trail.where({ id: 3 }).first()
      assert.equal(trail.createdAt.toISOString(), '2024-12-29T11:00:00.000Z')
      const password = await db.orm.AccessPassword.where({ id: 5 }).first()
      assert.equal(password.isCareTeam, true)
    } finally {
      await db.close()
    }
  })

  test('market: makes Decimal values readable', async () => {
    const directory = temporaryDirectory()
    const path = join(directory, 'market.db')
    createPrisma7Database('market', path)
    const legacy = new DatabaseSync(path)
    legacy.exec(`INSERT INTO PaperPortfolio (id, initialBalance, cash, createdAt, updatedAt)
      VALUES ('paper', '10000', '9876.54', 1735470000123, 1735470000123)`)
    assert.deepEqual(
      { ...(legacy.prepare('SELECT typeof(cash) AS type FROM PaperPortfolio').get() as object) },
      { type: 'real' },
      'Prisma 7 left Decimal values as numbers',
    )
    legacy.close()

    await upgrade('market', path, join(directory, 'backups'))

    const db = await openPrisma8('market', path)
    try {
      const portfolio = await db.orm.PaperPortfolio.where({ id: 'paper' }).first()
      assert.equal(portfolio.cash, '9876.54')
      assert.equal(portfolio.initialBalance, '10000')
    } finally {
      await db.close()
    }
  })

  test('refuses a database that misses a Prisma 7 migration and leaves it untouched', async () => {
    const directory = temporaryDirectory()
    const path = join(directory, 'trailcare.db')
    createPrisma7Database('trailcare', path, prisma7Migrations['trailcare'].slice(0, -1))
    const before = readFileSync(path)

    await assert.rejects(upgrade('trailcare', path, join(directory, 'backups')), /20261210142000_trail_reports/)

    assert.deepEqual(readFileSync(path), before)
  })

  test('refuses to adopt without a backup directory', async () => {
    const directory = temporaryDirectory()
    const path = join(directory, 'trailcare.db')
    createPrisma7Database('trailcare', path)
    const project = persistenceProjects['trailcare']
    const env = { ...process.env, DO_NOT_TRACK: '1', [project.envName]: `file:${path}` }
    delete env['PRISMA_UPGRADE_BACKUP_DIR']

    await assert.rejects(
      runStartupUpgrade('trailcare', { cwd: join(workspaceRoot, project.projectRoot), env, log: () => undefined }),
      /PRISMA_UPGRADE_BACKUP_DIR is required/,
    )
  })

  test('applies the baseline to a new database', async () => {
    const directory = temporaryDirectory()
    const path = join(directory, 'nested', 'trailcare.db')

    const log = await upgrade('trailcare', path, join(directory, 'backups'))

    assert.deepEqual(log, [])
    const raw = new DatabaseSync(path, { readOnly: true })
    assert.ok(raw.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'TrailArea'").get())
    raw.close()
  })
})
