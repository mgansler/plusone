import 'dotenv/config'

import { CareType } from '../src'
import { createDb } from '../src/lib/db'

const database = createDb(process.env['TRAILCARE_DATABASE_URL'] ?? '')

type SeedTrail = {
  name: string
  aliases?: Array<string>
  careEntries?: Array<{ type: CareType; performedAt: Date }>
  careNeeds?: Array<{ categoryId: number; description: string }>
}

async function seedArea(name: string, latitude: number, longitude: number, trails: Array<SeedTrail>) {
  const trailArea = await database.orm.TrailArea.upsert({
    create: { name, latitude, longitude },
    update: {},
    conflictOn: ['name'],
  })

  for (const seedTrail of trails) {
    const trail = await database.orm.Trail.upsert({
      create: { name: seedTrail.name, trailAreaId: trailArea.id },
      update: {},
      conflictOn: ['trailAreaId', 'name'],
    })

    for (const alias of seedTrail.aliases ?? []) {
      if (!(await database.orm.TrailAlias.where({ trailId: trail.id, name: alias }).first())) {
        await database.orm.TrailAlias.create({ trailId: trail.id, name: alias })
      }
    }

    for (const entry of seedTrail.careEntries ?? []) {
      if (
        !(await database.orm.CareEntry.where({
          trailId: trail.id,
          type: entry.type,
          performedAt: entry.performedAt,
        }).first())
      ) {
        await database.orm.CareEntry.create({ trailId: trail.id, ...entry })
      }
    }

    for (const need of seedTrail.careNeeds ?? []) {
      if (!(await database.orm.CareNeed.where({ trailId: trail.id, ...need }).first())) {
        await database.orm.CareNeed.create({ trailId: trail.id, ...need })
      }
    }
  }
}

async function main() {
  const now = new Date()
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000)

  // Seed categories if not yet present
  const categories = await Promise.all([
    database.orm.CareNeedCategory.upsert({
      conflictOn: ['name'],
      update: {},
      create: { name: 'VEGETATION', description: 'Vegetation' },
    }),
    database.orm.CareNeedCategory.upsert({
      conflictOn: ['name'],
      update: {},
      create: { name: 'SHAPING', description: 'Shapen' },
    }),
    database.orm.CareNeedCategory.upsert({
      conflictOn: ['name'],
      update: {},
      create: { name: 'DRAINAGE', description: 'Entwässerung' },
    }),
    database.orm.CareNeedCategory.upsert({
      conflictOn: ['name'],
      update: {},
      create: { name: 'OTHER', description: 'Sonstiges' },
    }),
  ])

  const byName = Object.fromEntries(categories.map((c) => [c.name, c.id]))

  await seedArea('Heslach', 48.752, 9.129, [
    {
      name: 'Klabuster',
      careEntries: [
        { type: CareType.SWEPT, performedAt: yesterday },
        { type: CareType.INSPECTION, performedAt: threeDaysAgo },
      ],
      careNeeds: [{ categoryId: byName['VEGETATION'], description: 'Seitenäste am Kilometerstein 2 zurückneiden' }],
    },
    {
      name: 'Saubuckel',
      aliases: ['Sauböckle'],
      careEntries: [{ type: CareType.SWEPT, performedAt: threeDaysAgo }],
    },
    {
      name: 'Schwälblesklinge',
      careNeeds: [
        { categoryId: byName['DRAINAGE'], description: 'Graben bei der Kurve nach Süden reinigen' },
        { categoryId: byName['SHAPING'], description: 'Steilkurve neu machen' },
      ],
    },
  ])

  await seedArea('Solitude', 48.79, 9.077, [
    {
      name: 'Jojo',
      aliases: ['Yoyo'],
      careEntries: [
        { type: CareType.SWEPT, performedAt: new Date(now.getTime() - 9 * 24 * 60 * 60 * 1000) },
        { type: CareType.FALLEN_TREE, performedAt: now },
      ],
    },
    { name: 'Rundweg', careEntries: [{ type: CareType.SWEPT, performedAt: yesterday }] },
  ])

  await seedArea('Schlossgarten', 48.782, 9.176, [
    {
      name: 'Parkpfad',
      careEntries: [{ type: CareType.SWEPT, performedAt: yesterday }],
      careNeeds: [{ categoryId: byName['VEGETATION'], description: 'Hecke am Eingang zurück schneiden' }],
    },
    {
      name: 'Teichrunde',
      aliases: ['Teichweg'],
      careEntries: [
        { type: CareType.SWEPT, performedAt: yesterday },
        { type: CareType.CUT_BACK, performedAt: threeDaysAgo },
      ],
    },
  ])
}

database
  .connect()
  .then(() => main())
  .catch((error: unknown) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => database.close())
