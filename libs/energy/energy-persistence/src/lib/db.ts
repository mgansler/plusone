import 'dotenv/config'

import { resolve } from 'node:path'

import sqlite from '@prisma/orm-sqlite/runtime'
import { contractFromJson } from '@prisma/orm-sqlite/static'

import type { Contract } from './contract/contract.d.js'
import contractJson from './contract/contract.json'

export const contract = contractFromJson<Contract>(contractJson)

export function createDb(databaseUrl: string) {
  if (!databaseUrl.startsWith('file:')) {
    throw new Error("Invalid environment variable 'ENERGY_DATABASE_URL': must start with 'file:'")
  }

  const databasePath = databaseUrl.slice('file:'.length)
  const path = databasePath.startsWith('/') ? databasePath : resolve(process.cwd(), databasePath)
  return sqlite({ contract, path })
}
