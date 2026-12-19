import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { Logger } from '@nestjs/common'
import type { INestApplication } from '@nestjs/common'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import type { OpenAPIObject } from '@nestjs/swagger'

export const GLOBAL_PREFIX = 'api'

export function setupApi(app: INestApplication): OpenAPIObject {
  app.setGlobalPrefix(GLOBAL_PREFIX)

  const swaggerConfig = new DocumentBuilder().setTitle('Energy API').setVersion('0.1').build()
  const document = SwaggerModule.createDocument(app, swaggerConfig)
  SwaggerModule.setup(GLOBAL_PREFIX, app, document, { customSiteTitle: 'Energy API' })

  return document
}

export function writeApiSpec(document: OpenAPIObject) {
  const outputPath = resolve(process.cwd(), 'libs/energy/energy-api-client/openapi.json')
  writeFileSync(outputPath, JSON.stringify(document, undefined, 2), { encoding: 'utf-8' })
  Logger.log('OpenAPI spec has been written.')
}
