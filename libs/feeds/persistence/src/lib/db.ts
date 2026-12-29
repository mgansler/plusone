import 'dotenv/config'

import postgres from '@prisma/orm-postgres/runtime'
import { contractFromJson } from '@prisma/orm-postgres/static'

import type { Contract } from './contract/contract.d.js'
import contractJson from './contract/contract.json'

export const contract = contractFromJson<Contract>(contractJson)

export const db = postgres({
  contract,
  url: process.env['FEEDS_DATABASE_URL']!,
})
