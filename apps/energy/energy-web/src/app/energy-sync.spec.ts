import 'fake-indexeddb/auto'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { createMeter, createMeterReading, EnergyDatabase } from '@plusone/energy-local-store'

import { getSyncErrorMessage, resolveEnergySyncConflict, synchronizeEnergyData } from './energy-sync'

describe('energy synchronization', () => {
  let database: EnergyDatabase

  it('explains an unauthenticated response without requiring an API error class export', () => {
    expect(getSyncErrorMessage({ status: 401 })).toBe(
      'Die Serversynchronisierung ist noch nicht angemeldet. Deine Daten bleiben lokal gespeichert.',
    )
  })

  it('explains a server-side reading order conflict', () => {
    expect(getSyncErrorMessage({ status: 409 })).toBe(
      'Der Zählerstand widerspricht dem serverseitigen Verlauf. Korrigiere oder verwerfe ihn; bis dahin bleibt er lokal gespeichert und unsynchronisiert.',
    )
  })

  it('stores the identified reading order conflict and allows discarding its local reading', async () => {
    database = new EnergyDatabase(`energy-sync-test-${crypto.randomUUID()}`)
    const meter = await createMeter({ label: 'Gas', energyType: 'gas', unit: 'm³' }, database)
    const reading = await createMeterReading(
      { meterId: meter.id, readingDate: '2026-03-01', readingValue: 110 },
      database,
    )
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            code: 'ENERGY_READING_ORDER_CONFLICT',
            recordId: reading.id,
            previousReading: { readingDate: '2026-02-01', readingValue: 150 },
            nextReading: { readingDate: '2026-04-01', readingValue: 180 },
            message: 'Der Zählerstand passt nicht zur Reihenfolge der serverseitigen Messwerte.',
          }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )

    await expect(synchronizeEnergyData(database)).rejects.toMatchObject({ status: 409 })

    const conflict = await database.syncConflicts.get(`reading:${reading.id}`)
    expect(conflict).toMatchObject({
      reason: 'reading-order',
      recordId: reading.id,
      readingOrder: {
        previousReading: { readingDate: '2026-02-01', readingValue: 150 },
        nextReading: { readingDate: '2026-04-01', readingValue: 180 },
      },
      localRecord: { id: reading.id, readingValue: 110 },
    })
    await expect(database.readings.get(reading.id)).resolves.toMatchObject({ syncState: 'conflict' })

    await resolveEnergySyncConflict(`reading:${reading.id}`, 'discard', database)

    await expect(database.readings.get(reading.id)).resolves.toBeUndefined()
    await expect(database.syncConflicts.count()).resolves.toBe(0)
  })

  it('keeps the existing server version when retrying a corrected reading', async () => {
    database = new EnergyDatabase(`energy-sync-test-${crypto.randomUUID()}`)
    const meter = await createMeter({ label: 'Gas', energyType: 'gas', unit: 'm³' }, database)
    const reading = await createMeterReading(
      { meterId: meter.id, readingDate: '2026-03-01', readingValue: 160 },
      database,
    )
    const conflictedReading = { ...reading, syncState: 'conflict' as const, syncVersion: 3 }
    await database.readings.put(conflictedReading)
    await database.syncConflicts.put({
      id: `reading:${reading.id}`,
      entityType: 'reading',
      recordId: reading.id,
      localRecord: conflictedReading,
      serverRecord: null,
      reason: 'reading-order',
      readingOrder: { previousReading: null, nextReading: null },
      createdAt: new Date().toISOString(),
    })

    await resolveEnergySyncConflict(`reading:${reading.id}`, 'local', database)

    await expect(database.readings.get(reading.id)).resolves.toMatchObject({
      syncState: 'pending',
      syncVersion: 3,
    })
  })

  afterEach(async () => {
    vi.unstubAllGlobals()
    if (database?.isOpen()) {
      await database.delete()
    }
  })

  it('uploads pending data and marks the server version as synchronized', async () => {
    database = new EnergyDatabase(`energy-sync-test-${crypto.randomUUID()}`)
    const meter = await createMeter({ label: 'Strom', energyType: 'electricity', unit: 'kWh' }, database)
    const serverMeter = {
      id: meter.id,
      label: meter.label,
      energyType: meter.energyType,
      unit: meter.unit,
      createdAt: meter.createdAt,
      archivedAt: null,
      updatedAt: meter.updatedAt,
      version: 1,
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        const request = JSON.parse(String(init.body))
        expect(request.meters[0]).toMatchObject({
          record: { id: meter.id, label: 'Strom' },
          baseVersion: null,
          changeId: meter.syncChangeId,
        })
        return new Response(
          JSON.stringify({
            snapshot: { meters: [serverMeter], readings: [], gasBillingPeriods: [] },
            accepted: { meters: [meter.id], readings: [], gasBillingPeriods: [] },
            conflicts: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }),
    )

    await synchronizeEnergyData(database)

    await expect(database.meters.get(meter.id)).resolves.toMatchObject({ syncState: 'synced', syncVersion: 1 })
  })

  it('keeps the local record on conflict until an explicit resolution', async () => {
    database = new EnergyDatabase(`energy-sync-test-${crypto.randomUUID()}`)
    const meter = await createMeter({ label: 'Strom lokal', energyType: 'electricity', unit: 'kWh' }, database)
    const serverMeter = {
      id: meter.id,
      label: 'Strom auf anderem Gerät',
      energyType: meter.energyType,
      unit: meter.unit,
      createdAt: meter.createdAt,
      archivedAt: null,
      updatedAt: '2026-03-01T10:00:00.000Z',
      version: 2,
    }
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            snapshot: { meters: [serverMeter], readings: [], gasBillingPeriods: [] },
            accepted: { meters: [], readings: [], gasBillingPeriods: [] },
            conflicts: [{ entityType: 'meter', recordId: meter.id, serverRecord: serverMeter }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )

    await synchronizeEnergyData(database)
    const conflict = (await database.syncConflicts.toArray())[0]
    expect(await database.meters.get(meter.id)).toMatchObject({ label: 'Strom lokal', syncState: 'conflict' })
    expect(conflict.serverRecord).toMatchObject({ label: 'Strom auf anderem Gerät' })

    await resolveEnergySyncConflict(conflict.id, 'local', database)

    await expect(database.meters.get(meter.id)).resolves.toMatchObject({
      label: 'Strom lokal',
      syncState: 'pending',
      syncVersion: 2,
    })
    await expect(database.syncConflicts.count()).resolves.toBe(0)
  })

  it('does not replace a newer local edit with an older in-flight response', async () => {
    database = new EnergyDatabase(`energy-sync-test-${crypto.randomUUID()}`)
    const meter = await createMeter({ label: 'Ausgangswert', energyType: 'electricity', unit: 'kWh' }, database)
    const serverMeter = {
      id: meter.id,
      label: 'Ausgangswert',
      energyType: meter.energyType,
      unit: meter.unit,
      createdAt: meter.createdAt,
      archivedAt: null,
      updatedAt: meter.updatedAt,
      version: 1,
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        await database.meters.update(meter.id, {
          label: 'Neuere lokale Änderung',
          syncState: 'pending',
          syncChangeId: crypto.randomUUID(),
        })
        return new Response(
          JSON.stringify({
            snapshot: { meters: [serverMeter], readings: [], gasBillingPeriods: [] },
            accepted: { meters: [meter.id], readings: [], gasBillingPeriods: [] },
            conflicts: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }),
    )

    await synchronizeEnergyData(database)

    await expect(database.meters.get(meter.id)).resolves.toMatchObject({
      label: 'Neuere lokale Änderung',
      syncState: 'pending',
    })
  })

  it('keeps the older server record available when the local revision is newer', async () => {
    database = new EnergyDatabase(`energy-sync-test-${crypto.randomUUID()}`)
    const meter = await createMeter(
      { label: 'Aktuelle lokale Version', energyType: 'electricity', unit: 'kWh' },
      database,
    )
    await database.meters.update(meter.id, { syncState: 'synced', syncVersion: 3 })
    const olderServerMeter = {
      id: meter.id,
      label: 'Ältere Serverversion',
      energyType: meter.energyType,
      unit: meter.unit,
      createdAt: meter.createdAt,
      archivedAt: null,
      updatedAt: meter.updatedAt,
      version: 2,
    }
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            snapshot: { meters: [olderServerMeter], readings: [], gasBillingPeriods: [] },
            accepted: { meters: [], readings: [], gasBillingPeriods: [] },
            conflicts: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )

    await synchronizeEnergyData(database)

    const conflict = (await database.syncConflicts.toArray())[0]
    expect(await database.meters.get(meter.id)).toMatchObject({
      label: 'Aktuelle lokale Version',
      syncState: 'conflict',
    })
    expect(conflict.serverRecord).toMatchObject({ label: 'Ältere Serverversion', version: 2 })
  })
})
