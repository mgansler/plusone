import { Logger, ValidationPipe } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'

import { AppModule } from './app/app.module'
import { createBasicAuthMiddleware } from './app/basic-auth.middleware'
import { FileLogger } from './app/file.logger'
import { GLOBAL_PREFIX, setupApi, writeApiSpec } from './setup-api'

async function bootstrap() {
  const logger = new FileLogger()
  const app = await NestFactory.create(AppModule, { logger })
  const adminPassword = app.get(ConfigService).get<string>('MARKET_NEWS_TRADER_ADMIN_PASSWORD')
  app.use(createBasicAuthMiddleware(adminPassword))
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))

  const document = setupApi(app)
  if (process.env.NODE_ENV === 'development') {
    writeApiSpec(document)
  }

  const port = Number(process.env.PORT ?? 3105)
  await app.listen(port)
  Logger.log(`Market News Trader API is running on http://localhost:${port}/${GLOBAL_PREFIX}`)
  if (process.env.MARKET_NEWS_TRADER_FILE_LOGGER_ENABLED === 'true') {
    Logger.log(`Application logs are also written to ${logger.logFilePath}.`)
  }
}

bootstrap()
