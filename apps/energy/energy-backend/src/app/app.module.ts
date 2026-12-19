import { join } from 'node:path'

import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { ServeStaticModule } from '@nestjs/serve-static'
import { ThrottlerModule } from '@nestjs/throttler'

import { PrismaModule } from '@plusone/energy-persistence'

import { configSchema } from './config'
import { EnergyAuthController } from './energy-auth.controller'
import { EnergyAuthService } from './energy-auth.service'
import { HealthController } from './health.controller'
import { EnergySyncAccessGuard } from './energy-sync-access.guard'
import { EnergySyncController } from './energy-sync.controller'
import { EnergySyncService } from './energy-sync.service'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: configSchema.parse, envFilePath: ['.local.env'] }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10 }]),
    PrismaModule,
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, 'web'),
      renderPath: /^(?!\/api\/).*/,
    }),
  ],
  controllers: [HealthController, EnergyAuthController, EnergySyncController],
  providers: [EnergyAuthService, EnergySyncService, EnergySyncAccessGuard],
})
export class AppModule {}
