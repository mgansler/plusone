import 'dotenv/config'

import { definePrismaConfig } from 'prisma/config'
import { defineConfig, postgres18, postgresDriver, prisma7Schema } from '@prisma/orm-postgres/config'

export default definePrismaConfig({
  orm: defineConfig({
    contract: prisma7Schema('./schema.prisma', {
      requiredCapabilities: [...postgres18, ...postgresDriver],
    }),
    output: './src/lib/contract',
    migrations: { dir: './migrations' },
    db: { connection: process.env['FEEDS_DATABASE_URL'] },
  }),
})
