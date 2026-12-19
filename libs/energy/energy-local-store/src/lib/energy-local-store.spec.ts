import 'fake-indexeddb/auto'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createMeter, createMeterReading, EnergyDatabase, type Meter, updateMeterReading } from './energy-local-store'

describe('energyLocalStore', () => {
  let database: EnergyDatabase
  let meter: Meter

  beforeEach(async () => {
    database = new EnergyDatabase(`energy-test-${crypto.randomUUID()}`)
    meter = await createMeter({ label: 'Strom', energyType: 'electricity', unit: 'kWh' }, database)
  })

  afterEach(async () => {
    await database.delete()
  })

  it('stores dated readings and calculates their monotonic order', async () => {
    await createMeterReading({ meterId: meter.id, readingDate: '2026-01-01', readingValue: 1200 }, database)
    await expect(
      createMeterReading({ meterId: meter.id, readingDate: '2026-02-01', readingValue: 1280 }, database),
    ).resolves.toMatchObject({ readingValue: 1280 })
  })

  it('rejects a reading lower than the preceding value', async () => {
    await createMeterReading({ meterId: meter.id, readingDate: '2026-01-01', readingValue: 1200 }, database)

    await expect(
      createMeterReading({ meterId: meter.id, readingDate: '2026-02-01', readingValue: 1199 }, database),
    ).rejects.toThrow('nicht kleiner')
  })

  it('rejects a backdated reading that would exceed the following value', async () => {
    await createMeterReading({ meterId: meter.id, readingDate: '2026-01-01', readingValue: 1200 }, database)
    await createMeterReading({ meterId: meter.id, readingDate: '2026-03-01', readingValue: 1300 }, database)

    await expect(
      createMeterReading({ meterId: meter.id, readingDate: '2026-02-01', readingValue: 1301 }, database),
    ).rejects.toThrow('nicht größer')
  })

  it('updates a conflicting reading within the server reading bounds', async () => {
    const reading = await createMeterReading(
      { meterId: meter.id, readingDate: '2026-03-01', readingValue: 110 },
      database,
    )
    await database.readings.update(reading.id, { syncState: 'conflict' })
    const serverBounds = {
      previousReading: { readingDate: '2026-02-01', readingValue: 150 },
      nextReading: { readingDate: '2026-04-01', readingValue: 180 },
    }

    await expect(
      updateMeterReading(
        reading.id,
        { meterId: meter.id, readingDate: reading.readingDate, readingValue: 160, note: 'Korrigiert' },
        serverBounds,
        database,
      ),
    ).resolves.toMatchObject({
      readingValue: 160,
      note: 'Korrigiert',
      syncState: 'pending',
    })

    await expect(
      updateMeterReading(
        reading.id,
        { meterId: meter.id, readingDate: reading.readingDate, readingValue: 149 },
        serverBounds,
        database,
      ),
    ).rejects.toThrow('serverseitige')

    await expect(
      updateMeterReading(
        reading.id,
        { meterId: meter.id, readingDate: reading.readingDate, readingValue: 181 },
        serverBounds,
        database,
      ),
    ).rejects.toThrow('serverseitige')
  })

  it('rejects duplicate readings on the same meter and date', async () => {
    await createMeterReading({ meterId: meter.id, readingDate: '2026-01-01', readingValue: 1200 }, database)

    await expect(
      createMeterReading({ meterId: meter.id, readingDate: '2026-01-01', readingValue: 1201 }, database),
    ).rejects.toThrow('bereits einen Stand')
  })
})
