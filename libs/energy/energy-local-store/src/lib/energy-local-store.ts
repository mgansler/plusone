import Dexie, { type Table } from 'dexie'

export type EnergyType = 'electricity' | 'gas'
export type MeterUnit = 'kWh' | 'm³'
export type SyncState = 'pending' | 'synced' | 'conflict'

export type SyncMetadata = {
  syncState: SyncState
  syncVersion: number | null
  syncChangeId: string
}

export type Meter = SyncMetadata & {
  id: string
  label: string
  energyType: EnergyType
  unit: MeterUnit
  createdAt: string
  updatedAt: string
  archivedAt: string | null
}

export type MeterReading = SyncMetadata & {
  id: string
  meterId: string
  readingDate: string
  readingValue: number
  note: string
  updatedAt: string
}

export type MeterReadingOrderBounds = {
  previousReading: { readingDate: string; readingValue: number } | null
  nextReading: { readingDate: string; readingValue: number } | null
}

export type GasBillingPeriod = SyncMetadata & {
  id: string
  periodStart: string
  periodEnd: string
  consumptionKwh: number
  note: string
  updatedAt: string
}

export type EnergySyncConflictRecord = {
  id: string
  entityType: 'meter' | 'reading' | 'gasBillingPeriod'
  recordId: string
  localRecord: Meter | MeterReading | GasBillingPeriod
  serverRecord: Record<string, unknown> | null
  reason?: 'reading-order'
  readingOrder?: MeterReadingOrderBounds
  createdAt: string
}

export class EnergyDatabase extends Dexie {
  meters!: Table<Meter, string>
  readings!: Table<MeterReading, string>
  gasBillingPeriods!: Table<GasBillingPeriod, string>
  syncConflicts!: Table<EnergySyncConflictRecord, string>

  constructor(name = 'energy-tracker') {
    super(name)
    this.version(1).stores({
      meters: 'id, energyType, archivedAt, createdAt',
      readings: 'id, meterId, readingDate, &[meterId+readingDate]',
      gasBillingPeriods: 'id, periodStart, periodEnd',
    })
    this.version(2)
      .stores({
        meters: 'id, energyType, archivedAt, createdAt',
        readings: 'id, meterId, readingDate, &[meterId+readingDate]',
        gasBillingPeriods: 'id, periodStart, periodEnd',
        syncConflicts: 'id, entityType, recordId, createdAt',
      })
      .upgrade(async (transaction) => {
        for (const tableName of ['meters', 'readings', 'gasBillingPeriods']) {
          await transaction
            .table(tableName)
            .toCollection()
            .modify((record: Record<string, unknown>) => {
              record['syncState'] = 'pending'
              record['syncVersion'] = null
              record['syncChangeId'] = crypto.randomUUID()
              if (tableName === 'meters') {
                record['updatedAt'] = record['createdAt']
              }
            })
        }
      })
  }
}

export const energyDb = new EnergyDatabase()

export type NewMeter = {
  label: string
  energyType: EnergyType
  unit: MeterUnit
}

export type NewMeterReading = {
  meterId: string
  readingDate: string
  readingValue: number
  note?: string
}

export type NewGasBillingPeriod = {
  periodStart: string
  periodEnd: string
  consumptionKwh: number
  note?: string
}

export async function createMeter(input: NewMeter, database = energyDb): Promise<Meter> {
  const label = input.label.trim()
  if (!label) {
    throw new Error('Bitte gib dem Zähler eine Bezeichnung.')
  }
  const expectedUnit = input.energyType === 'gas' ? 'm³' : 'kWh'
  if (input.unit !== expectedUnit) {
    throw new Error('Die Einheit passt nicht zum Energieträger.')
  }

  const meter: Meter = {
    id: crypto.randomUUID(),
    label,
    energyType: input.energyType,
    unit: input.unit,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    archivedAt: null,
    ...newSyncMetadata(),
  }
  await database.meters.add(meter)
  return meter
}

export async function archiveMeter(meterId: string, database = energyDb): Promise<void> {
  const meter = await database.meters.get(meterId)
  if (!meter) {
    throw new Error('Der Zähler wurde nicht gefunden.')
  }
  await database.meters.update(meterId, {
    archivedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...newSyncMetadata(),
  })
}

export async function createMeterReading(input: NewMeterReading, database = energyDb): Promise<MeterReading> {
  if (!isIsoDate(input.readingDate)) {
    throw new Error('Bitte gib ein gültiges Ablesedatum an.')
  }
  if (!Number.isFinite(input.readingValue) || input.readingValue < 0) {
    throw new Error('Der Zählerstand muss eine Zahl größer oder gleich null sein.')
  }

  return database.transaction('rw', database.meters, database.readings, async () => {
    const meter = await database.meters.get(input.meterId)
    if (!meter || meter.archivedAt) {
      throw new Error('Dieser Zähler ist nicht verfügbar.')
    }

    const sameDay = await database.readings
      .where('[meterId+readingDate]')
      .equals([input.meterId, input.readingDate])
      .first()
    if (sameDay) {
      throw new Error('Für diesen Zähler gibt es an diesem Tag bereits einen Stand.')
    }

    const previous = await database.readings
      .where('[meterId+readingDate]')
      .between([input.meterId, Dexie.minKey], [input.meterId, input.readingDate], true, false)
      .last()
    if (previous && input.readingValue < previous.readingValue) {
      throw new Error('Der neue Zählerstand darf nicht kleiner als der vorherige sein.')
    }
    const next = await database.readings
      .where('[meterId+readingDate]')
      .between([input.meterId, input.readingDate], [input.meterId, Dexie.maxKey], false, true)
      .first()
    if (next && input.readingValue > next.readingValue) {
      throw new Error('Der neue Zählerstand darf nicht größer als der folgende sein.')
    }

    const reading: MeterReading = {
      id: crypto.randomUUID(),
      meterId: input.meterId,
      readingDate: input.readingDate,
      readingValue: input.readingValue,
      note: input.note?.trim() ?? '',
      updatedAt: new Date().toISOString(),
      ...newSyncMetadata(),
    }
    await database.readings.add(reading)
    return reading
  })
}

export async function updateMeterReading(
  readingId: string,
  input: NewMeterReading,
  serverBounds?: MeterReadingOrderBounds,
  database = energyDb,
): Promise<MeterReading> {
  if (!isIsoDate(input.readingDate)) {
    throw new Error('Bitte gib ein gültiges Ablesedatum an.')
  }
  if (!Number.isFinite(input.readingValue) || input.readingValue < 0) {
    throw new Error('Der Zählerstand muss eine Zahl größer oder gleich null sein.')
  }

  return database.transaction('rw', database.meters, database.readings, async () => {
    const current = await database.readings.get(readingId)
    if (!current) {
      throw new Error('Der Zählerstand wurde nicht gefunden.')
    }
    const meter = await database.meters.get(input.meterId)
    if (!meter) {
      throw new Error('Dieser Zähler ist nicht verfügbar.')
    }

    const sameDay = await database.readings
      .where('[meterId+readingDate]')
      .equals([input.meterId, input.readingDate])
      .first()
    if (sameDay && sameDay.id !== readingId) {
      throw new Error('Für diesen Zähler gibt es an diesem Tag bereits einen Stand.')
    }

    const previous = await database.readings
      .where('[meterId+readingDate]')
      .between([input.meterId, Dexie.minKey], [input.meterId, input.readingDate], true, false)
      .last()
    if (previous && input.readingValue < previous.readingValue) {
      throw new Error('Der neue Zählerstand darf nicht kleiner als der vorherige sein.')
    }
    const next = await database.readings
      .where('[meterId+readingDate]')
      .between([input.meterId, input.readingDate], [input.meterId, Dexie.maxKey], false, true)
      .first()
    if (next && input.readingValue > next.readingValue) {
      throw new Error('Der neue Zählerstand darf nicht größer als der folgende sein.')
    }
    if (serverBounds?.previousReading && input.readingValue < serverBounds.previousReading.readingValue) {
      throw new Error('Der Zählerstand darf nicht kleiner als der vorherige serverseitige Stand sein.')
    }
    if (serverBounds?.nextReading && input.readingValue > serverBounds.nextReading.readingValue) {
      throw new Error('Der Zählerstand darf nicht größer als der folgende serverseitige Stand sein.')
    }

    const updated: MeterReading = {
      ...current,
      meterId: input.meterId,
      readingDate: input.readingDate,
      readingValue: input.readingValue,
      note: input.note?.trim() ?? '',
      updatedAt: new Date().toISOString(),
      syncState: 'pending',
      syncChangeId: crypto.randomUUID(),
    }
    await database.readings.put(updated)
    return updated
  })
}

export async function createGasBillingPeriod(
  input: NewGasBillingPeriod,
  database = energyDb,
): Promise<GasBillingPeriod> {
  if (!isIsoDate(input.periodStart) || !isIsoDate(input.periodEnd) || input.periodEnd < input.periodStart) {
    throw new Error('Der Abrechnungszeitraum ist ungültig.')
  }
  if (!Number.isFinite(input.consumptionKwh) || input.consumptionKwh < 0) {
    throw new Error('Der Verbrauch muss eine Zahl größer oder gleich null sein.')
  }

  const period: GasBillingPeriod = {
    id: crypto.randomUUID(),
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    consumptionKwh: input.consumptionKwh,
    note: input.note?.trim() ?? '',
    updatedAt: new Date().toISOString(),
    ...newSyncMetadata(),
  }
  await database.gasBillingPeriods.add(period)
  return period
}

export function listMeters(database = energyDb): Promise<Array<Meter>> {
  return database.meters.orderBy('createdAt').toArray()
}

export function listMeterReadings(database = energyDb): Promise<Array<MeterReading>> {
  return database.readings.orderBy('readingDate').reverse().toArray()
}

export function listGasBillingPeriods(database = energyDb): Promise<Array<GasBillingPeriod>> {
  return database.gasBillingPeriods.orderBy('periodEnd').reverse().toArray()
}

export function listEnergySyncConflicts(database = energyDb): Promise<Array<EnergySyncConflictRecord>> {
  return database.syncConflicts.orderBy('createdAt').toArray()
}

function newSyncMetadata(): SyncMetadata {
  return {
    syncState: 'pending',
    syncVersion: null,
    syncChangeId: crypto.randomUUID(),
  }
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
}
