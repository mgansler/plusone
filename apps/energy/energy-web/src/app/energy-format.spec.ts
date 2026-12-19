import { describe, expect, it } from 'vitest'

import type { Meter, MeterReading } from '@plusone/energy-local-store'

import { getLocalDate, getMeterConsumption, isMonthlyReadingReminderDue } from './energy-format'

const meter: Meter = {
  id: 'strom-1',
  label: 'Strom; Küche',
  energyType: 'electricity',
  unit: 'kWh',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  archivedAt: null,
  syncState: 'pending',
  syncVersion: null,
  syncChangeId: 'meter-change',
}

describe('energy formatting and reminders', () => {
  it('formats a local calendar date without converting through UTC', () => {
    expect(getLocalDate(new Date(2026, 11, 5, 23, 30))).toBe('2026-12-05')
  })

  it('calculates the latest consumption from chronological readings', () => {
    const readings: Array<MeterReading> = [
      {
        id: 'new',
        meterId: meter.id,
        readingDate: '2026-02-01',
        readingValue: 135.5,
        note: '',
        updatedAt: '',
        syncState: 'pending',
        syncVersion: null,
        syncChangeId: 'new-change',
      },
      {
        id: 'old',
        meterId: meter.id,
        readingDate: '2026-01-01',
        readingValue: 120,
        note: '',
        updatedAt: '',
        syncState: 'pending',
        syncVersion: null,
        syncChangeId: 'old-change',
      },
    ]

    expect(getMeterConsumption(meter.id, readings)).toBe(15.5)
  })

  it('reminds from the fifth until every active meter has a reading this month', () => {
    const gasMeter: Meter = { ...meter, id: 'gas-1', energyType: 'gas', unit: 'm³', archivedAt: null }
    const currentMonthReading: MeterReading = {
      id: 'reading-1',
      meterId: meter.id,
      readingDate: '2026-03-02',
      readingValue: 30,
      note: '',
      updatedAt: '',
      syncState: 'pending',
      syncVersion: null,
      syncChangeId: 'reading-change',
    }

    expect(isMonthlyReadingReminderDue([meter, gasMeter], [currentMonthReading], new Date(2026, 2, 4))).toBe(false)
    expect(isMonthlyReadingReminderDue([meter, gasMeter], [currentMonthReading], new Date(2026, 2, 5))).toBe(true)
    expect(isMonthlyReadingReminderDue([meter], [currentMonthReading], new Date(2026, 2, 5))).toBe(false)
  })
})
