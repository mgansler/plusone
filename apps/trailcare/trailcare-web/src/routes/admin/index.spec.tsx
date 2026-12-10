import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { AxiosRequestConfig } from 'axios'

import type { AccessPasswordDto, AdminCareEntryDto, PaginatedAdminCareEntriesDto } from '@plusone/trailcare-api-client'
import { AdminCareEntryDtoKind, CareType, TrailCondition } from '@plusone/trailcare-api-client'

import { fakeApi, httpError } from '../../test/fake-api'
import { ADMIN, AREAS } from '../../test/fixtures'
import { renderApp } from '../../test/render-app'

const PASSWORDS: Array<AccessPasswordDto> = [
  {
    id: 1,
    label: 'Initial',
    activeSessions: 3,
    lastUsedAt: new Date().toISOString(),
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
    isCareTeam: false,
  },
  {
    id: 2,
    label: 'Crew Süd',
    activeSessions: 1,
    createdAt: '2026-10-20T10:00:00.000Z',
    updatedAt: '2026-10-20T10:00:00.000Z',
    isCareTeam: false,
  },
]

function setup(
  areas = AREAS,
  activityEntries: Array<AdminCareEntryDto> | ((cursor?: number) => PaginatedAdminCareEntriesDto) = [],
) {
  fakeApi
    .on('GET', '/api/auth/session', ADMIN)
    .on('GET', '/api/trail-areas', areas)
    .on('GET', '/api/admin/care-entries', (config: AxiosRequestConfig) => {
      const cursor = (config.params as { cursor?: number } | undefined)?.cursor
      return typeof activityEntries === 'function'
        ? activityEntries(cursor)
        : { content: activityEntries, pageSize: 20, totalCount: activityEntries.length }
    })
    .on('GET', '/api/admin/access-passwords', PASSWORDS)
    .on('GET', '/api/admin/sweep-settings', {
      sweepGreenMaxDays: 2,
      sweepYellowMaxDays: 4,
      automaticDeteriorationEnabled: true,
    })
  return renderApp('/admin')
}

function areaSection(name: string) {
  return screen.getByRole('heading', { name }).closest('section') as HTMLElement
}

function passwordItem(label: string) {
  return screen.getByText(label).closest('li') as HTMLElement
}

describe('admin page', () => {
  describe('collapsible sections', () => {
    beforeEach(() => {
      localStorage.removeItem('trailcare-admin-collapsed-sections')
    })

    it('collapses and expands admin sections independently', async () => {
      setup()

      const activityToggle = await screen.findByRole('button', { name: 'Letzte Aktivitäten' })
      const activitySection = activityToggle.closest('section') as HTMLElement
      expect(await within(activitySection).findByText('Es gibt noch keine Aktivitäten.')).toBeTruthy()

      fireEvent.click(activityToggle)
      expect(activityToggle.getAttribute('aria-expanded')).toBe('false')
      expect(within(activitySection).queryByText('Es gibt noch keine Aktivitäten.')).toBeNull()

      const trailsToggle = screen.getByRole('button', { name: 'Trailgebiete und Trails' })
      fireEvent.click(trailsToggle)
      expect(trailsToggle.getAttribute('aria-expanded')).toBe('false')
      expect(screen.queryByRole('searchbox', { name: 'Gebiete und Trails durchsuchen' })).toBeNull()
      expect(activityToggle.getAttribute('aria-expanded')).toBe('false')

      fireEvent.click(activityToggle)
      expect(activityToggle.getAttribute('aria-expanded')).toBe('true')
      expect(await within(activitySection).findByText('Es gibt noch keine Aktivitäten.')).toBeTruthy()
    })

    it('remembers collapsed sections after remounting', async () => {
      const { unmount } = setup()
      const activityToggle = await screen.findByRole('button', { name: 'Letzte Aktivitäten' })

      fireEvent.click(activityToggle)
      expect(localStorage.getItem('trailcare-admin-collapsed-sections')).toBe(JSON.stringify(['activity-log']))

      unmount()
      setup()

      const restoredToggle = await screen.findByRole('button', { name: 'Letzte Aktivitäten' })
      expect(restoredToggle.getAttribute('aria-expanded')).toBe('false')
      expect(screen.queryByText('Es gibt noch keine Aktivitäten.')).toBeNull()
    })
  })

  describe('recent activity', () => {
    it('lists care entries across trails newest first', async () => {
      setup(AREAS, [
        {
          kind: AdminCareEntryDtoKind.CARE_ENTRY,
          id: 2,
          trailId: 2,
          trailName: 'Saubuckel',
          trailAreaName: 'Heslach',
          type: CareType.REPAIR,
          performedAt: '2026-10-30T10:00:00.000Z',
          createdAt: '2026-10-30T10:00:00.000Z',
          performedBy: 'Mika',
          comment: 'Wurzel freigelegt',
        },
        {
          kind: AdminCareEntryDtoKind.CARE_ENTRY,
          id: 1,
          trailId: 1,
          trailName: 'Klabuster',
          trailAreaName: 'Heslach',
          type: CareType.SWEPT,
          performedAt: '2026-10-29T10:00:00.000Z',
          createdAt: '2026-10-29T10:00:00.000Z',
          performedBy: 'Alex',
          comment: 'Laub entfernt',
        },
      ])

      const section = (await screen.findByRole('heading', { name: 'Letzte Aktivitäten' })).closest(
        'section',
      ) as HTMLElement
      const rows = await within(section).findAllByRole('row')

      expect(rows).toHaveLength(3)
      expect(
        within(rows[0])
          .getAllByRole('columnheader')
          .map((header) => header.textContent),
      ).toEqual(['Wann', 'Trail', 'Aktion', 'Notiz', 'Von'])
      expect(rows[1].textContent).toContain('Saubuckel')
      expect(rows[1].textContent).toContain('Repariert')
      expect(rows[1].textContent).toContain('Wurzel freigelegt')
      expect(within(rows[1]).getByRole('link').getAttribute('href')).toBe('/admin/trails/2')
      expect(rows[2].textContent).toContain('Klabuster')
      expect(rows[2].textContent).toContain('Gefegt')
    })

    it('shows reports and their bundled work as global activities', async () => {
      setup(AREAS, [
        {
          kind: AdminCareEntryDtoKind.TRAIL_REPORT,
          id: 8,
          trailId: 4,
          trailName: 'Jojo',
          trailAreaName: 'Solitude',
          condition: TrailCondition.PASSABLE_OBSTRUCTION,
          workTypes: [CareType.REPAIR],
          performedAt: '2026-10-31T10:00:00.000Z',
          createdAt: '2026-10-31T10:00:00.000Z',
          performedBy: 'Mika',
          comment: 'Hindernis beseitigt',
        },
      ])

      const section = (await screen.findByRole('heading', { name: 'Letzte Aktivitäten' })).closest(
        'section',
      ) as HTMLElement
      const rows = await within(section).findAllByRole('row')

      expect(rows).toHaveLength(2)
      expect(rows[1].textContent).toContain('Jojo')
      expect(rows[1].textContent).toContain('Kontrolle · Passierbar · Repariert')
      expect(rows[1].textContent).toContain('Hindernis beseitigt')
      expect(rows[1].textContent).toContain('Mika')
    })

    it('fetches activity entries in pages of 20 on demand', async () => {
      const entries = Array.from({ length: 25 }, (_, index): AdminCareEntryDto => ({
        kind: AdminCareEntryDtoKind.CARE_ENTRY,
        id: index + 1,
        trailId: 1,
        trailName: `Trail ${index + 1}`,
        trailAreaName: 'Heslach',
        type: CareType.SWEPT,
        performedAt: '2026-10-30T10:00:00.000Z',
        createdAt: '2026-10-30T10:00:00.000Z',
        performedBy: `Person ${index + 1}`,
        comment: `Notiz ${index + 1}`,
      }))
      setup(AREAS, (cursor) => {
        const start = cursor ?? 0
        const content = entries.slice(start, start + 20)
        return {
          content,
          pageSize: 20,
          totalCount: entries.length,
          lastCursor: start + content.length < entries.length ? content[content.length - 1]?.id : undefined,
        }
      })

      const section = (await screen.findByRole('heading', { name: 'Letzte Aktivitäten' })).closest(
        'section',
      ) as HTMLElement
      const table = await within(section).findByRole('table', { name: 'Letzte Aktivitäten' })

      expect(within(table).getAllByRole('row')).toHaveLength(21)
      expect(within(table).getByText('Notiz 20')).toBeTruthy()
      expect(within(table).queryByText('Notiz 21')).toBeNull()
      expect(within(section).getByText('Seite 1 von 2')).toBeTruthy()

      fireEvent.click(within(section).getByRole('button', { name: 'Nächste Seite' }))

      await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(6))
      expect(within(table).getByText('Notiz 21')).toBeTruthy()
      expect(within(table).getByText('Notiz 25')).toBeTruthy()
      expect(within(table).queryByText('Notiz 20')).toBeNull()
      expect(within(section).getByText('Seite 2 von 2')).toBeTruthy()
      expect((within(section).getByRole('button', { name: 'Nächste Seite' }) as HTMLButtonElement).disabled).toBe(true)
      expect(fakeApi.calls('GET', '/api/admin/care-entries')[1].params).toEqual({ cursor: 20 })

      fireEvent.click(within(section).getByRole('button', { name: 'Vorherige Seite' }))

      await waitFor(() => expect(within(table).getByText('Notiz 1')).toBeTruthy())
      expect(within(section).getByText('Seite 1 von 2')).toBeTruthy()
    })
  })

  describe('traffic light for all trails', () => {
    it('shows and saves the global thresholds', async () => {
      fakeApi.on('PUT', '/api/admin/sweep-settings', {
        sweepGreenMaxDays: 4,
        sweepYellowMaxDays: 8,
        automaticDeteriorationEnabled: false,
      })
      setup()

      const section = (await screen.findByRole('heading', { name: 'Ampel für alle Trails' })).closest(
        'section',
      ) as HTMLElement
      const green = await within(section).findByLabelText<HTMLInputElement>('Grün bis Tag')
      expect(green.value).toBe('2')
      expect(within(section).getByLabelText<HTMLInputElement>('Gelb bis Tag').value).toBe('4')

      fireEvent.change(green, { target: { value: '4' } })
      fireEvent.change(within(section).getByLabelText('Gelb bis Tag'), { target: { value: '8' } })
      const autoDeterioration = within(section).getByRole('checkbox', {
        name: 'Ampel verschlechtert sich automatisch über die Zeit',
      }) as HTMLInputElement
      expect(autoDeterioration.checked).toBe(true)
      fireEvent.click(autoDeterioration)
      expect(within(section).getByText(/„Kontrolliert“ setzt die Ampel auf Grün/)).toBeTruthy()
      fireEvent.click(within(section).getByRole('button', { name: 'Ampel speichern' }))

      expect(await within(section).findByRole('button', { name: 'Gespeichert' })).toBeTruthy()
      expect(fakeApi.bodies('PUT', '/api/admin/sweep-settings')).toEqual([
        { sweepGreenMaxDays: 4, sweepYellowMaxDays: 8, automaticDeteriorationEnabled: false },
      ])
    })

    it('marks trails with their own thresholds', async () => {
      setup([
        {
          ...AREAS[0],
          trails: [
            { ...AREAS[0].trails[0], hasCustomSweepThresholds: true, sweepGreenMaxDays: 1, sweepYellowMaxDays: 2 },
            AREAS[0].trails[1],
          ],
        },
      ])

      const heslach = areaSection(await screen.findByRole('heading', { name: 'Heslach' }).then(() => 'Heslach'))
      expect(
        within(heslach)
          .getAllByText(/eigene Ampel/)
          .map((hint) => hint.textContent),
      ).toEqual(['eigene Ampel 1/2 Tage'])
    })
  })

  describe('trail areas and trails', () => {
    it('lists areas with their trails and aliases', async () => {
      setup()

      const heslach = areaSection(await screen.findByRole('heading', { name: 'Heslach' }).then(() => 'Heslach'))
      expect(
        within(heslach)
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual(['Klabuster', 'Saubuckel', 'Schwälblesklinge'])
      expect(within(areaSection('Solitude')).getByText('auch Yoyo')).toBeTruthy()
      // The link name also contains the traffic light for screen readers
      expect(within(heslach).getByRole('link', { name: 'frisch gefegt Klabuster' }).getAttribute('href')).toBe(
        '/admin/trails/1',
      )
    })

    it('creates an area and reloads the list', async () => {
      fakeApi.on('POST', '/api/admin/trail-areas', { id: 30, name: 'Birkenkopf' })
      setup()

      const input = await screen.findByLabelText<HTMLInputElement>('Neues Trailgebiet')
      fireEvent.change(input, { target: { value: 'Birkenkopf' } })
      fireEvent.click(screen.getByRole('button', { name: 'Anlegen' }))

      await waitFor(() => expect(input.value).toBe(''))
      expect(fakeApi.bodies('POST', '/api/admin/trail-areas')).toEqual([{ name: 'Birkenkopf' }])
      expect(fakeApi.calls('GET', '/api/trail-areas').length).toBeGreaterThan(1)
    })

    it('shows conflicts from the backend', async () => {
      fakeApi.on('POST', '/api/admin/trail-areas', () => {
        throw httpError(409, 'Ein Trailgebiet mit diesem Namen existiert bereits')
      })
      setup()

      fireEvent.change(await screen.findByLabelText('Neues Trailgebiet'), { target: { value: 'Heslach' } })
      fireEvent.click(screen.getByRole('button', { name: 'Anlegen' }))

      expect(await screen.findByText('Ein Trailgebiet mit diesem Namen existiert bereits')).toBeTruthy()
    })

    it('renames an area', async () => {
      fakeApi.on('PUT', '/api/admin/trail-areas/10', { id: 10, name: 'Heslach West' })
      setup()

      await screen.findByRole('heading', { name: 'Heslach' })
      fireEvent.click(within(areaSection('Heslach')).getByRole('button', { name: 'Umbenennen' }))
      const input = screen.getByLabelText<HTMLInputElement>('Name des Trailgebiets')
      expect(input.value).toBe('Heslach')
      fireEvent.change(input, { target: { value: 'Heslach West' } })
      fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))

      await waitFor(() => expect(screen.queryByLabelText('Name des Trailgebiets')).toBeNull())
      expect(fakeApi.bodies('PUT', '/api/admin/trail-areas/10')).toEqual([{ name: 'Heslach West' }])
    })

    it('restores the name when renaming is cancelled', async () => {
      setup()
      await screen.findByRole('heading', { name: 'Heslach' })
      fireEvent.click(within(areaSection('Heslach')).getByRole('button', { name: 'Umbenennen' }))
      fireEvent.change(screen.getByLabelText('Name des Trailgebiets'), { target: { value: 'Tippfehler' } })
      fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))

      fireEvent.click(within(areaSection('Heslach')).getByRole('button', { name: 'Umbenennen' }))
      expect(screen.getByLabelText<HTMLInputElement>('Name des Trailgebiets').value).toBe('Heslach')
    })

    it('asks before deleting an area with its trails', async () => {
      fakeApi.on('DELETE', '/api/admin/trail-areas/10', undefined).on('DELETE', '/api/admin/trail-areas/20', undefined)
      const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValue(true)
      vi.stubGlobal('confirm', confirm)
      setup()

      await screen.findByRole('heading', { name: 'Heslach' })
      fireEvent.click(within(areaSection('Heslach')).getByRole('button', { name: 'Löschen' }))
      expect(confirm).toHaveBeenLastCalledWith('„Heslach“ mit 3 Trails und dem ganzen Pflegelog löschen?')
      expect(fakeApi.calls('DELETE', '/api/admin/trail-areas/10')).toHaveLength(0)

      fireEvent.click(within(areaSection('Solitude')).getByRole('button', { name: 'Löschen' }))
      expect(confirm).toHaveBeenLastCalledWith('„Solitude“ mit einem Trail und dem ganzen Pflegelog löschen?')
      await waitFor(() => expect(fakeApi.calls('DELETE', '/api/admin/trail-areas/20')).toHaveLength(1))
    })

    it('adds a trail to an area', async () => {
      fakeApi.on('POST', '/api/admin/trail-areas/20/trails', { id: 5 })
      setup()

      await screen.findByRole('heading', { name: 'Solitude' })
      const solitude = areaSection('Solitude')
      const input = within(solitude).getByLabelText<HTMLInputElement>('Trail hinzufügen')
      const add = within(solitude).getByRole<HTMLButtonElement>('button', { name: 'Hinzufügen' })
      expect(add.disabled).toBe(true)

      fireEvent.change(input, { target: { value: 'Äffle und Pferdle' } })
      fireEvent.click(add)

      await waitFor(() => expect(input.value).toBe(''))
      expect(fakeApi.bodies('POST', '/api/admin/trail-areas/20/trails')).toEqual([{ name: 'Äffle und Pferdle' }])
    })
  })

  describe('search and collapsing', () => {
    it('finds areas and trails', async () => {
      setup()
      const search = await screen.findByRole('searchbox', { name: 'Gebiete und Trails durchsuchen' })

      fireEvent.change(search, { target: { value: 'saubu' } })
      expect(
        within(areaSection('Heslach'))
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual(['Saubuckel'])
      expect(screen.queryByRole('heading', { name: 'Solitude' })).toBeNull()
      expect(screen.queryByLabelText('Neues Trailgebiet')).toBeNull()

      fireEvent.change(search, { target: { value: 'yoyo' } })
      expect(screen.getByText('Jojo')).toBeTruthy()

      fireEvent.change(search, { target: { value: 'solitude' } })
      expect(screen.getByText('Jojo')).toBeTruthy()

      fireEvent.change(search, { target: { value: 'gibtsnicht' } })
      expect(screen.getByText('Kein Gebiet und kein Trail heißt „gibtsnicht“.')).toBeTruthy()

      fireEvent.change(search, { target: { value: '' } })
      expect(screen.getByLabelText('Neues Trailgebiet')).toBeTruthy()
    })

    it('counts all trails of an area when deleting from search results', async () => {
      const confirm = vi.fn().mockReturnValue(false)
      vi.stubGlobal('confirm', confirm)
      setup()

      fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'klabuster' } })
      fireEvent.click(within(areaSection('Heslach')).getByRole('button', { name: 'Löschen' }))
      expect(confirm).toHaveBeenCalledWith('„Heslach“ mit 3 Trails und dem ganzen Pflegelog löschen?')
    })

    it('collapses an area', async () => {
      setup()
      const toggle = await screen.findByRole('button', { name: 'Heslach' })

      fireEvent.click(toggle)
      expect(toggle.getAttribute('aria-expanded')).toBe('false')
      expect(screen.queryByText('Klabuster')).toBeNull()
      expect(within(toggle).getByText('3 Trails')).toBeTruthy()
      // Renaming and deleting stay available on a collapsed area
      expect(within(areaSection('Heslach 3 Trails')).getByRole('button', { name: 'Umbenennen' })).toBeTruthy()

      fireEvent.click(toggle)
      expect(screen.getByText('Klabuster')).toBeTruthy()
    })
  })

  describe('access passwords', () => {
    it('lists passwords with their usage', async () => {
      setup()

      const initial = passwordItem(await screen.findByText('Initial').then(() => 'Initial'))
      expect(within(initial).getByText('3 Geräte angemeldet, zuletzt benutzt heute')).toBeTruthy()
      expect(
        within(passwordItem('Crew Süd')).getByText('1 Gerät angemeldet, angelegt am Di., 20. Okt. 2026'),
      ).toBeTruthy()
    })

    it('warns when there is no password left', async () => {
      setup()
      fakeApi.on('GET', '/api/admin/access-passwords', [])
      renderApp('/admin')
      expect(
        await screen.findByText('Es gibt kein Passwort. Ohne Passwort kann sich niemand außer Admins anmelden.'),
      ).toBeTruthy()
    })

    it('creates a password and shows it once', async () => {
      fakeApi.on('POST', '/api/admin/access-passwords', {
        ...PASSWORDS[1],
        id: 3,
        label: 'Gäste',
        password: 'abcd-efgh-jkmn',
      })
      const writeText = vi.fn()
      vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
      setup()

      fireEvent.change(await screen.findByLabelText('Wofür ist das Passwort?'), { target: { value: 'Gäste' } })
      fireEvent.click(screen.getByRole('button', { name: 'Passwort anlegen' }))

      const revealed = await screen.findByRole('status')
      expect(within(revealed).getByText('abcd-efgh-jkmn')).toBeTruthy()
      expect(within(revealed).getByText('Gäste')).toBeTruthy()
      // Leaving the password empty lets the backend generate one
      expect(fakeApi.bodies('POST', '/api/admin/access-passwords')).toEqual([
        { label: 'Gäste', password: undefined, isCareTeam: false },
      ])

      fireEvent.click(within(revealed).getByRole('button', { name: 'Kopieren' }))
      expect(writeText).toHaveBeenCalledWith('abcd-efgh-jkmn')

      fireEvent.click(within(revealed).getByRole('button', { name: 'Fertig' }))
      expect(screen.queryByText('abcd-efgh-jkmn')).toBeNull()
    })

    it('creates a password with a chosen value', async () => {
      fakeApi.on('POST', '/api/admin/access-passwords', { ...PASSWORDS[1], id: 3, password: 'eigenes-pw' })
      setup()

      fireEvent.change(await screen.findByLabelText('Wofür ist das Passwort?'), { target: { value: 'Crew Nord' } })
      fireEvent.change(screen.getByLabelText('Passwort (leer = erzeugen)'), { target: { value: 'eigenes-pw' } })
      fireEvent.click(screen.getByRole('button', { name: 'Passwort anlegen' }))

      await screen.findByRole('status')
      expect(fakeApi.bodies('POST', '/api/admin/access-passwords')).toEqual([
        { label: 'Crew Nord', password: 'eigenes-pw', isCareTeam: false },
      ])
    })

    it('changes a password after warning about logged in devices', async () => {
      fakeApi.on('POST', '/api/admin/access-passwords/1/rotate', { ...PASSWORDS[0], password: 'neu-neu-neu' })
      const prompt = vi.fn().mockReturnValueOnce(null).mockReturnValueOnce('  ')
      vi.stubGlobal('prompt', prompt)
      setup()

      const changeButton = within(passwordItem(await screen.findByText('Initial').then(() => 'Initial'))).getByRole(
        'button',
        { name: 'Passwort ändern' },
      )

      fireEvent.click(changeButton)
      expect(prompt.mock.calls[0][0]).toContain('3 Geräte angemeldet, sie werden abgemeldet')
      expect(fakeApi.calls('POST', '/api/admin/access-passwords/1/rotate')).toHaveLength(0)

      fireEvent.click(changeButton)
      expect(await screen.findByText('neu-neu-neu')).toBeTruthy()
      expect(fakeApi.bodies('POST', '/api/admin/access-passwords/1/rotate')).toEqual([{ password: undefined }])
    })

    it('renames a password', async () => {
      fakeApi.on('PUT', '/api/admin/access-passwords/2', PASSWORDS[1])
      setup()

      await screen.findByText('Crew Süd')
      fireEvent.click(within(passwordItem('Crew Süd')).getByRole('button', { name: 'Umbenennen' }))
      fireEvent.change(screen.getByLabelText('Bezeichnung'), { target: { value: 'Crew Süd-West' } })
      fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))

      await waitFor(() => expect(screen.queryByLabelText('Bezeichnung')).toBeNull())
      expect(fakeApi.bodies('PUT', '/api/admin/access-passwords/2')).toEqual([{ label: 'Crew Süd-West' }])
    })

    it('deletes a password after confirming', async () => {
      fakeApi.on('DELETE', '/api/admin/access-passwords/2', undefined)
      const confirm = vi.fn().mockReturnValue(true)
      vi.stubGlobal('confirm', confirm)
      setup()

      await screen.findByText('Crew Süd')
      fireEvent.click(within(passwordItem('Crew Süd')).getByRole('button', { name: 'Löschen' }))

      expect(confirm).toHaveBeenCalledWith('Passwort „Crew Süd“ löschen? 1 Gerät angemeldet, sie werden abgemeldet.')
      await waitFor(() => expect(fakeApi.calls('DELETE', '/api/admin/access-passwords/2')).toHaveLength(1))
    })
  })
})
