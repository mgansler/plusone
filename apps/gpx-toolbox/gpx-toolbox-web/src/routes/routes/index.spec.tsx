import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { mockViewport } from '../../layout/mockViewport'

import { Route } from './index'

const routeApi = vi.hoisted(() => ({ useListRoutes: vi.fn() }))

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: object) => options,
}))

vi.mock('@plusone/gpx-toolbox-api-client', () => ({
  ActivityType: { Ride: 'Ride', Hike: 'Hike' },
  getListRoutesQueryKey: () => ['listRoutes'],
  useListRoutes: routeApi.useListRoutes,
  useGetRoute: () => ({ data: undefined }),
  useExportRoute: () => ({ data: undefined, isLoading: false }),
}))

// Leaflet needs a real browser
vi.mock('../../components/Map', () => ({
  Map: () => <div role="region" aria-label="Karte" />,
}))

// Mock the hooks that use Leaflet map instance
vi.mock('../../hooks/useSearchArea', () => ({
  useSearchArea: () => ({
    lat: 48.13,
    lng: 11.56,
    radius: 2,
    setLat: vi.fn(),
    setLng: vi.fn(),
    setRadius: vi.fn(),
    usingGps: false,
    locateMe: vi.fn(),
    pickLocation: vi.fn(),
    centerOnCurrent: vi.fn(),
  }),
}))

vi.mock('../../hooks/usePlaceSearch', () => ({
  usePlaceSearch: () => ({
    place: '',
    setPlace: vi.fn(),
    loading: false,
    error: null,
    candidates: [],
    search: vi.fn(),
    pick: vi.fn(),
  }),
}))

vi.mock('../../hooks/useRouteSelection', () => ({
  useRouteSelection: () => ({
    selectedRoute: null,
    hoveredRoute: null,
    highlightedRoute: null,
    setHovered: vi.fn(),
    toggle: vi.fn(),
    selectFromList: vi.fn(),
    detail: undefined,
    points: [],
    distanceKm: 0,
    hasElevation: false,
    gpxLoading: false,
    profilePoint: null,
    setProfilePoint: vi.fn(),
  }),
}))

vi.mock('../../hooks/useNearbyMapLayers', () => ({
  useSearchAreaLayers: vi.fn(),
  useResultTrackLayers: vi.fn(),
  useProfilePointMarker: vi.fn(),
}))

function RoutesPage() {
  const Component = (Route as unknown as { component: () => ReactNode }).component
  return <Component />
}

describe('RoutesPage', () => {
  beforeEach(() => {
    routeApi.useListRoutes.mockReturnValue({ data: { items: [] }, isLoading: false, isError: false, error: null })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('shows the nearby search next to the map on desktop', () => {
    mockViewport(false)
    render(<RoutesPage />)

    expect(screen.getByRole('heading', { name: 'Routen in der Nähe' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Karte' })).toBeTruthy()
  })

  it('shows the filter button on mobile', () => {
    mockViewport(true)
    render(<RoutesPage />)

    // On mobile, the heading is inside the bottom sheet (hidden initially),
    // but the filter button is visible
    expect(screen.getByRole('button', { name: /Suche/ })).toBeTruthy()
  })

  it('shows the route search status in the results area after the filters', () => {
    mockViewport(false)
    routeApi.useListRoutes.mockReturnValue({ data: { items: [] }, isLoading: true, isError: false, error: null })
    render(<RoutesPage />)

    const sortLabel = screen.getByText('Sortieren nach:')
    const searchStatus = screen.getByText('Suche...')

    expect(sortLabel.compareDocumentPosition(searchStatus) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('lets mobile users open the results sheet while searching', () => {
    mockViewport(true)
    routeApi.useListRoutes.mockReturnValue({ data: { items: [] }, isLoading: true, isError: false, error: null })
    render(<RoutesPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Suche...' }))

    expect(screen.getByText('Suche...')).toBeTruthy()
  })

  it('passes route filters to the list query and debounces the name', () => {
    vi.useFakeTimers()
    mockViewport(false)
    render(<RoutesPage />)

    fireEvent.change(screen.getByRole('searchbox', { name: 'Routenname' }), { target: { value: '  Alpen  ' } })
    fireEvent.change(screen.getByLabelText('Von Distanz'), { target: { value: '12.5' } })
    fireEvent.change(screen.getByLabelText('Bis Höhenmeter'), { target: { value: '800' } })
    fireEvent.change(screen.getByLabelText('Typ'), { target: { value: 'Ride' } })
    fireEvent.click(screen.getByText('Weitere Filter'))
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'planned' } })
    fireEvent.change(screen.getByLabelText('Quelle'), { target: { value: 'manualImport' } })

    expect(routeApi.useListRoutes.mock.lastCall?.[0]).toMatchObject({
      name: undefined,
      minDistance: undefined,
      maxElevation: undefined,
      activityTypes: undefined,
      status: undefined,
      source: undefined,
    })

    act(() => vi.advanceTimersByTime(300))

    expect(routeApi.useListRoutes).toHaveBeenLastCalledWith(
      expect.objectContaining({
        name: 'Alpen',
        minDistance: 12500,
        maxElevation: 800,
        activityTypes: 'Ride',
        status: 'planned',
        source: 'manualImport',
      }),
      expect.anything(),
    )
    expect(routeApi.useListRoutes.mock.lastCall?.[0]).not.toHaveProperty('ratingTag')
  })
})
