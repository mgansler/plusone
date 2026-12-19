import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { PrismaClient } from './client/client'
import { createAdapter } from './create-adapter'

type EnergyPersistenceConfig = {
  ENERGY_DATABASE_URL: string
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(@Inject(ConfigService) config: ConfigService<EnergyPersistenceConfig, true>) {
    super({ adapter: createAdapter(config.getOrThrow('ENERGY_DATABASE_URL')) })
  }

  async onModuleInit() {
    await this.$connect()
  }

  async onModuleDestroy() {
    await this.$disconnect()
  }
}
