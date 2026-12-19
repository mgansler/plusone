import 'reflect-metadata'

import { Logger, ValidationPipe } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'

import { AppModule } from './app/app.module'
import { ENERGY_NODE_ENV, ENERGY_PORT, type ValidatedConfig } from './app/config'
import { setupApi, writeApiSpec } from './setup-api'

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule)
  app.set('trust proxy', 1)
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }))
  const document = setupApi(app)
  if (process.env[ENERGY_NODE_ENV] === 'development') {
    writeApiSpec(document)
  }

  const config = app.get<ConfigService<ValidatedConfig, true>>(ConfigService)
  const port = config.getOrThrow(ENERGY_PORT)
  await app.listen(port, '0.0.0.0')
  Logger.log(`Energy API is running on http://localhost:${port}/api`)
}

void bootstrap()
