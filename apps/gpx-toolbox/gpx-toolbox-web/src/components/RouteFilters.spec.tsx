import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ActivityType } from '@plusone/gpx-toolbox-api-client'

import type { RouteFilterValues } from './RouteFilters'
import { RouteFilters } from './RouteFilters'

const emptyValues: RouteFilterValues = {
  name: '',
  minDistance: '',
  maxDistance: '',
  minElevation: '',
  maxElevation: '',
  activityTypes: [],
  status: '',
  source: '',
}

describe('RouteFilters', () => {
  it('updates the route name and distance range', () => {
    const onChange = vi.fn()
    render(<RouteFilters values={emptyValues} onChange={onChange} onReset={vi.fn()} />)

    fireEvent.change(screen.getByRole('searchbox', { name: 'Routenname' }), { target: { value: 'Alpen' } })
    fireEvent.change(screen.getByLabelText('Von Distanz'), { target: { value: '12.5' } })

    expect(onChange).toHaveBeenNthCalledWith(1, { name: 'Alpen' })
    expect(onChange).toHaveBeenNthCalledWith(2, { minDistance: '12.5' })
  })

  it('keeps activity type selection in the collapsed additional filters', () => {
    const onChange = vi.fn()
    render(<RouteFilters values={emptyValues} onChange={onChange} onReset={vi.fn()} />)

    const activityTypeSelect = screen.getByLabelText('Typ')
    expect((activityTypeSelect.closest('details') as HTMLDetailsElement).open).toBe(false)
    fireEvent.click(screen.getByText('Weitere Filter'))
    fireEvent.change(activityTypeSelect, { target: { value: ActivityType.Ride } })

    expect(onChange).toHaveBeenCalledWith({ activityTypes: [ActivityType.Ride] })
  })

  it('does not show a rating/tag filter', () => {
    render(<RouteFilters values={emptyValues} onChange={vi.fn()} onReset={vi.fn()} />)

    expect(screen.queryByLabelText('Bewertung/Tag')).toBeNull()
  })

  it('keeps additional filters collapsed and lets users remove active filters', () => {
    const onChange = vi.fn()
    const onReset = vi.fn()
    render(
      <RouteFilters
        values={{ ...emptyValues, name: 'Alpenrunde', status: 'planned', source: 'manualImport' }}
        onChange={onChange}
        onReset={onReset}
      />,
    )

    expect((screen.getByText('Weitere Filter').parentElement as HTMLDetailsElement).open).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Filter entfernen: Routenname: Alpenrunde' }))
    fireEvent.click(screen.getByRole('button', { name: 'Zurücksetzen' }))

    expect(onChange).toHaveBeenCalledWith({ name: '' })
    expect(onReset).toHaveBeenCalledOnce()
  })
})
