import { resolve } from 'node:path'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createAdapter } from './create-adapter'

const { prismaBetterSqlite3 } = vi.hoisted(() => ({ prismaBetterSqlite3: vi.fn() }))

vi.mock('@prisma/adapter-better-sqlite3', () => ({ PrismaBetterSqlite3: prismaBetterSqlite3 }))

describe('createAdapter', () => {
  beforeEach(() => {
    prismaBetterSqlite3.mockClear()
  })

  it('resolves relative SQLite file URLs from the current working directory', () => {
    createAdapter('file:./tmp/energy.db')

    expect(prismaBetterSqlite3).toHaveBeenCalledWith(
      { url: `file:${resolve(process.cwd(), './tmp/energy.db')}` },
      { timestampFormat: 'unixepoch-ms' },
    )
  })

  it('preserves absolute SQLite file URLs', () => {
    createAdapter('file:/var/tmp/energy.db')

    expect(prismaBetterSqlite3).toHaveBeenCalledWith(
      { url: 'file:/var/tmp/energy.db' },
      { timestampFormat: 'unixepoch-ms' },
    )
  })
})
