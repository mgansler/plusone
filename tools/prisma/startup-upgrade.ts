import 'dotenv/config'

import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { persistenceProjects } from './persistence-projects.ts'
import { prisma7Migrations } from './prisma7-migrations.ts'
import { copyLegacyData, quoteString, type SqliteContract } from './sqlite-legacy-copy.ts'

type Contract = SqliteContract & {
  domain: { namespaces: Record<string, { models: Record<string, { storage: { table: string } }> }> }
}

type MigrationStatus = {
  result?: { spaces?: Array<{ origin?: string }> }
  spaces?: Array<{ origin?: string }>
}

/** What the startup has to do with a database before `db migrate`. */
export type StartupAction = 'migrate' | 'adopt'

export type DatabaseState = {
  /** Prisma 8 reports a contract space of the database as unsigned. */
  unsigned: boolean
  /** The database has a table of the application's contract. */
  hasApplicationTables: boolean
  /** The database has the `_prisma_migrations` table Prisma 7 kept. */
  hasPrisma7History: boolean
}

export type StartupOptions = {
  /** The directory holding `prisma.config.ts` and `src/lib/contract`: the deployed application's directory. */
  cwd?: string
  env?: NodeJS.ProcessEnv
  log?: (message: string) => void
}

type ExistingDatabase = { hasApplicationTables: boolean; applied?: Array<string> }

type Prisma = (args: Array<string>, env?: NodeJS.ProcessEnv) => string

const require = createRequire(import.meta.url)
const WORKING_COPY_MARKER = '.prisma8-upgrade-'

export function isUnsigned(status: unknown): boolean {
  const parsed = status as MigrationStatus | null
  const spaces = parsed?.result?.spaces ?? parsed?.spaces
  if (!Array.isArray(spaces) || !spaces.every((space) => typeof space.origin === 'string')) {
    throw new Error('Prisma migration status did not include contract-space origins')
  }
  return spaces.some(({ origin }) => origin === 'unsigned')
}

/**
 * A signed database and an empty one only need `db migrate`. An unsigned database with application tables or a
 * Prisma 7 history was built by Prisma 7 and has to be adopted first.
 */
export function decideStartupAction(state: DatabaseState): StartupAction {
  if (!state.unsigned) return 'migrate'
  return state.hasApplicationTables || state.hasPrisma7History ? 'adopt' : 'migrate'
}

/** Throws unless the database finished exactly the Prisma 7 migrations the Prisma 8 baseline starts from. */
export function assertPrisma7MigrationsApplied(projectName: string, applied: ReadonlyArray<string> | undefined): void {
  const expected = prisma7Migrations[projectName]
  if (!expected) throw new Error(`No Prisma 7 migration history is known for '${projectName}'`)
  if (!applied) {
    throw new Error(
      'The database has application tables but no Prisma 7 migration history (_prisma_migrations); refusing to adopt it',
    )
  }
  const missing = expected.filter((name) => !applied.includes(name))
  if (missing.length > 0) {
    throw new Error(
      `The database lacks Prisma 7 migrations the Prisma 8 baseline starts from: ${missing.join(', ')}. ` +
        'Deploy the last Prisma 7 release first, then this one.',
    )
  }
  const unknown = applied.filter((name) => !expected.includes(name))
  if (unknown.length > 0) {
    throw new Error(`The database has Prisma 7 migrations this release does not know: ${unknown.join(', ')}`)
  }
}

function getModelTables(contract: Contract): Array<string> {
  return [
    ...new Set(
      Object.values(contract.domain.namespaces).flatMap((namespace) =>
        Object.values(namespace.models).map((model) => model.storage.table),
      ),
    ),
  ]
}

function getSqlitePath(databaseUrl: string, cwd: string): string {
  if (!databaseUrl.startsWith('file:')) {
    throw new Error('SQLite database URLs must start with "file:"')
  }

  const urlPath = decodeURIComponent(databaseUrl.slice('file:'.length).split('?')[0])
  if (!urlPath) throw new Error('SQLite database URL must include a file path')
  return isAbsolute(urlPath) ? resolve(urlPath) : resolve(cwd, urlPath)
}

const APPLIED_PRISMA7_MIGRATIONS =
  'SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL'

function readSqliteDatabase(path: string, contract: Contract): ExistingDatabase {
  if (!existsSync(path)) return { hasApplicationTables: false }
  const database = new DatabaseSync(path, { readOnly: true })
  try {
    const tables = new Set(
      (database.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all() as Array<{ name: string }>).map(
        ({ name }) => name,
      ),
    )
    const applied = tables.has('_prisma_migrations')
      ? (database.prepare(APPLIED_PRISMA7_MIGRATIONS).all() as Array<{ migration_name: string }>).map(
          ({ migration_name }) => migration_name,
        )
      : undefined
    return { hasApplicationTables: getModelTables(contract).some((table) => tables.has(table)), applied }
  } finally {
    database.close()
  }
}

async function readPostgresDatabase(databaseUrl: string, contract: Contract): Promise<ExistingDatabase> {
  const { Client } = await import('pg')
  const client = new Client({ connectionString: databaseUrl })
  await client.connect()
  try {
    const result = await client.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_type = 'BASE TABLE'
         AND table_schema = current_schema()
         AND table_name = ANY($1::text[])`,
      [[...getModelTables(contract), '_prisma_migrations']],
    )
    const tables = new Set(result.rows.map(({ table_name }) => table_name))
    const applied = tables.has('_prisma_migrations')
      ? (await client.query<{ migration_name: string }>(APPLIED_PRISMA7_MIGRATIONS)).rows.map(
          ({ migration_name }) => migration_name,
        )
      : undefined
    tables.delete('_prisma_migrations')
    return { hasApplicationTables: tables.size > 0, applied }
  } finally {
    await client.end()
  }
}

function runPrisma(
  args: Array<string>,
  options: { cwd: string; env: NodeJS.ProcessEnv; printOutput: boolean },
): string {
  const packagePath = require.resolve('prisma/package.json', { paths: [options.cwd] })
  const prismaPackage = JSON.parse(readFileSync(packagePath, 'utf8')) as { bin: { prisma: string } }
  const prismaPath = resolve(dirname(packagePath), prismaPackage.bin.prisma)
  const result = spawnSync(process.execPath, [prismaPath, ...args], {
    cwd: options.cwd,
    encoding: 'utf8',
    env: { PRISMA_DISABLE_TELEMETRY: '1', ...options.env },
  })

  if (result.error) throw result.error
  if (result.stderr) process.stderr.write(result.stderr)
  if (result.status !== 0) {
    throw new Error(
      `Prisma command failed with exit code ${result.status}: prisma ${args.join(' ')}\n${result.stdout}${result.stderr}`,
    )
  }
  if (options.printOutput && result.stdout) process.stdout.write(result.stdout)
  return result.stdout
}

function workingCopyPrefix(path: string): string {
  return `.${basename(path)}${WORKING_COPY_MARKER}`
}

/** Removes the working copies an interrupted adoption left next to the database. */
function removeStaleWorkingCopies(path: string): void {
  for (const name of readdirSync(dirname(path))) {
    if (name.startsWith(workingCopyPrefix(path))) rmSync(join(dirname(path), name), { force: true })
  }
}

/** Writes the WAL back into the database file, so that no `-wal` file is left to be replayed into another file. */
function checkpoint(path: string): void {
  const database = new DatabaseSync(path)
  try {
    database.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  } finally {
    database.close()
  }
  const wal = `${path}-wal`
  if (existsSync(wal) && statSync(wal).size > 0) throw new Error(`'${wal}' could not be checkpointed`)
  rmSync(wal, { force: true })
  rmSync(`${path}-shm`, { force: true })
}

type SqliteAdoption = {
  path: string
  projectName: string
  envName: string
  configPath: string
  contract: Contract
  env: NodeJS.ProcessEnv
  prisma: Prisma
  log: (message: string) => void
}

/**
 * Adopts a Prisma 7 SQLite database. Prisma 8 cannot sign it in place: SQLite has no Prisma 7 contract form, and the
 * Prisma 8 contract names indexes and unique constraints and declares column types differently. So the baseline
 * builds a new, signed database next to it, the rows are copied over with their values converted, the copy is
 * verified, the original is backed up, and the copy replaces it in one rename. Until the rename the original is only
 * read.
 */
function adoptSqliteDatabase({ path, projectName, envName, configPath, contract, env, prisma, log }: SqliteAdoption) {
  const backupSetting = env['PRISMA_UPGRADE_BACKUP_DIR']
  if (!backupSetting) throw new Error('PRISMA_UPGRADE_BACKUP_DIR is required to adopt a Prisma 7 SQLite database')
  const backupDir = resolve(backupSetting)
  mkdirSync(backupDir, { recursive: true })
  const backupPath = join(backupDir, `${projectName}-prisma7-${new Date().toISOString().replaceAll(':', '-')}.db`)
  if (existsSync(backupPath)) throw new Error(`Backup file '${backupPath}' already exists`)

  const workingCopy = join(dirname(path), `${workingCopyPrefix(path)}${process.pid}-${Date.now()}.db`)
  const workingEnv = { ...env, [envName]: `file:${workingCopy}` }
  try {
    log(`Adopting the Prisma 7 database '${path}': applying the Prisma 8 baseline to a working copy`)
    prisma(['db', 'migrate', '--no-advance-ref', '--config', configPath], workingEnv)

    const copied = copyLegacyData(path, workingCopy, contract)
    log(`Copied ${copied.reduce((total, { rows }) => total + rows, 0)} row(s) of ${copied.length} table(s)`)

    prisma(['db', 'verify', '--config', configPath], workingEnv)

    checkpoint(path)
    const source = new DatabaseSync(path, { readOnly: true })
    try {
      source.exec(`VACUUM INTO ${quoteString(backupPath)}`)
    } finally {
      source.close()
    }
    log(`Backed up the Prisma 7 database to '${backupPath}'`)

    checkpoint(workingCopy)
    renameSync(workingCopy, path)
    log(`Replaced '${path}' with the adopted Prisma 8 database`)
  } finally {
    for (const suffix of ['', '-journal', '-wal', '-shm']) rmSync(`${workingCopy}${suffix}`, { force: true })
  }
}

export async function runStartupUpgrade(projectName: string, options: StartupOptions = {}): Promise<void> {
  const cwd = resolve(options.cwd ?? process.cwd())
  const env = options.env ?? process.env
  const log = options.log ?? ((message: string) => console.log(message))

  const project = persistenceProjects[projectName]
  if (!project) throw new Error(`Unknown persistence project '${projectName}'`)

  const databaseUrl = env[project.envName]
  if (!databaseUrl) throw new Error(`Missing environment variable '${project.envName}'`)

  const contract = JSON.parse(readFileSync(resolve(cwd, 'src/lib/contract/contract.json'), 'utf8')) as Contract
  const configPath = resolve(cwd, 'prisma.config.ts')
  const prisma: Prisma = (args, commandEnv = env) => runPrisma(args, { cwd, env: commandEnv, printOutput: true })

  let sqlitePath: string | undefined
  let existing: ExistingDatabase
  if (project.database === 'sqlite') {
    sqlitePath = getSqlitePath(databaseUrl, cwd)
    mkdirSync(dirname(sqlitePath), { recursive: true })
    removeStaleWorkingCopies(sqlitePath)
    existing = readSqliteDatabase(sqlitePath, contract)
  } else {
    existing = await readPostgresDatabase(databaseUrl, contract)
  }

  const statusOutput = runPrisma(['migration', 'status', '--json', '--config', configPath], {
    cwd,
    env,
    printOutput: false,
  })
  let status: unknown
  try {
    status = JSON.parse(statusOutput) as unknown
  } catch (error) {
    throw new Error('Prisma migration status did not return valid JSON', { cause: error })
  }

  const action = decideStartupAction({
    unsigned: isUnsigned(status),
    hasApplicationTables: existing.hasApplicationTables,
    hasPrisma7History: existing.applied !== undefined,
  })

  if (action === 'adopt') {
    assertPrisma7MigrationsApplied(projectName, existing.applied)
    if (sqlitePath) {
      adoptSqliteDatabase({
        path: sqlitePath,
        projectName,
        envName: project.envName,
        configPath,
        contract,
        env,
        prisma,
        log,
      })
    } else {
      log('Adopting the Prisma 7 database: signing it with the Prisma 8 contract')
      prisma(['db', 'sign', '--no-advance-ref', '--config', configPath])
    }
  }

  prisma(['db', 'migrate', '--no-advance-ref', '--config', configPath])
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const projectName = process.argv[2]
  if (!projectName) {
    console.error(`Usage: node --experimental-strip-types ${fileURLToPath(import.meta.url)} <persistence-project>`)
    process.exitCode = 1
  } else {
    runStartupUpgrade(projectName).catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error))
      process.exitCode = 1
    })
  }
}
