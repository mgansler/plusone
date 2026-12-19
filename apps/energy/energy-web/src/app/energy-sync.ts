import {
  syncEnergyApi,
  type EnergySyncConflictDto,
  type EnergySyncRequestDto,
  type EnergySyncResponseDto,
  type EnergyReadingOrderBoundaryDto,
  type EnergyReadingOrderConflictDetailsDto,
  type GasBillingPeriodDto,
  type EnergyMeterDto,
  type EnergyReadingDto,
} from '@plusone/energy-api-client'
import {
  energyDb,
  type EnergyDatabase,
  type EnergySyncConflictRecord,
  type GasBillingPeriod,
  type Meter,
  type MeterReading,
} from '@plusone/energy-local-store'

type EnergySyncRecord = EnergyMeterDto | EnergyReadingDto | GasBillingPeriodDto
type EnergyReadingOrderConflict = Pick<
  EnergyReadingOrderConflictDetailsDto,
  'code' | 'recordId' | 'previousReading' | 'nextReading'
>
type EntityType = EnergySyncConflictDto['entityType']
type LocalRecord = Meter | MeterReading | GasBillingPeriod

export async function synchronizeEnergyData(database: EnergyDatabase = energyDb): Promise<EnergySyncResponseDto> {
  const [meters, readings, billingPeriods] = await Promise.all([
    database.meters.toArray(),
    database.readings.toArray(),
    database.gasBillingPeriods.toArray(),
  ])
  const request: EnergySyncRequestDto = {
    meters: meters.filter(isPending).map((record) => ({
      record: {
        id: record.id,
        label: record.label,
        energyType: record.energyType,
        unit: record.unit,
        createdAt: record.createdAt,
        archivedAt: record.archivedAt,
        updatedAt: record.updatedAt,
      },
      baseVersion: record.syncVersion,
      changeId: record.syncChangeId,
    })),
    readings: readings.filter(isPending).map((record) => ({
      record: {
        id: record.id,
        meterId: record.meterId,
        readingDate: record.readingDate,
        readingValue: record.readingValue,
        note: record.note,
        updatedAt: record.updatedAt,
      },
      baseVersion: record.syncVersion,
      changeId: record.syncChangeId,
    })),
    gasBillingPeriods: billingPeriods.filter(isPending).map((record) => ({
      record: {
        id: record.id,
        periodStart: record.periodStart,
        periodEnd: record.periodEnd,
        consumptionKwh: record.consumptionKwh,
        note: record.note,
        updatedAt: record.updatedAt,
      },
      baseVersion: record.syncVersion,
      changeId: record.syncChangeId,
    })),
  }
  let response: EnergySyncResponseDto
  try {
    response = await syncEnergyApi(request)
  } catch (error) {
    const orderConflict = getReadingOrderConflictDetails(error)
    const sentReading = orderConflict && readings.find((reading) => reading.id === orderConflict.recordId)
    if (orderConflict && sentReading) {
      await saveReadingOrderConflict(database, sentReading, orderConflict)
    }
    throw error
  }
  await applySyncResponse(database, response, { meters, readings, billingPeriods })
  return response
}

export async function resolveEnergySyncConflict(
  conflictId: string,
  resolution: 'server' | 'local' | 'discard',
  database: EnergyDatabase = energyDb,
): Promise<void> {
  await database.transaction(
    'rw',
    database.meters,
    database.readings,
    database.gasBillingPeriods,
    database.syncConflicts,
    async () => {
      const conflict = await database.syncConflicts.get(conflictId)
      if (!conflict) {
        return
      }

      const current = await getLocalRecord(database, conflict.entityType, conflict.recordId)
      if (!current) {
        await database.syncConflicts.delete(conflictId)
        return
      }

      if (resolution === 'discard') {
        if (conflict.reason !== 'reading-order' || conflict.entityType !== 'reading') {
          throw new Error('Nur ein abgelehnter lokaler Zählerstand kann verworfen werden.')
        }
        await deleteLocalRecord(database, conflict.entityType, current.id)
        await database.syncConflicts.delete(conflictId)
        return
      }

      const serverRecord = conflict.serverRecord as EnergySyncRecord | null
      if (resolution === 'server') {
        if (!serverRecord) {
          throw new Error('Auf dem Server ist kein Datensatz vorhanden; wähle stattdessen die lokale Version.')
        }
        if (serverRecord.id !== current.id) {
          await deleteLocalRecord(database, conflict.entityType, current.id)
        }
        await putLocalRecord(database, conflict.entityType, toLocalRecord(conflict.entityType, serverRecord, current))
      } else {
        if (serverRecord && serverRecord.id !== current.id) {
          await deleteLocalRecord(database, conflict.entityType, current.id)
          await deleteLocalRecord(database, conflict.entityType, serverRecord.id)
        }
        const currentVersion =
          serverRecord?.version ?? (conflict.reason === 'reading-order' ? current.syncVersion : null)
        await putLocalRecord(database, conflict.entityType, {
          ...current,
          ...(serverRecord ? { id: serverRecord.id } : {}),
          updatedAt: new Date().toISOString(),
          syncState: 'pending',
          syncVersion: currentVersion,
          syncChangeId: crypto.randomUUID(),
        } as LocalRecord)
      }

      await database.syncConflicts.delete(conflictId)
    },
  )
}

export function getSyncErrorMessage(error: unknown): string {
  if (isHttpError(error) && error.status === 401) {
    return 'Die Serversynchronisierung ist noch nicht angemeldet. Deine Daten bleiben lokal gespeichert.'
  }
  if (isHttpError(error) && error.status === 409) {
    return 'Der Zählerstand widerspricht dem serverseitigen Verlauf. Korrigiere oder verwerfe ihn; bis dahin bleibt er lokal gespeichert und unsynchronisiert.'
  }
  if (!navigator.onLine) {
    return 'Offline – Änderungen werden beim nächsten Öffnen mit Verbindung synchronisiert.'
  }
  return 'Der Server ist derzeit nicht erreichbar. Deine Änderungen bleiben lokal gespeichert.'
}

async function saveReadingOrderConflict(
  database: EnergyDatabase,
  sentReading: MeterReading,
  details: EnergyReadingOrderConflict,
) {
  await database.transaction('rw', database.readings, database.syncConflicts, async () => {
    const current = await database.readings.get(sentReading.id)
    if (!current || current.syncChangeId !== sentReading.syncChangeId) {
      return
    }

    const conflict: EnergySyncConflictRecord = {
      id: conflictKey('reading', current.id),
      entityType: 'reading',
      recordId: current.id,
      localRecord: current,
      serverRecord: null,
      reason: 'reading-order',
      readingOrder: {
        previousReading: details.previousReading,
        nextReading: details.nextReading,
      },
      createdAt: new Date().toISOString(),
    }
    await database.syncConflicts.put(conflict)
    await database.readings.put({ ...current, syncState: 'conflict' })
  })
}

function getReadingOrderConflictDetails(error: unknown): EnergyReadingOrderConflict | null {
  if (
    !isHttpError(error) ||
    error.status !== 409 ||
    typeof error !== 'object' ||
    error === null ||
    !('body' in error)
  ) {
    return null
  }
  const body = error.body
  if (
    typeof body !== 'object' ||
    body === null ||
    !('code' in body) ||
    body.code !== 'ENERGY_READING_ORDER_CONFLICT' ||
    !('recordId' in body) ||
    typeof body.recordId !== 'string' ||
    !('previousReading' in body) ||
    !('nextReading' in body) ||
    !isReadingOrderBoundary(body.previousReading) ||
    !isReadingOrderBoundary(body.nextReading)
  ) {
    return null
  }
  return {
    code: 'ENERGY_READING_ORDER_CONFLICT',
    recordId: body.recordId,
    previousReading: body.previousReading,
    nextReading: body.nextReading,
  }
}

function isReadingOrderBoundary(value: unknown): value is EnergyReadingOrderBoundaryDto | null {
  return (
    value === null ||
    (typeof value === 'object' &&
      value !== null &&
      'readingDate' in value &&
      typeof value.readingDate === 'string' &&
      'readingValue' in value &&
      typeof value.readingValue === 'number' &&
      Number.isFinite(value.readingValue))
  )
}

function isHttpError(error: unknown): error is { status: number } {
  return typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number'
}

async function applySyncResponse(
  database: EnergyDatabase,
  response: EnergySyncResponseDto,
  beforeSync: { meters: Array<Meter>; readings: Array<MeterReading>; billingPeriods: Array<GasBillingPeriod> },
) {
  const accepted = new Set([
    ...response.accepted.meters.map((id) => `meter:${id}`),
    ...response.accepted.readings.map((id) => `reading:${id}`),
    ...response.accepted.gasBillingPeriods.map((id) => `gasBillingPeriod:${id}`),
  ])
  const sentChanges = new Map<string, string>([
    ...beforeSync.meters.map((record) => [conflictKey('meter', record.id), record.syncChangeId] as const),
    ...beforeSync.readings.map((record) => [conflictKey('reading', record.id), record.syncChangeId] as const),
    ...beforeSync.billingPeriods.map(
      (record) => [conflictKey('gasBillingPeriod', record.id), record.syncChangeId] as const,
    ),
  ])
  const touched = new Set<string>()

  await database.transaction(
    'rw',
    database.meters,
    database.readings,
    database.gasBillingPeriods,
    database.syncConflicts,
    async () => {
      for (const conflict of response.conflicts) {
        const localRecord = await getLocalRecord(database, conflict.entityType, conflict.recordId)
        if (!localRecord) {
          continue
        }
        const id = conflictKey(conflict.entityType, conflict.recordId)
        await database.syncConflicts.put({
          id,
          entityType: conflict.entityType,
          recordId: conflict.recordId,
          localRecord,
          serverRecord: toConflictRecord(conflict.serverRecord),
          createdAt: new Date().toISOString(),
        })
        await putLocalRecord(database, conflict.entityType, { ...localRecord, syncState: 'conflict' } as LocalRecord)
        touched.add(id)
      }

      const snapshotRecords: Array<[EntityType, Array<EnergySyncRecord>]> = [
        ['meter', response.snapshot.meters],
        ['reading', response.snapshot.readings],
        ['gasBillingPeriod', response.snapshot.gasBillingPeriods],
      ]
      for (const [entityType, records] of snapshotRecords) {
        for (const serverRecord of records) {
          const key = conflictKey(entityType, serverRecord.id)
          const localRecord = await getLocalRecord(database, entityType, serverRecord.id)
          if (
            accepted.has(key) &&
            localRecord?.syncState === 'pending' &&
            localRecord.syncChangeId !== sentChanges.get(key)
          ) {
            touched.add(key)
            continue
          }
          if (accepted.has(key) || !localRecord) {
            await putLocalRecord(
              database,
              entityType,
              toLocalRecord(entityType, serverRecord, localRecord ?? undefined),
            )
            touched.add(key)
            continue
          }

          if (localRecord.syncState === 'pending' || localRecord.syncState === 'conflict') {
            touched.add(key)
            continue
          }

          if ((localRecord.syncVersion ?? 0) > serverRecord.version) {
            await saveConflict(database, entityType, localRecord, serverRecord)
            touched.add(key)
            continue
          }

          await putLocalRecord(database, entityType, toLocalRecord(entityType, serverRecord, localRecord))
          touched.add(key)
        }
      }

      const remoteIds = new Set([
        ...response.snapshot.meters.map((record) => conflictKey('meter', record.id)),
        ...response.snapshot.readings.map((record) => conflictKey('reading', record.id)),
        ...response.snapshot.gasBillingPeriods.map((record) => conflictKey('gasBillingPeriod', record.id)),
      ])
      const previousRecords: Array<[EntityType, LocalRecord]> = [
        ...beforeSync.meters.map((record): [EntityType, LocalRecord] => ['meter', record]),
        ...beforeSync.readings.map((record): [EntityType, LocalRecord] => ['reading', record]),
        ...beforeSync.billingPeriods.map((record): [EntityType, LocalRecord] => ['gasBillingPeriod', record]),
      ]
      for (const [entityType, record] of previousRecords) {
        const key = conflictKey(entityType, record.id)
        if (record.syncState === 'synced' && !remoteIds.has(key) && !touched.has(key)) {
          await saveConflict(database, entityType, record, null)
        }
      }
    },
  )
}

async function saveConflict(
  database: EnergyDatabase,
  entityType: EntityType,
  localRecord: LocalRecord,
  serverRecord: EnergySyncRecord | null,
) {
  await database.syncConflicts.put({
    id: conflictKey(entityType, localRecord.id),
    entityType,
    recordId: localRecord.id,
    localRecord,
    serverRecord: toConflictRecord(serverRecord),
    createdAt: new Date().toISOString(),
  })
  await putLocalRecord(database, entityType, { ...localRecord, syncState: 'conflict' } as LocalRecord)
}

function toConflictRecord(record: EnergySyncRecord | null): Record<string, unknown> | null {
  return record ? { ...record } : null
}

function toLocalRecord(entityType: EntityType, serverRecord: EnergySyncRecord, previous?: LocalRecord): LocalRecord {
  const syncFields = {
    syncState: 'synced' as const,
    syncVersion: serverRecord.version,
    syncChangeId: previous?.syncChangeId ?? crypto.randomUUID(),
  }
  if (entityType === 'meter') {
    return { ...(serverRecord as EnergyMeterDto), ...syncFields }
  }
  if (entityType === 'reading') {
    return { ...(serverRecord as EnergyReadingDto), note: (serverRecord as EnergyReadingDto).note ?? '', ...syncFields }
  }
  return {
    ...(serverRecord as GasBillingPeriodDto),
    note: (serverRecord as GasBillingPeriodDto).note ?? '',
    ...syncFields,
  }
}

async function getLocalRecord(
  database: EnergyDatabase,
  entityType: EntityType,
  id: string,
): Promise<LocalRecord | undefined> {
  if (entityType === 'meter') {
    return database.meters.get(id)
  }
  if (entityType === 'reading') {
    return database.readings.get(id)
  }
  return database.gasBillingPeriods.get(id)
}

async function putLocalRecord(database: EnergyDatabase, entityType: EntityType, record: LocalRecord) {
  if (entityType === 'meter') {
    await database.meters.put(record as Meter)
  } else if (entityType === 'reading') {
    await database.readings.put(record as MeterReading)
  } else {
    await database.gasBillingPeriods.put(record as GasBillingPeriod)
  }
}

async function deleteLocalRecord(database: EnergyDatabase, entityType: EntityType, id: string) {
  if (entityType === 'meter') {
    await database.meters.delete(id)
  } else if (entityType === 'reading') {
    await database.readings.delete(id)
  } else {
    await database.gasBillingPeriods.delete(id)
  }
}

function isPending<T extends LocalRecord>(record: T): boolean {
  return record.syncState === 'pending' || record.syncState === undefined
}

function conflictKey(entityType: EntityType, recordId: string) {
  return `${entityType}:${recordId}`
}
