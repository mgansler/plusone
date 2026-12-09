import { existsSync, readFileSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

import type { LoggerService } from '@nestjs/common'

import { FileLogger } from './file.logger'

describe('FileLogger', () => {
  const logFilePath = resolve(process.cwd(), 'tmp', 'market-news-trader-file-logger-test.log')

  afterEach(() => {
    vi.unstubAllEnvs()
    rmSync(logFilePath, { force: true })
  })

  it('writes structured log records with timestamps and contexts', () => {
    vi.stubEnv('MARKET_NEWS_TRADER_FILE_LOGGER_ENABLED', 'true')
    const consoleLogger = {
      log: vi.fn(),
      error: vi.fn(),
      warn: vi.fn(),
    } as unknown as LoggerService
    const logger = new FileLogger(logFilePath, consoleLogger)

    logger.log('Ingestion cycle completed.', 'IngestionService')

    const record = JSON.parse(readFileSync(logFilePath, 'utf8')) as Record<string, unknown>
    expect(record).toMatchObject({ level: 'log', context: 'IngestionService', message: 'Ingestion cycle completed.' })
    expect(typeof record.timestamp).toBe('string')
    expect(consoleLogger.log).toHaveBeenCalledWith('Ingestion cycle completed.', 'IngestionService')
  })

  it('does not create a file by default but still forwards logs to the console', () => {
    vi.stubEnv('MARKET_NEWS_TRADER_FILE_LOGGER_ENABLED', '')
    const consoleLogger = { log: vi.fn() } as unknown as LoggerService
    const logger = new FileLogger(logFilePath, consoleLogger)

    logger.log('Ingestion cycle completed.', 'IngestionService')

    expect(existsSync(logFilePath)).toBe(false)
    expect(consoleLogger.log).toHaveBeenCalledWith('Ingestion cycle completed.', 'IngestionService')
  })
})
