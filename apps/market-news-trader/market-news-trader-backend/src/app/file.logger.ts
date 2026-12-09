import { appendFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import { ConsoleLogger } from '@nestjs/common'
import type { LoggerService } from '@nestjs/common'

type FileLogLevel = 'log' | 'error' | 'warn' | 'debug' | 'verbose' | 'fatal'

export class FileLogger implements LoggerService {
  private readonly consoleLogger: LoggerService

  constructor(
    private readonly filePath = resolve(process.cwd(), 'tmp', 'market-news-trader.log'),
    consoleLogger: LoggerService = new ConsoleLogger(),
  ) {
    this.consoleLogger = consoleLogger
  }

  get logFilePath() {
    return this.filePath
  }

  log(message: unknown, ...optionalParams: Array<unknown>) {
    this.write('log', message, optionalParams)
    this.consoleLogger.log(message, ...optionalParams)
  }

  error(message: unknown, ...optionalParams: Array<unknown>) {
    this.write('error', message, optionalParams)
    this.consoleLogger.error(message, ...optionalParams)
  }

  warn(message: unknown, ...optionalParams: Array<unknown>) {
    this.write('warn', message, optionalParams)
    this.consoleLogger.warn(message, ...optionalParams)
  }

  debug(message: unknown, ...optionalParams: Array<unknown>) {
    this.write('debug', message, optionalParams)
    this.consoleLogger.debug?.(message, ...optionalParams)
  }

  verbose(message: unknown, ...optionalParams: Array<unknown>) {
    this.write('verbose', message, optionalParams)
    this.consoleLogger.verbose?.(message, ...optionalParams)
  }

  fatal(message: unknown, ...optionalParams: Array<unknown>) {
    this.write('fatal', message, optionalParams)
    this.consoleLogger.fatal?.(message, ...optionalParams)
  }

  private write(level: FileLogLevel, message: unknown, optionalParams: Array<unknown>) {
    if (process.env.MARKET_NEWS_TRADER_FILE_LOGGER_ENABLED !== 'true') {
      return
    }

    const context = typeof optionalParams.at(-1) === 'string' ? optionalParams.at(-1) : undefined
    const details = context === undefined ? optionalParams : optionalParams.slice(0, -1)
    const record = {
      timestamp: new Date().toISOString(),
      level,
      ...(context === undefined ? {} : { context }),
      message: this.serialize(message),
      ...(details.length === 0 ? {} : { details: details.map((detail) => this.serialize(detail)) }),
    }

    try {
      mkdirSync(dirname(this.filePath), { recursive: true })
      appendFileSync(this.filePath, `${JSON.stringify(record)}\n`, { encoding: 'utf8' })
    } catch (error) {
      this.consoleLogger.error(`Could not write the application log to ${this.filePath}.`, error)
    }
  }

  private serialize(value: unknown): unknown {
    if (value instanceof Error) {
      return { name: value.name, message: value.message, stack: value.stack }
    }
    if (value === null || typeof value !== 'object') {
      return value
    }
    try {
      return JSON.parse(JSON.stringify(value)) as unknown
    } catch {
      return String(value)
    }
  }
}
