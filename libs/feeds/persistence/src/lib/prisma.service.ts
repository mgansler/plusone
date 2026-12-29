import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { Injectable } from '@nestjs/common'

import { db as database } from './db'

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  readonly db = database
  readonly orm = database.orm

  async onModuleInit() {
    await database.connect()
  }

  async onModuleDestroy() {
    await database.close()
  }
}
