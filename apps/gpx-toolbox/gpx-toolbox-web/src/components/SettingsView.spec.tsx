import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { deleteAllActivities, deleteAllRoutes } from '@plusone/gpx-toolbox-api-client'

import { useAuth } from '../lib/auth-context'

import { SettingsView } from './SettingsView'

vi.mock('../lib/auth-context', () => ({ useAuth: vi.fn() }))
vi.mock('@plusone/gpx-toolbox-api-client', () => ({
  deleteAllActivities: vi.fn(),
  deleteAllRoutes: vi.fn(),
  getListAllActivitiesQueryKey: vi.fn(() => ['activities']),
  getListRoutesQueryKey: vi.fn(() => ['routes']),
}))

function renderSettings() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries')
  const result = render(
    <QueryClientProvider client={queryClient}>
      <SettingsView />
    </QueryClientProvider>,
  )
  return { ...result, invalidateQueries }
}

function mockAuth(user: Partial<NonNullable<ReturnType<typeof useAuth>['user']>> | null = {}) {
  vi.mocked(useAuth).mockReturnValue({
    isAuthenticated: !!user,
    isLoading: false,
    user: user && {
      id: 'u1',
      name: 'Martin',
      email: 'martin@example.com',
      avatarUrl: null,
      ...user,
    },
    token: 'jwt-1',
    login: vi.fn(),
    logout: vi.fn(),
  })
}

describe('SettingsView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(deleteAllActivities).mockReset()
    vi.mocked(deleteAllRoutes).mockReset()
    mockAuth()
  })

  it('shows the account', () => {
    renderSettings()

    expect(screen.getByText('Martin')).toBeTruthy()
    expect(screen.getByText('martin@example.com')).toBeTruthy()
  })

  it('shows the initial of a user without avatar and without email', () => {
    mockAuth({ name: 'martin', email: null })
    renderSettings()

    expect(screen.getByText('M')).toBeTruthy()
    expect(screen.queryByText('martin@example.com')).toBeNull()
  })

  it('links the privacy policy', () => {
    renderSettings()

    expect(screen.getByRole('link', { name: 'Datenschutzerklärung' }).getAttribute('href')).toBe('/datenschutz')
  })

  it('links the imprint', () => {
    renderSettings()

    expect(screen.getByRole('link', { name: 'Impressum' }).getAttribute('href')).toBe('/impressum')
  })

  it('opens the Strava export import from settings', () => {
    renderSettings()

    fireEvent.click(screen.getByRole('button', { name: '📦 Strava-Export' }))

    expect(screen.getByText('Strava-Export importieren')).toBeTruthy()
  })

  it('renders nothing without user', () => {
    mockAuth(null)
    const { container } = renderSettings()

    expect(container.innerHTML).toBe('')
  })

  it('requires confirmation before permanently deleting all activities and refreshes cached data', async () => {
    vi.mocked(deleteAllActivities).mockResolvedValue({ deletedCount: 3 })
    const { invalidateQueries } = renderSettings()

    fireEvent.click(screen.getByRole('button', { name: 'Alle Aktivitäten löschen' }))

    expect(screen.getByRole('dialog', { name: 'Alle Aktivitäten löschen?' })).toBeTruthy()
    expect(within(screen.getByRole('dialog')).getByText(/nicht wiederhergestellt werden/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Aktivitäten endgültig löschen' }))

    await waitFor(() => expect(deleteAllActivities).toHaveBeenCalledOnce())
    await waitFor(() => expect(invalidateQueries).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('warns that deleting routes also deletes their activities', () => {
    renderSettings()

    fireEvent.click(screen.getByRole('button', { name: 'Alle Routen löschen' }))

    expect(screen.getByRole('dialog', { name: 'Alle Routen löschen?' })).toBeTruthy()
    expect(screen.getByText(/zugehörigen Aktivitäten/)).toBeTruthy()
    expect(within(screen.getByRole('dialog')).getByText(/nicht wiederhergestellt werden/)).toBeTruthy()
  })

  it('does not delete activities when the confirmation is cancelled', () => {
    renderSettings()

    fireEvent.click(screen.getByRole('button', { name: 'Alle Aktivitäten löschen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))

    expect(deleteAllActivities).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows an error when deleting routes fails', async () => {
    vi.mocked(deleteAllRoutes).mockRejectedValue(new Error('Request failed'))
    renderSettings()

    fireEvent.click(screen.getByRole('button', { name: 'Alle Routen löschen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Routen endgültig löschen' }))

    expect(await screen.findByText('Die Daten konnten nicht gelöscht werden. Bitte versuche es erneut.')).toBeTruthy()
  })
})
