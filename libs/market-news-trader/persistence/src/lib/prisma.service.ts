import type { OnModuleDestroy } from '@nestjs/common'
import { Injectable } from '@nestjs/common'

import { PrismaClient } from './client/client'
import { createAdapter } from './create-adapter'

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({
      adapter: createAdapter(),
      log: process.env.PRINT_PRISMA_QUERIES === 'y' ? ['query'] : [],
    })
  }

  async onModuleDestroy() {
    await this.$disconnect()
  }
}
