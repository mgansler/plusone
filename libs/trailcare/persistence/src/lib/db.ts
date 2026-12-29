import 'dotenv/config'

import { existsSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'

import sqlite from '@prisma/orm-sqlite/runtime'
import { contractFromJson } from '@prisma/orm-sqlite/static'

import type { Contract } from './contract/contract.d.js'
import contractJson from './contract/contract.json'

export const contract = contractFromJson<Contract>(contractJson)

export function resolveDatabasePath(databaseUrl: string) {
  if (!databaseUrl.startsWith('file:')) {
    throw new Error("Invalid environment variable 'TRAILCARE_DATABASE_URL': must start with 'file:'")
  }

  const filePath = databaseUrl.slice('file:'.length)
  const path =
    isAbsolute(filePath) || existsSync(resolve(process.cwd(), filePath))
      ? resolve(process.cwd(), filePath)
      : resolve(process.cwd(), 'libs/trailcare/persistence', filePath)

  if (!existsSync(path)) {
    throw new Error(`Database file '${path}' does not exist`)
  }

  return path
}

export function createDb(databaseUrl: string) {
  return sqlite({ contract, path: resolveDatabasePath(databaseUrl) })
}
