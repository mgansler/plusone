import { DatabaseSync } from 'node:sqlite'

/** The part of an emitted Prisma 8 SQLite contract that describes the tables. */
export type SqliteContract = {
  storage: {
    namespaces: Record<
      string,
      { entries: { table?: Record<string, { columns: Record<string, { codecId: string; nullable: boolean }> }> } }
    >
  }
}

type SqliteValue = null | number | bigint | string | Uint8Array

/** Tables a Prisma 7 database holds besides the application's own, which the copy leaves behind. */
const IGNORED_LEGACY_TABLES = new Set(['_prisma_migrations', 'sqlite_sequence'])

export type CopiedTable = { table: string; rows: number }

export function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`
}

export function quoteString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`
}

export function getContractTables(contract: SqliteContract): Map<string, Map<string, string>> {
  const tables = new Map<string, Map<string, string>>()
  for (const namespace of Object.values(contract.storage.namespaces)) {
    for (const [table, definition] of Object.entries(namespace.entries.table ?? {})) {
      tables.set(table, new Map(Object.entries(definition.columns).map(([column, { codecId }]) => [column, codecId])))
    }
  }
  return tables
}

const ISO_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/
const DATE_TIME = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?$/i
const INTEGER_TEXT = /^-?\d+$/

/**
 * The text Prisma 8 stores for a `DateTime` (`2024-01-01T00:00:00.000Z`). Prisma 7 wrote milliseconds since 1970;
 * SQL defaults such as `CURRENT_TIMESTAMP` wrote `2024-01-01 00:00:00`, which, like any text without an offset, is UTC.
 */
export function toDateTimeText(value: SqliteValue): string | null {
  if (value === null) return null
  let milliseconds: number
  if (typeof value === 'number' || typeof value === 'bigint') {
    milliseconds = Number(value)
  } else if (typeof value === 'string') {
    const text = value.trim()
    if (INTEGER_TEXT.test(text)) {
      milliseconds = Number(text)
    } else if (ISO_DATE_ONLY.test(text)) {
      milliseconds = Date.parse(`${text}T00:00:00Z`)
    } else {
      const match = DATE_TIME.exec(text)
      const offset = (match?.[3] ?? 'Z').replace(/^([+-]\d{2})(\d{2})$/, '$1:$2')
      milliseconds = match ? Date.parse(`${match[1]}T${match[2]}${offset}`) : Number.NaN
    }
  } else {
    throw new Error('a blob is not a date and time')
  }

  const date = new Date(milliseconds)
  if (!Number.isFinite(milliseconds) || Number.isNaN(date.getTime())) {
    throw new Error(`${String(value)} is not a date and time`)
  }
  return date.toISOString()
}

const DECIMAL_TEXT = /^([+-]?)(\d+)(?:\.(\d+))?$/

function printDecimal(sign: string, integerPart: string, fractionPart: string): string {
  const integer = integerPart.replace(/^0+(?=\d)/, '')
  const decimal = fractionPart ? `${integer}.${fractionPart}` : integer
  const isZero = /^[0.]+$/.test(decimal)
  return sign === '-' && !isZero ? `-${decimal}` : decimal
}

/** Writes the shortest text JavaScript prints for a number, such as `1e-7`, without an exponent. */
function expandExponent(text: string): string {
  const match = /^(-?)(\d+)(?:\.(\d+))?e([+-]\d+)$/i.exec(text)
  if (!match) return text
  const [, sign, integerDigits, fractionDigits = '', exponentText] = match
  const digits = `${integerDigits}${fractionDigits}`
  const point = integerDigits.length + Number(exponentText)
  const expanded =
    point <= 0
      ? `0.${'0'.repeat(-point)}${digits}`
      : point >= digits.length
        ? `${digits}${'0'.repeat(point - digits.length)}`
        : `${digits.slice(0, point)}.${digits.slice(point)}`
  return `${sign}${expanded}`
}

/**
 * The text Prisma 8 stores for a `Decimal`. Prisma 7 declared those columns `DECIMAL`, so SQLite kept the values as
 * `INTEGER` or `REAL`, which the Prisma 8 codec cannot read.
 */
export function toDecimalText(value: SqliteValue): string | null {
  if (value === null) return null
  if (typeof value === 'bigint') return value.toString()
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error(`${value} is not a decimal number`)
    if (Number.isInteger(value)) return BigInt(value).toString()
    return expandExponent(String(value))
  }
  if (typeof value === 'string') {
    const match = DECIMAL_TEXT.exec(value.trim())
    if (!match) throw new Error(`'${value}' is not a decimal number`)
    return printDecimal(match[1], match[2], match[3] ?? '')
  }
  throw new Error('a blob is not a decimal number')
}

export function toBooleanInteger(value: SqliteValue): number | null {
  if (value === null) return null
  if (value === 0 || value === 0n || value === 'false' || value === '0') return 0
  if (value === 1 || value === 1n || value === 'true' || value === '1') return 1
  throw new Error(`${String(value)} is not a boolean`)
}

export function convertValue(codecId: string, value: SqliteValue): SqliteValue {
  switch (codecId) {
    case 'sqlite/datetime@1':
      return toDateTimeText(value)
    case 'sqlite/decimal@1':
      return toDecimalText(value)
    case 'sqlite/boolean@1':
      return toBooleanInteger(value)
    default:
      return value
  }
}

function tableNames(database: DatabaseSync, schema: string): Set<string> {
  const rows = database
    .prepare(`SELECT name FROM ${schema}.sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_stat%'`)
    .all() as Array<{ name: string }>
  return new Set(rows.map(({ name }) => name))
}

function columnNames(database: DatabaseSync, schema: string, table: string): Array<string> {
  const rows = database.prepare(`PRAGMA ${schema}.table_info(${quoteIdentifier(table)})`).all() as Array<{
    name: string
  }>
  return rows.map(({ name }) => name)
}

function countRows(database: DatabaseSync, schema: string, table: string): number {
  const row = database.prepare(`SELECT COUNT(*) AS count FROM ${schema}.${quoteIdentifier(table)}`).get() as {
    count: number
  }
  return row.count
}

/**
 * Copies every row of a Prisma 7 SQLite database into a database the Prisma 8 baseline has just created, converting
 * the values whose storage changed. Throws, and leaves the target's transaction rolled back, when the two schemas do
 * not hold the same tables and columns, a value cannot be converted, a foreign key does not resolve or a row count
 * differs. The legacy database is only read.
 */
export function copyLegacyData(legacyPath: string, targetPath: string, contract: SqliteContract): Array<CopiedTable> {
  const contractTables = getContractTables(contract)
  const database = new DatabaseSync(targetPath)
  try {
    database.exec('PRAGMA foreign_keys = OFF')
    database.exec(`ATTACH DATABASE ${quoteString(legacyPath)} AS legacy`)

    const integrity = database.prepare('PRAGMA legacy.quick_check').all() as Array<{ quick_check: string }>
    if (integrity.length !== 1 || integrity[0].quick_check !== 'ok') {
      throw new Error(`The Prisma 7 database fails SQLite's integrity check: ${JSON.stringify(integrity)}`)
    }

    const legacyTables = tableNames(database, 'legacy')
    const targetTables = tableNames(database, 'main')
    const unknownTables = [...legacyTables].filter(
      (table) => !IGNORED_LEGACY_TABLES.has(table) && !contractTables.has(table),
    )
    if (unknownTables.length > 0) {
      throw new Error(`The Prisma 7 database has tables the contract does not describe: ${unknownTables.join(', ')}`)
    }
    const missingTables = [...contractTables.keys()].filter(
      (table) => !legacyTables.has(table) || !targetTables.has(table),
    )
    if (missingTables.length > 0) {
      throw new Error(`Contract tables missing from the Prisma 7 or the new database: ${missingTables.join(', ')}`)
    }

    const copied: Array<CopiedTable> = []
    database.exec('BEGIN IMMEDIATE')
    try {
      for (const [table, codecs] of contractTables) {
        const legacyColumns = columnNames(database, 'legacy', table)
        const targetColumns = columnNames(database, 'main', table)
        const onlyLegacy = legacyColumns.filter((column) => !targetColumns.includes(column))
        const onlyTarget = targetColumns.filter((column) => !legacyColumns.includes(column))
        if (onlyLegacy.length > 0 || onlyTarget.length > 0) {
          throw new Error(
            `Columns of '${table}' differ: only in Prisma 7 [${onlyLegacy.join(', ')}], only in Prisma 8 [${onlyTarget.join(', ')}]`,
          )
        }

        const columnList = targetColumns.map(quoteIdentifier).join(', ')
        const select = database.prepare(`SELECT ${columnList} FROM legacy.${quoteIdentifier(table)}`)
        select.setReadBigInts(true)
        const insert = database.prepare(
          `INSERT INTO main.${quoteIdentifier(table)} (${columnList}) VALUES (${targetColumns.map(() => '?').join(', ')})`,
        )

        let rows = 0
        for (const row of select.iterate() as Iterable<Record<string, SqliteValue>>) {
          const values = targetColumns.map((column) => {
            try {
              return convertValue(codecs.get(column) ?? '', row[column])
            } catch (error) {
              throw new Error(
                `Cannot convert ${table}.${column} in row ${rows + 1}: ${error instanceof Error ? error.message : String(error)}`,
                { cause: error },
              )
            }
          })
          insert.run(...(values as Array<null | number | bigint | string | Uint8Array>))
          rows += 1
        }
        copied.push({ table, rows })
      }

      if (legacyTables.has('sqlite_sequence') && tableNames(database, 'main').has('sqlite_sequence')) {
        const sequences = database.prepare('SELECT name, seq FROM legacy.sqlite_sequence').all() as Array<{
          name: string
          seq: number
        }>
        for (const { name, seq } of sequences) {
          if (!contractTables.has(name)) continue
          const current = database.prepare('SELECT seq FROM main.sqlite_sequence WHERE name = ?').get(name) as
            { seq: number } | undefined
          if (!current) database.prepare('INSERT INTO main.sqlite_sequence (name, seq) VALUES (?, ?)').run(name, seq)
          else if (current.seq < seq)
            database.prepare('UPDATE main.sqlite_sequence SET seq = ? WHERE name = ?').run(seq, name)
        }
      }

      const violations = database.prepare('PRAGMA main.foreign_key_check').all()
      if (violations.length > 0) {
        throw new Error(
          `Foreign-key check found ${violations.length} violation(s): ${JSON.stringify(violations.slice(0, 5))}`,
        )
      }
      for (const { table, rows } of copied) {
        const legacyRows = countRows(database, 'legacy', table)
        const targetRows = countRows(database, 'main', table)
        if (legacyRows !== rows || targetRows !== rows) {
          throw new Error(
            `Row counts of '${table}' differ: Prisma 7 ${legacyRows}, copied ${rows}, Prisma 8 ${targetRows}`,
          )
        }
      }
      database.exec('COMMIT')
    } catch (error) {
      database.exec('ROLLBACK')
      throw error
    }
    database.exec('DETACH DATABASE legacy')
    return copied
  } finally {
    database.close()
  }
}
