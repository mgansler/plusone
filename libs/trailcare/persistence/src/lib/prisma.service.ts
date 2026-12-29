import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { Injectable } from '@nestjs/common'

import { createDb, resolveDatabasePath } from './db'

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  readonly db: ReturnType<typeof createDb>
  readonly orm: ReturnType<typeof createDb>['orm']
  readonly databasePath: string

  constructor() {
    const databaseUrl = process.env['TRAILCARE_DATABASE_URL'] ?? ''
    this.databasePath = resolveDatabasePath(databaseUrl)
    this.db = createDb(databaseUrl)
    this.orm = this.db.orm
  }

  async onModuleInit() {
    await this.db.connect()
  }

  async onModuleDestroy() {
    await this.db.close()
  }
}
