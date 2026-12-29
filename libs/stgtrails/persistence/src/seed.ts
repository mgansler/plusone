import 'dotenv/config'

import { createDb } from './lib/db'

const database = createDb(process.env['STGTRAILS_DATABASE_URL'] ?? '')

async function main() {
  await database.connect()
  const areas = [
    {
      name: 'Heslach West',
      latitude: 48.752,
      longitude: 9.129,
      trails: ['Klabuster', 'Saubuckel'],
    },
    {
      name: 'Heslach Ost',
      latitude: 48.746,
      longitude: 9.14,
      trails: ['Schwälblesklinge', 'Geilbahn'],
    },
    {
      name: 'Birkenkopf',
      latitude: 48.765,
      longitude: 9.135,
      trails: ['Mogli', 'King Louie'],
    },
    {
      name: 'Solitude',
      latitude: 48.79,
      longitude: 9.077,
      trails: ['Jojo', 'Äffle und Pferdle'],
    },
  ]

  for (const area of areas) {
    const savedArea = await database.orm.TrailArea.upsert({
      conflictOn: ['name'],
      update: {},
      create: { name: area.name, latitude: area.latitude, longitude: area.longitude },
    })
    for (const name of area.trails) {
      const trail = await database.orm.Trail.where({ trailAreaId: savedArea.id, name }).first()
      if (!trail) {
        await database.orm.Trail.create({ name, trailAreaId: savedArea.id })
      }
    }
  }
}

main()
  .catch((error: unknown) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => database.close())
