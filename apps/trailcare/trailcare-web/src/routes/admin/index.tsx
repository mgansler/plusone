import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useMemo, useState } from 'react'

import { useGetTrailAreas } from '@plusone/trailcare-api-client'

import { AdminSection } from '../../admin/admin-section'
import { ActivityLogAdmin } from '../../admin/activity-log-admin'
import { AccessPasswordAdmin } from '../../admin/access-password-admin'
import { BackupAdmin } from '../../admin/backup-admin'
import { CareNeedCategoryAdmin } from '../../admin/care-need-category-admin'
import { SweepSettingsAdmin } from '../../admin/sweep-settings-admin'
import { CreateTrailAreaForm, TrailAreaAdmin } from '../../admin/trail-area-admin'
import { AppHeader } from '../../components/app-header'
import { BackIcon } from '../../components/icons'
import { SearchField } from '../../components/search-field'
import { filterTrailAreas } from '../../lib/search'
import { useCollapsedAreas } from '../../lib/use-collapsed-areas'

export const Route = createFileRoute('/admin/')({
  component: AdminPage,
})

function AdminPage() {
  const { data: areas } = useGetTrailAreas()
  const [query, setQuery] = useState('')
  const result = useMemo(() => filterTrailAreas(areas ?? [], { query }), [areas, query])
  const { isCollapsed: isAreaCollapsed, toggle: toggleArea } = useCollapsedAreas('trailcare-admin-collapsed-areas')
  const { isCollapsed: isSectionCollapsed, toggle: toggleSection } = useCollapsedAreas(
    'trailcare-admin-collapsed-sections',
  )
  const isSearching = query.trim().length > 0
  const router = useRouter()

  const back = (
    <button type="button" className="back-link" aria-label="Zurück zur Übersicht" onClick={() => router.history.back()}>
      <BackIcon className="back-icon" />
    </button>
  )

  return (
    <div className="page">
      <AppHeader back={back} title="Verwaltung" />
      <main className="content admin-content">
        <AdminSection
          id="activity-log"
          title="Letzte Aktivitäten"
          expanded={!isSectionCollapsed('activity-log')}
          onToggle={() => toggleSection('activity-log')}
        >
          <ActivityLogAdmin />
        </AdminSection>

        <AdminSection
          id="trail-areas"
          title="Trailgebiete und Trails"
          expanded={!isSectionCollapsed('trail-areas')}
          onToggle={() => toggleSection('trail-areas')}
        >
          {areas && areas.length > 0 && (
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Gebiet oder Trail suchen"
              label="Gebiete und Trails durchsuchen"
            />
          )}
          {isSearching && result.areas.length === 0 && (
            <p className="hint">Kein Gebiet und kein Trail heißt „{query.trim()}“.</p>
          )}
          {result.areas.map((visible) => {
            // The filtered area only holds the matching trails, editing works on the full area
            const area = areas?.find((candidate) => candidate.id === visible.id) ?? visible
            return (
              <TrailAreaAdmin
                key={area.id}
                area={area}
                visibleTrails={visible.trails}
                expanded={isSearching || !isAreaCollapsed(area.id)}
                onToggle={isSearching ? undefined : () => toggleArea(area.id)}
              />
            )
          })}
          {!isSearching && <CreateTrailAreaForm />}
        </AdminSection>

        <AdminSection
          id="sweep-settings"
          title="Ampel für alle Trails"
          expanded={!isSectionCollapsed('sweep-settings')}
          onToggle={() => toggleSection('sweep-settings')}
        >
          <SweepSettingsAdmin />
        </AdminSection>

        <AdminSection
          id="access-passwords"
          title="Zugangspasswörter"
          expanded={!isSectionCollapsed('access-passwords')}
          onToggle={() => toggleSection('access-passwords')}
        >
          <AccessPasswordAdmin />
        </AdminSection>

        <AdminSection
          id="care-need-categories"
          title="Pflegebedarf-Kategorien"
          expanded={!isSectionCollapsed('care-need-categories')}
          onToggle={() => toggleSection('care-need-categories')}
        >
          <CareNeedCategoryAdmin />
        </AdminSection>

        <AdminSection
          id="database-backups"
          title="Datenbank-Backups"
          expanded={!isSectionCollapsed('database-backups')}
          onToggle={() => toggleSection('database-backups')}
        >
          <BackupAdmin />
        </AdminSection>
      </main>
    </div>
  )
}
