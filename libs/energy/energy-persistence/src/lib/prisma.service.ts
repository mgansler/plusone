import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { createDb } from './db'

type EnergyPersistenceConfig = {
  ENERGY_DATABASE_URL: string
}

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  readonly db: ReturnType<typeof createDb>
  readonly orm: ReturnType<typeof createDb>['orm']

  constructor(@Inject(ConfigService) config: ConfigService<EnergyPersistenceConfig, true>) {
    this.db = createDb(config.getOrThrow('ENERGY_DATABASE_URL'))
    this.orm = this.db.orm
  }

  async onModuleInit() {
    await this.db.connect()
  }

  async onModuleDestroy() {
    await this.db.close()
  }
}
