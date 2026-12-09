import { resolve } from 'node:path'
import { writeFileSync } from 'node:fs'

import { Logger } from '@nestjs/common'
import type { INestApplication } from '@nestjs/common'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import type { OpenAPIObject } from '@nestjs/swagger'

export const GLOBAL_PREFIX = 'api'

export function setupApi(app: INestApplication): OpenAPIObject {
  app.setGlobalPrefix(GLOBAL_PREFIX)
  const config = new DocumentBuilder().setTitle('Market News Trader API').setVersion('0.1.0').build()
  const document = SwaggerModule.createDocument(app, config)
  SwaggerModule.setup(GLOBAL_PREFIX, app, document)
  return document
}

export function writeApiSpec(document: OpenAPIObject) {
  const outputPath = resolve(process.cwd(), 'libs/market-news-trader/api-client/openapi.json')
  writeFileSync(outputPath, JSON.stringify(document, undefined, 2), { encoding: 'utf-8' })
  Logger.log(`OpenAPI spec written to ${outputPath}.`)
}
