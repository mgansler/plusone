import { ConflictException } from '@nestjs/common'
import { describe, expect, it, vi } from 'vitest'

import { EnergySyncService } from './energy-sync.service'

const meter = {
  id: 'meter-1',
  label: 'Strom',
  energyType: 'electricity' as const,
  unit: 'kWh' as const,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  archivedAt: null,
}

function createPrismaMock(existingMeter: Record<string, unknown> | null = null) {
  const savedMeter = existingMeter
    ? { ...existingMeter }
    : {
        ...meter,
        createdAt: new Date(meter.createdAt),
        updatedAt: new Date(meter.updatedAt),
        version: 1,
        lastChangeId: 'change-1',
      }
  const prisma = {
    $transaction: vi.fn((callback: (transaction: unknown) => unknown) => callback(prisma)),
    meter: {
      findUnique: vi.fn().mockResolvedValue(existingMeter),
      create: vi.fn().mockResolvedValue(savedMeter),
      update: vi.fn().mockResolvedValue(savedMeter),
      findMany: vi.fn().mockResolvedValue([savedMeter]),
    },
    meterReading: {
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn(
        async (_query: { where: { readingDate: { lt?: string; gt?: string } } }) =>
          null as Record<string, unknown> | null,
      ),
      create: vi.fn().mockResolvedValue(savedMeter),
      update: vi.fn().mockResolvedValue(savedMeter),
      findMany: vi.fn().mockResolvedValue([]),
    },
    gasBillingPeriod: {
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
    },
  }
  return prisma
}

describe('EnergySyncService', () => {
  it('accepts a new local meter and returns it in the server snapshot', async () => {
    const prisma = createPrismaMock()
    const service = new EnergySyncService(prisma as never)

    const result = await service.sync({
      meters: [{ record: meter, baseVersion: null, changeId: 'change-1' }],
      readings: [],
      gasBillingPeriods: [],
    })

    expect(prisma.meter.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ id: meter.id, version: 1, lastChangeId: 'change-1' }),
    })
    expect(result.accepted.meters).toEqual(['meter-1'])
    expect(result.snapshot.meters[0]).toMatchObject({ id: 'meter-1', version: 1 })
    expect(result.conflicts).toEqual([])
  })

  it('rejects an offline reading that is lower than a newer server reading', async () => {
    const prisma = createPrismaMock()
    const serverMeter = {
      ...meter,
      createdAt: new Date(meter.createdAt),
      updatedAt: new Date(meter.updatedAt),
      version: 1,
      lastChangeId: 'meter-change',
    }
    const previousReading = {
      id: 'reading-server',
      meterId: meter.id,
      readingDate: '2026-02-01',
      readingValue: 150,
      note: '',
      updatedAt: new Date('2026-02-01T00:00:00.000Z'),
      createdAt: new Date('2026-02-01T00:00:00.000Z'),
      version: 1,
      lastChangeId: 'server-change',
    }
    prisma.meter.findUnique.mockResolvedValue(serverMeter)
    prisma.meterReading.findFirst.mockImplementation(async ({ where }) =>
      where.readingDate.lt ? previousReading : null,
    )
    const service = new EnergySyncService(prisma as never)

    let caught: unknown
    try {
      await service.sync({
        meters: [],
        readings: [
          {
            record: {
              id: 'reading-offline',
              meterId: meter.id,
              readingDate: '2026-03-01',
              readingValue: 110,
              note: '',
              updatedAt: '2026-03-01T00:00:00.000Z',
            },
            baseVersion: null,
            changeId: 'offline-change',
          },
        ],
        gasBillingPeriods: [],
      })
    } catch (error) {
      caught = error
    }

    expect(caught).toBeInstanceOf(ConflictException)
    if (!(caught instanceof ConflictException)) {
      throw new Error('Expected a reading order conflict.')
    }
    expect(caught.getResponse()).toMatchObject({
      code: 'ENERGY_READING_ORDER_CONFLICT',
      recordId: 'reading-offline',
      previousReading: { readingDate: '2026-02-01', readingValue: 150 },
      nextReading: null,
    })

    expect(prisma.meterReading.create).not.toHaveBeenCalled()
  })

  it('rejects an offline reading that exceeds the next server reading', async () => {
    const prisma = createPrismaMock()
    const serverMeter = {
      ...meter,
      createdAt: new Date(meter.createdAt),
      updatedAt: new Date(meter.updatedAt),
      version: 1,
      lastChangeId: 'meter-change',
    }
    prisma.meter.findUnique.mockResolvedValue(serverMeter)
    const nextReading = {
      id: 'reading-server',
      meterId: meter.id,
      readingDate: '2026-04-01',
      readingValue: 150,
      note: '',
      updatedAt: new Date('2026-04-01T00:00:00.000Z'),
      createdAt: new Date('2026-04-01T00:00:00.000Z'),
      version: 1,
      lastChangeId: 'server-change',
    }
    prisma.meterReading.findFirst.mockImplementation(async ({ where }) => (where.readingDate.gt ? nextReading : null))
    const service = new EnergySyncService(prisma as never)

    let caught: unknown
    try {
      await service.sync({
        meters: [],
        readings: [
          {
            record: {
              id: 'reading-offline',
              meterId: meter.id,
              readingDate: '2026-03-01',
              readingValue: 160,
              note: '',
              updatedAt: '2026-03-01T00:00:00.000Z',
            },
            baseVersion: null,
            changeId: 'offline-change',
          },
        ],
        gasBillingPeriods: [],
      })
    } catch (error) {
      caught = error
    }

    expect(caught).toBeInstanceOf(ConflictException)
    if (!(caught instanceof ConflictException)) {
      throw new Error('Expected a reading order conflict.')
    }
    expect(caught.getResponse()).toMatchObject({
      code: 'ENERGY_READING_ORDER_CONFLICT',
      recordId: 'reading-offline',
      previousReading: null,
      nextReading: { readingDate: '2026-04-01', readingValue: 150 },
    })

    expect(prisma.meterReading.create).not.toHaveBeenCalled()
  })

  it('reports the current server version instead of overwriting a concurrent change', async () => {
    const currentMeter = {
      ...meter,
      label: 'Strom serverseitig geändert',
      createdAt: new Date(meter.createdAt),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      version: 2,
      lastChangeId: 'other-change',
    }
    const prisma = createPrismaMock(currentMeter)
    const service = new EnergySyncService(prisma as never)

    const result = await service.sync({
      meters: [{ record: meter, baseVersion: 1, changeId: 'change-1' }],
      readings: [],
      gasBillingPeriods: [],
    })

    expect(prisma.meter.update).not.toHaveBeenCalled()
    expect(result.accepted.meters).toEqual([])
    expect(result.conflicts).toEqual([
      expect.objectContaining({
        entityType: 'meter',
        recordId: 'meter-1',
        serverRecord: expect.objectContaining({ id: 'meter-1', version: 2, label: 'Strom serverseitig geändert' }),
      }),
    ])
  })

  it('treats a retried change id as already accepted', async () => {
    const currentMeter = {
      ...meter,
      createdAt: new Date(meter.createdAt),
      updatedAt: new Date(meter.updatedAt),
      version: 1,
      lastChangeId: 'change-1',
    }
    const prisma = createPrismaMock(currentMeter)
    const service = new EnergySyncService(prisma as never)

    const result = await service.sync({
      meters: [{ record: meter, baseVersion: null, changeId: 'change-1' }],
      readings: [],
      gasBillingPeriods: [],
    })

    expect(prisma.meter.create).not.toHaveBeenCalled()
    expect(prisma.meter.update).not.toHaveBeenCalled()
    expect(result.accepted.meters).toEqual(['meter-1'])
    expect(result.conflicts).toEqual([])
  })
})
