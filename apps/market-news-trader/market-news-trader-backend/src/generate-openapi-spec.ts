import { NestFactory } from '@nestjs/core'

import { AppModule } from './app/app.module'
import { setupApi, writeApiSpec } from './setup-api'

async function generateApiSpec() {
  const app = await NestFactory.create(AppModule)
  app.enableShutdownHooks()
  const document = setupApi(app)
  writeApiSpec(document)
  await app.close()
}

generateApiSpec()
