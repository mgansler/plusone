import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { Injectable } from '@nestjs/common'

import { createDb } from './db'

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  readonly db: ReturnType<typeof createDb>
  readonly orm: ReturnType<typeof createDb>['orm']

  constructor() {
    this.db = createDb(process.env['GPX_TOOLBOX_DATABASE_URL'] ?? '')
    this.orm = this.db.orm
  }

  async onModuleInit() {
    await this.db.connect()
  }

  async onModuleDestroy() {
    await this.db.close()
  }
}
