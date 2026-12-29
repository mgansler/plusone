import { EventEmitter } from 'node:events'
import type { ChildProcess } from 'node:child_process'
import { readFile, rm } from 'node:fs/promises'
import { spawn } from 'node:child_process'

import type { ExecutorContext } from '@nx/devkit'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import runExecutor from './executor'

vi.mock('node:child_process', () => ({ spawn: vi.fn() }))
vi.mock('node:fs/promises', () => ({ readFile: vi.fn(), rm: vi.fn() }))

const mockedSpawn = vi.mocked(spawn)
const mockedReadFile = vi.mocked(readFile)
const mockedRm = vi.mocked(rm)

function createChildProcess(exitCode: number): ChildProcess {
  const childProcess = new EventEmitter() as ChildProcess
  Object.assign(childProcess, {
    stdout: new EventEmitter(),
    stderr: new EventEmitter(),
  })
  setImmediate(() => childProcess.emit('close', exitCode))
  return childProcess
}

function createContext(): ExecutorContext {
  return {
    root: '/workspace',
    projectName: 'test-e2e',
    projectsConfigurations: {
      version: 2,
      projects: {
        'test-e2e': { root: 'apps/test/test-e2e' },
      },
    },
  } as unknown as ExecutorContext
}

describe('e2e-db-setup executor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedRm.mockResolvedValue(undefined)
  })

  it('removes the database, emits the contract, applies migrations and runs the seed in order', async () => {
    mockedSpawn
      .mockReturnValueOnce(createChildProcess(0))
      .mockReturnValueOnce(createChildProcess(0))
      .mockReturnValueOnce(createChildProcess(0))

    const result = await runExecutor(
      {
        databaseFile: '../../../libs/test/test.db',
        databaseUrlEnv: 'TEST_DATABASE_URL',
        env: { TEST_SETUP_FLAG: 'true' },
        seedFile: '../../../libs/test/src/seed.ts',
        seedTsConfig: '../../../libs/test/tsconfig.lib.json',
      },
      createContext(),
    )

    expect(result).toEqual({ success: true })
    expect(mockedRm).toHaveBeenCalledWith('/workspace/libs/test/test.db', { force: true })
    expect(mockedSpawn).toHaveBeenNthCalledWith(
      1,
      'yarn',
      ['prisma', 'contract', 'emit', '--config', '/workspace/libs/test/prisma.config.ts'],
      expect.objectContaining({
        cwd: '/workspace',
        env: expect.objectContaining({
          TEST_DATABASE_URL: 'file:/workspace/libs/test/test.db',
          TEST_SETUP_FLAG: 'true',
        }),
      }),
    )
    expect(mockedSpawn).toHaveBeenNthCalledWith(
      2,
      'yarn',
      ['prisma', 'db', 'migrate', '--no-advance-ref', '--config', '/workspace/libs/test/prisma.config.ts'],
      expect.any(Object),
    )
    expect(mockedSpawn).toHaveBeenNthCalledWith(
      3,
      'yarn',
      ['ts-node', '-r', 'tsconfig-paths/register', '/workspace/libs/test/src/seed.ts'],
      expect.objectContaining({
        env: expect.objectContaining({ TS_NODE_PROJECT: '/workspace/libs/test/tsconfig.lib.json' }),
      }),
    )
  })

  it('stops when a Prisma command fails', async () => {
    mockedSpawn.mockReturnValueOnce(createChildProcess(1))

    const result = await runExecutor(
      { databaseFile: '../../../libs/test/test.db', databaseUrlEnv: 'TEST_DATABASE_URL' },
      createContext(),
    )

    expect(result).toEqual({ success: false })
    expect(mockedSpawn).toHaveBeenCalledTimes(1)
  })

  it('sets up the database without running a seed script when none is configured', async () => {
    mockedSpawn.mockReturnValueOnce(createChildProcess(0)).mockReturnValueOnce(createChildProcess(0))

    const result = await runExecutor(
      { databaseFile: '../../../libs/test/test.db', databaseUrlEnv: 'TEST_DATABASE_URL' },
      createContext(),
    )

    expect(result).toEqual({ success: true })
    expect(mockedSpawn).toHaveBeenCalledTimes(2)
    expect(mockedSpawn).toHaveBeenNthCalledWith(
      2,
      'yarn',
      ['prisma', 'db', 'migrate', '--no-advance-ref', '--config', '/workspace/libs/test/prisma.config.ts'],
      expect.any(Object),
    )
  })

  it('reads the database URL environment variable from a config constant', async () => {
    mockedReadFile.mockResolvedValue(`
      const DATABASE_URL_ENV = 'TEST_DATABASE_URL'
      export default defineConfig({
        datasource: { url: env<PrismaEnv>(DATABASE_URL_ENV) },
      })
    `)
    mockedSpawn.mockReturnValueOnce(createChildProcess(0)).mockReturnValueOnce(createChildProcess(0))

    const result = await runExecutor({ databaseFile: '../../../libs/test/test.db' }, createContext())

    expect(result).toEqual({ success: true })
    expect(mockedReadFile).toHaveBeenCalledWith('/workspace/libs/test/prisma.config.ts', 'utf8')
    expect(mockedSpawn).toHaveBeenNthCalledWith(
      1,
      'yarn',
      ['prisma', 'contract', 'emit', '--config', '/workspace/libs/test/prisma.config.ts'],
      expect.objectContaining({
        env: expect.objectContaining({ TEST_DATABASE_URL: 'file:/workspace/libs/test/test.db' }),
      }),
    )
  })

  it('reads the database URL environment variable from a string literal', async () => {
    mockedReadFile.mockResolvedValue(`
      export default defineConfig({
        datasource: { url: env<PrismaEnv>('TEST_DATABASE_URL') },
      })
    `)
    mockedSpawn.mockReturnValueOnce(createChildProcess(0)).mockReturnValueOnce(createChildProcess(0))

    const result = await runExecutor({ databaseFile: '../../../libs/test/test.db' }, createContext())

    expect(result).toEqual({ success: true })
    expect(mockedSpawn).toHaveBeenNthCalledWith(
      1,
      'yarn',
      ['prisma', 'contract', 'emit', '--config', '/workspace/libs/test/prisma.config.ts'],
      expect.objectContaining({
        env: expect.objectContaining({ TEST_DATABASE_URL: 'file:/workspace/libs/test/test.db' }),
      }),
    )
  })

  it('reads the database URL environment variable from a Prisma 8 connection', async () => {
    mockedReadFile.mockResolvedValue(`
      export default definePrismaConfig({
        orm: defineConfig({ db: { connection: process.env['TEST_DATABASE_URL'] } }),
      })
    `)
    mockedSpawn.mockReturnValueOnce(createChildProcess(0)).mockReturnValueOnce(createChildProcess(0))

    const result = await runExecutor({ databaseFile: '../../../libs/test/test.db' }, createContext())

    expect(result).toEqual({ success: true })
    expect(mockedSpawn).toHaveBeenNthCalledWith(
      1,
      'yarn',
      ['prisma', 'contract', 'emit', '--config', '/workspace/libs/test/prisma.config.ts'],
      expect.objectContaining({
        env: expect.objectContaining({ TEST_DATABASE_URL: 'file:/workspace/libs/test/test.db' }),
      }),
    )
  })

  it('does not remove the database when the config has no database URL env call', async () => {
    mockedReadFile.mockResolvedValue('export default defineConfig({ datasource: {} })')

    const result = await runExecutor({ databaseFile: '../../../libs/test/test.db' }, createContext())

    expect(result).toEqual({ success: false })
    expect(mockedRm).not.toHaveBeenCalled()
    expect(mockedSpawn).not.toHaveBeenCalled()
  })

  it('rejects database paths outside the workspace without deleting files', async () => {
    const result = await runExecutor(
      { databaseFile: '../../../../outside.db', databaseUrlEnv: 'TEST_DATABASE_URL' },
      createContext(),
    )

    expect(result).toEqual({ success: false })
    expect(mockedRm).not.toHaveBeenCalled()
    expect(mockedSpawn).not.toHaveBeenCalled()
  })
})
