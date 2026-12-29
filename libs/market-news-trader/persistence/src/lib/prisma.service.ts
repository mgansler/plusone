import type { OnModuleDestroy } from '@nestjs/common'
import { Injectable } from '@nestjs/common'

import { createDb } from './db'

@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly db: ReturnType<typeof createDb>
  readonly orm: ReturnType<typeof createDb>['orm']

  constructor() {
    this.db = createDb(process.env['MARKET_NEWS_TRADER_DATABASE_URL'] ?? '')
    this.orm = this.db.orm
  }

  async onModuleDestroy() {
    await this.db.close()
  }
}
