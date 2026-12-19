import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createMeter, createMeterReading, energyDb } from '@plusone/energy-local-store'

import App from './app'

describe('Energy tracker', () => {
  beforeEach(async () => {
    await energyDb.open()
    await energyDb.transaction(
      'rw',
      energyDb.meters,
      energyDb.readings,
      energyDb.gasBillingPeriods,
      energyDb.syncConflicts,
      async () => {
        await Promise.all([
          energyDb.meters.clear(),
          energyDb.readings.clear(),
          energyDb.gasBillingPeriods.clear(),
          energyDb.syncConflicts.clear(),
        ])
      },
    )
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('shows an empty state and adds a meter with a local reading', async () => {
    const user = userEvent.setup()
    render(<App />)

    await screen.findByText('Noch keine Zähler eingerichtet')
    await user.click(screen.getByRole('button', { name: 'Ersten Zähler hinzufügen' }))
    await user.selectOptions(screen.getByLabelText('Energieträger'), 'gas')
    await user.type(screen.getByLabelText('Bezeichnung'), 'Gaszähler')
    await user.click(screen.getByRole('button', { name: 'Zähler hinzufügen' }))

    await screen.findByText('Gaszähler')
    await user.click(screen.getByRole('button', { name: /Zählerstand erfassen/ }))
    fireEvent.change(screen.getByLabelText('Zählerstand'), { target: { value: '1234.5' } })
    await user.click(screen.getByRole('button', { name: 'Stand speichern' }))

    expect(
      await screen.findByText('Zählerstand lokal gespeichert und für die Synchronisierung vorgemerkt.'),
    ).toBeTruthy()
    expect(await energyDb.readings.toArray()).toEqual([expect.objectContaining({ readingValue: 1234.5 })])
    expect(screen.getByRole('main').textContent).toContain('1.234,5')
  })

  it('lets the user correct and resynchronize a server reading order conflict', async () => {
    const user = userEvent.setup()
    const meter = await createMeter({ label: 'Gas', energyType: 'gas', unit: 'm³' })
    await energyDb.meters.update(meter.id, { syncState: 'synced', syncVersion: 1 })
    const reading = await createMeterReading({
      meterId: meter.id,
      readingDate: '2026-03-01',
      readingValue: 110,
    })
    const serverMeter = { ...meter, version: 1 }
    let syncCalls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === '/api/auth/status') {
          return new Response(JSON.stringify({ configured: false, initialized: false, authenticated: false }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        if (syncCalls++ === 0) {
          return new Response(
            JSON.stringify({
              code: 'ENERGY_READING_ORDER_CONFLICT',
              recordId: reading.id,
              previousReading: { readingDate: '2026-02-01', readingValue: 150 },
              nextReading: { readingDate: '2026-04-01', readingValue: 180 },
              message: 'Der Zählerstand passt nicht zur Reihenfolge der serverseitigen Messwerte.',
            }),
            { status: 409, headers: { 'Content-Type': 'application/json' } },
          )
        }

        const request = JSON.parse(String(init?.body))
        const readings = request.readings.map(({ record }: { record: Record<string, unknown> }) => ({
          ...record,
          version: 2,
        }))
        return new Response(
          JSON.stringify({
            snapshot: { meters: [serverMeter], readings, gasBillingPeriods: [] },
            accepted: { meters: [], readings: readings.map(({ id }: { id: string }) => id), gasBillingPeriods: [] },
            conflicts: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }),
    )
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Messwert korrigieren' }))
    fireEvent.change(screen.getByLabelText('Zählerstand'), { target: { value: '160' } })
    await user.click(screen.getByRole('button', { name: 'Korrigierten Stand speichern' }))

    await screen.findByText('Zählerstand korrigiert und wird synchronisiert.')
    await waitFor(async () => {
      await expect(energyDb.readings.get(reading.id)).resolves.toMatchObject({
        readingValue: 160,
        syncState: 'synced',
        syncVersion: 2,
      })
      await expect(energyDb.syncConflicts.count()).resolves.toBe(0)
    })
  })
})
