import { fireEvent, screen, waitFor, within } from '@testing-library/react'

import { CareType, SweepStatus, TrailCondition } from '@plusone/trailcare-api-client'

import { toDayKey } from '../lib/format'
import { fakeApi, httpError } from '../test/fake-api'
import { ADMIN, AREAS, careEntry, USER } from '../test/fixtures'
import { renderApp } from '../test/render-app'

const UNDOABLE = () => new Date(Date.now() + 15_000).toISOString()

function row(name: string) {
  return screen.getByText(name).closest('.trail-row') as HTMLElement
}

function favoritesSection() {
  const section = screen.getByRole('heading', { name: 'Favoriten' }).closest('section')
  if (!section) {
    throw new Error('Favorites area section not found')
  }
  return within(section)
}

describe('trail list', () => {
  beforeEach(() => {
    fakeApi.on('GET', '/api/auth/session', USER).on('GET', '/api/trail-areas', AREAS)
  })

  it('shows the trails per area with their traffic light', async () => {
    renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Heslach' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Solitude' })).toBeTruthy()

    expect(row('Klabuster').dataset.status).toBe('GREEN')
    expect(within(row('Klabuster')).getByText('Gestern gefegt')).toBeTruthy()
    expect(within(row('Saubuckel')).getByText('Vor 3 Tagen gefegt')).toBeTruthy()
    expect(within(row('Schwälblesklinge')).getByText('Noch nie gefegt')).toBeTruthy()
    expect(within(row('Schwälblesklinge')).getByRole('img').textContent).toBe('–')
  })

  it('shows the last actual sweep while an inspection resets the blaze counter', async () => {
    const sweptAt = new Date(`${toDayKey(new Date())}T12:00:00Z`)
    sweptAt.setUTCDate(sweptAt.getUTCDate() - 3)
    fakeApi.on('GET', '/api/trail-areas', [
      {
        ...AREAS[0],
        trails: [
          {
            ...AREAS[0].trails[0],
            daysSinceSwept: 0,
            lastSweptAt: sweptAt.toISOString(),
            lastCareEntry: careEntry({ type: CareType.INSPECTION, performedAt: new Date().toISOString() }),
          },
        ],
      },
    ])
    renderApp('/')

    const trailRow = await screen.findByText('Klabuster').then(() => row('Klabuster'))
    expect(within(trailRow).getByText('Vor 3 Tagen gefegt')).toBeTruthy()
    expect(within(trailRow).getByRole('img').textContent).toBe('0')
  })

  it('shows an obstacle warning instead of the day count for an affected trail', async () => {
    renderApp('/')

    const blaze = within(await screen.findByText('Jojo').then(() => row('Jojo'))).getByRole('img', {
      name: 'fegen nötig, Hindernis gemeldet',
    })
    expect(blaze.querySelector('.blaze-warning')).not.toBeNull()
    expect(blaze.textContent).not.toContain('9')
  })

  it('shows an orange dangerous-obstacle warning with a fallback when there is no comment', async () => {
    const reportAt = new Date().toISOString()
    fakeApi.on('GET', '/api/trail-areas', [
      {
        ...AREAS[0],
        trails: [
          {
            ...AREAS[0].trails[0],
            sweepStatus: SweepStatus.RED,
            hasActiveObstacle: true,
            activeObstacleReportComment: '',
            activeObstacleReportPerformedAt: reportAt,
          },
        ],
      },
    ])
    renderApp('/')

    const warning = within(await screen.findByText('Klabuster').then(() => row('Klabuster'))).getByText(
      'Heute: Hindernis im Trail',
    )
    expect(warning.classList.contains('trail-row-obstacle-warning')).toBe(true)
  })

  it('places the favorite toggle beside the trail name, not beside the status or details', async () => {
    renderApp('/')

    await screen.findByText('Klabuster')
    const trailRow = row('Klabuster')
    const nameLink = within(trailRow).getByRole('link', { name: 'Klabuster' })
    const favoriteButton = within(trailRow).getByRole('button', { name: 'Klabuster als Favorit markieren' })

    expect(nameLink.parentElement?.classList.contains('trail-row-heading')).toBe(true)
    expect(favoriteButton.parentElement).toBe(nameLink.parentElement)
    expect(trailRow.firstElementChild?.classList.contains('blaze')).toBe(true)
  })

  it('navigates to a trail while keeping the favorite button independent', async () => {
    const { router } = renderApp('/')

    await screen.findByText('Klabuster')
    const trailRow = row('Klabuster')
    const nameLink = within(trailRow).getByRole('link', { name: 'Klabuster' })
    const favoriteButton = within(trailRow).getByRole('button', { name: 'Klabuster als Favorit markieren' })

    fireEvent.click(favoriteButton)
    expect(router.state.location.pathname).toBe('/')
    expect(favoriteButton.getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(nameLink)
    await waitFor(() => expect(router.state.location.pathname).toBe(nameLink.getAttribute('href')))
  })

  it('marks trails as favorites and shows the saved trails in a virtual area first', async () => {
    const { unmount } = renderApp('/')

    fireEvent.click(await screen.findByRole('button', { name: 'Klabuster als Favorit markieren' }))
    fireEvent.click(screen.getByRole('button', { name: 'Jojo als Favorit markieren' }))

    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Favoriten',
      'Heslach',
      'Solitude',
    ])
    expect(favoritesSection().getByText('Klabuster')).toBeTruthy()
    expect(favoritesSection().getByText('Jojo')).toBeTruthy()
    expect(
      favoritesSection()
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Jojo', 'Klabuster'])
    expect(localStorage.getItem('trailcare-favorite-trails')).toBe('[1,4]')

    unmount()
    renderApp('/')

    await screen.findByRole('heading', { name: 'Favoriten' })
    const removeFavorite = favoritesSection().getByRole('button', { name: 'Klabuster aus Favoriten entfernen' })
    expect(removeFavorite.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(removeFavorite)
    expect(screen.queryByRole('heading', { name: 'Favoriten' })).toBeTruthy()
    expect(localStorage.getItem('trailcare-favorite-trails')).toBe('[4]')

    fireEvent.click(favoritesSection().getByRole('button', { name: 'Jojo aus Favoriten entfernen' }))
    expect(screen.queryByRole('heading', { name: 'Favoriten' })).toBeNull()
    expect(localStorage.getItem('trailcare-favorite-trails')).toBeNull()
  })

  it('highlights the latest work if it was not sweeping', async () => {
    renderApp('/')
    expect(
      within(await screen.findByText('Jojo').then(() => row('Jojo'))).getByText('Heute: Baum im Trail'),
    ).toBeTruthy()
    expect(within(row('Klabuster')).queryByText(/Heute:/)).toBeNull()
  })

  it('shows the comment of the last entry in the line that is there anyway', async () => {
    const [heslach, solitude] = AREAS
    fakeApi.on('GET', '/api/trail-areas', [
      {
        ...heslach,
        trails: [
          // After a sweep the comment follows the sweep label
          { ...heslach.trails[0], lastCareEntry: careEntry({ comment: 'Laub auf der Strecke' }) },
          ...heslach.trails.slice(1),
        ],
      },
      {
        ...solitude,
        trails: [
          // Otherwise it follows the type of the last work
          {
            ...solitude.trails[0],
            lastCareEntry: careEntry({ ...solitude.trails[0].lastCareEntry, comment: 'Quer bei der dritten Kehre' }),
          },
        ],
      },
    ])
    renderApp('/')
    await screen.findByText('Klabuster')

    expect(within(row('Klabuster')).getByText('· Laub auf der Strecke')).toBeTruthy()
    expect(within(row('Klabuster')).getByText('Gestern gefegt')).toBeTruthy()
    expect(within(row('Jojo')).getByText('Heute: Baum im Trail')).toBeTruthy()
    expect(within(row('Jojo')).getByText('· Quer bei der dritten Kehre')).toBeTruthy()
    expect(within(row('Jojo')).getByText('Vor 9 Tagen gefegt').textContent).toBe('Vor 9 Tagen gefegt')
    expect(within(row('Saubuckel')).queryByText(/·/)).toBeNull()
  })

  it('searches names and aliases', async () => {
    renderApp('/')
    const search = await screen.findByRole('searchbox', { name: 'Trail nach Name suchen' })

    fireEvent.change(search, { target: { value: 'yoyo' } })
    expect(screen.getByText('Jojo')).toBeTruthy()
    expect(screen.getByText('auch „Yoyo“')).toBeTruthy()
    expect(screen.queryByText('Klabuster')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Heslach' })).toBeNull()

    fireEvent.change(search, { target: { value: 'gibtsnicht' } })
    expect(screen.getByText('Kein Trail heißt „gibtsnicht“. Probier einen anderen Namen.')).toBeTruthy()

    fireEvent.change(search, { target: { value: '' } })
    expect(screen.getByText('Klabuster')).toBeTruthy()
  })

  it('collapses areas and remembers it', async () => {
    const { unmount } = renderApp('/')
    const heslach = await screen.findByRole('button', { name: 'Heslach' })
    expect(heslach.getAttribute('aria-expanded')).toBe('true')

    fireEvent.click(heslach)
    expect(heslach.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('Klabuster')).toBeNull()
    // The summary tells how many trails are hidden and how many need sweeping
    expect(within(heslach).getByText('3 Trails · 1× fegen nötig')).toBeTruthy()
    expect(screen.getByText('Jojo')).toBeTruthy()

    unmount()
    renderApp('/')
    expect((await screen.findByRole('button', { name: /Heslach/ })).getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('Klabuster')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /Heslach/ }))
    expect(screen.getByText('Klabuster')).toBeTruthy()
  })

  it('reorders the areas per device and remembers it', async () => {
    const headings = () => screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    const { unmount } = renderApp('/')
    await screen.findByRole('heading', { name: 'Heslach' })
    expect(headings()).toEqual(['Heslach', 'Solitude'])

    fireEvent.click(screen.getByRole('button', { name: 'Gebiete sortieren' }))
    // Only the areas are listed while sorting, the ends cannot be moved further
    expect(screen.queryByText('Klabuster')).toBeNull()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Heslach nach oben' }).disabled).toBe(true)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Solitude nach unten' }).disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Solitude nach oben' }))
    fireEvent.click(screen.getByRole('button', { name: 'Fertig' }))
    expect(headings()).toEqual(['Solitude', 'Heslach'])

    unmount()
    renderApp('/')
    await screen.findByRole('heading', { name: 'Heslach' })
    expect(headings()).toEqual(['Solitude', 'Heslach'])

    fireEvent.click(screen.getByRole('button', { name: 'Gebiete sortieren' }))
    fireEvent.click(screen.getByRole('button', { name: 'Alphabetisch' }))
    fireEvent.click(screen.getByRole('button', { name: 'Fertig' }))
    expect(headings()).toEqual(['Heslach', 'Solitude'])
    expect(localStorage.getItem('trailcare-area-order')).toBeNull()
  })

  it('does not offer sorting while searching', async () => {
    renderApp('/')
    await screen.findByRole('heading', { name: 'Heslach' })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'klab' } })
    expect(screen.queryByRole('button', { name: 'Gebiete sortieren' })).toBeNull()
  })

  it('shows search results in collapsed areas', async () => {
    renderApp('/')
    fireEvent.click(await screen.findByRole('button', { name: 'Heslach' }))

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'klab' } })
    const heslach = screen.getByRole<HTMLButtonElement>('button', { name: 'Heslach' })
    expect(screen.getByText('Klabuster')).toBeTruthy()
    expect(heslach.disabled).toBe(true)

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } })
    expect(screen.queryByText('Klabuster')).toBeNull()
  })

  it('sweeps a trail with one tap and offers undo', async () => {
    fakeApi.on('POST', '/api/trails/2/care-entries', careEntry({ id: 9, trailId: 2, undoableUntil: UNDOABLE() }))
    fakeApi.on('DELETE', '/api/care-entries/9', undefined)
    renderApp('/')

    fireEvent.click(await screen.findByRole('button', { name: 'Saubuckel jetzt als gefegt eintragen' }))

    expect(await screen.findByText('Gefegt eingetragen: Saubuckel')).toBeTruthy()
    expect(fakeApi.bodies('POST', '/api/trails/2/care-entries')).toEqual([{ type: CareType.SWEPT }])
    expect(row('Saubuckel').dataset.justSwept).toBe('true')
    // The list is reloaded to show the new status
    await waitFor(() => expect(fakeApi.calls('GET', '/api/trail-areas').length).toBeGreaterThan(1))

    fireEvent.click(screen.getByRole('button', { name: 'Rückgängig' }))
    expect(await screen.findByText('Rückgängig gemacht')).toBeTruthy()
    expect(fakeApi.calls('DELETE', '/api/care-entries/9')).toHaveLength(1)
  })

  it('reports a dangerous condition from a trail row and shows its comment', async () => {
    const reportAt = new Date().toISOString()
    const previousInspectionAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString()
    let areas = AREAS
    areas = [
      {
        ...AREAS[0],
        trails: AREAS[0].trails.map((item) =>
          item.id === 1
            ? { ...item, lastCareEntry: careEntry({ type: CareType.INSPECTION, performedAt: previousInspectionAt }) }
            : item,
        ),
      },
      AREAS[1],
    ]
    fakeApi.on('GET', '/api/trail-areas', () => areas)
    fakeApi.on('POST', '/api/trails/1/reports', (config: { data?: unknown }) => {
      const { condition } = config.data as { condition: TrailCondition }
      areas = [
        {
          ...AREAS[0],
          trails: AREAS[0].trails.map((item) =>
            item.id === 1
              ? {
                  ...item,
                  sweepStatus: SweepStatus.RED,
                  hasActiveObstacle: true,
                  activeObstacleReportComment: 'Baum blockiert den Trail',
                  activeObstacleReportPerformedAt: reportAt,
                  lastControlAt: reportAt,
                }
              : item,
          ),
        },
        AREAS[1],
      ]
      return {
        id: 8,
        trailId: 1,
        condition,
        performedAt: reportAt,
        comment: 'Baum blockiert den Trail',
        createdAt: new Date().toISOString(),
        workEntries: [],
      }
    })
    renderApp('/')

    const klabuster = await screen.findByText('Klabuster').then(() => row('Klabuster'))
    fireEvent.click(within(klabuster).getByText('Melden'))
    fireEvent.click(within(klabuster).getByRole('button', { name: /Gefährlich.*melden/ }))

    expect(await screen.findByText('Kontrollmeldung gespeichert: Klabuster')).toBeTruthy()
    expect(fakeApi.bodies('POST', '/api/trails/1/reports')).toEqual([
      { condition: TrailCondition.DANGEROUS_OBSTRUCTION },
    ])
    await waitFor(() => expect(row('Klabuster').dataset.status).toBe(SweepStatus.RED))
    expect(within(row('Klabuster')).getByText('Heute: Kontrolliert')).toBeTruthy()
    const warning = within(row('Klabuster')).getByText('Heute: Baum blockiert den Trail')
    expect(warning.classList.contains('trail-row-obstacle-warning')).toBe(true)
  })

  it('closes the report menu when clicking outside it', async () => {
    renderApp('/')

    const klabuster = await screen.findByText('Klabuster').then(() => row('Klabuster'))
    const menu = within(klabuster).getByText('Melden').closest('details') as HTMLDetailsElement

    fireEvent.click(within(klabuster).getByText('Melden'))
    expect(menu.open).toBe(true)

    fireEvent.click(document.body)
    expect(menu.open).toBe(false)
  })

  it('reports a failed sweep', async () => {
    fakeApi.on('POST', '/api/trails/1/care-entries', () => {
      throw httpError(500)
    })
    renderApp('/')

    fireEvent.click(await screen.findByRole('button', { name: 'Klabuster jetzt als gefegt eintragen' }))

    expect(await screen.findByText('Das hat nicht geklappt. Bitte versuch es nochmal.')).toBeTruthy()
    expect(row('Klabuster').dataset.justSwept).toBeUndefined()
  })

  it('links each trail to its page', async () => {
    const { router } = renderApp('/')
    fakeApi.on('GET', '/api/trails/4', AREAS[1].trails[0]).on('GET', '/api/trails/4/care-entries', [])

    fireEvent.click(await screen.findByText('Jojo'))

    await waitFor(() => expect(router.state.location.pathname).toBe('/trails/4'))
  })

  it.each([
    [USER, 'Ein Admin muss zuerst Trails anlegen.'],
    [ADMIN, 'Leg in der Verwaltung ein Trailgebiet mit Trails an.'],
  ])('explains what to do without trails', async (session, hint) => {
    fakeApi.on('GET', '/api/auth/session', session).on('GET', '/api/trail-areas', [])
    renderApp('/')

    expect(await screen.findByText('Es gibt noch keine Trails.')).toBeTruthy()
    expect(screen.getByText(hint)).toBeTruthy()
  })

  it('shows areas without trails', async () => {
    fakeApi.on('GET', '/api/trail-areas', [{ id: 30, name: 'Birkenkopf', trails: [] }])
    renderApp('/')
    expect(await screen.findByText('Noch keine Trails in diesem Gebiet.')).toBeTruthy()
  })
})
