import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'

import type { TrailAreaDto, TrailDto } from '@plusone/trailcare-api-client'
import { SweepStatus, useGetTrailAreas } from '@plusone/trailcare-api-client'

import { AppHeader } from '../components/app-header'
import { AreaSorter } from '../components/area-sorter'
import { AreaToggle } from '../components/area-toggle'
import { CareNeedPreview } from '../components/care-need-preview'
import { SearchField } from '../components/search-field'
import { TrailRow } from '../components/trail-row'
import { errorMessage } from '../lib/api-error'
import { useAreaOrder } from '../lib/area-order'
import { trailCount } from '../lib/format'
import { filterTrailAreas } from '../lib/search'
import { useSession } from '../lib/session'
import { useCollapsedAreas } from '../lib/use-collapsed-areas'
import { useFavoriteTrails } from '../lib/use-favorite-trails'

const FAVORITES_AREA_ID = -1

export const Route = createFileRoute('/')({
  component: HomePage,
})

/** What a collapsed area hides: how many trails and how many need sweeping */
function collapsedSummary(trails: Array<TrailDto>): string {
  const red = trails.filter((trail) => trail.sweepStatus === SweepStatus.RED).length
  return red > 0 ? `${trailCount(trails.length)} · ${red}× fegen nötig` : trailCount(trails.length)
}

function HomePage() {
  const { isAdmin, isCareTeamOrAdmin } = useSession()
  const { data: areas, isLoading, error } = useGetTrailAreas({ query: { refetchInterval: 60_000 } })
  const [query, setQuery] = useState('')
  const [careNeedsOnly, setCareNeedsOnly] = useState(false)
  const [isSorting, setIsSorting] = useState(false)
  const areaOrder = useAreaOrder('trailcare-area-order')
  const sortedAreas = useMemo(() => areaOrder.sort(areas ?? []), [areaOrder, areas])
  const favorites = useFavoriteTrails('trailcare-favorite-trails')
  const displayAreas = useMemo(() => {
    const favoriteTrails = sortedAreas
      .flatMap((area) => area.trails.filter((trail) => favorites.favoriteIds.has(trail.id)))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    const favoriteArea: TrailAreaDto | undefined = favoriteTrails.length
      ? { id: FAVORITES_AREA_ID, name: 'Favoriten', trails: favoriteTrails }
      : undefined
    return favoriteArea ? [favoriteArea, ...sortedAreas] : sortedAreas
  }, [sortedAreas, favorites.favoriteIds])
  const result = useMemo(
    () => filterTrailAreas(displayAreas, { query, careNeedsOnly }),
    [displayAreas, query, careNeedsOnly],
  )
  const { isCollapsed, toggle } = useCollapsedAreas('trailcare-collapsed-areas')
  const isSearching = query.trim().length > 0
  const canSort = sortedAreas.length > 1 && !isSearching

  return (
    <div className="page">
      <AppHeader />
      <main className="content">
        <SearchField value={query} onChange={setQuery} placeholder="Trail suchen" label="Trail nach Name suchen" />

        {isCareTeamOrAdmin && (
          <div className="list-tools">
            <label className="toggle-label">
              <input type="checkbox" checked={careNeedsOnly} onChange={(e) => setCareNeedsOnly(e.target.checked)} />
              Nur pflegebedürftig
            </label>
          </div>
        )}

        {canSort && (
          <div className="list-tools">
            {isSorting && areaOrder.isCustom && (
              <button className="text-button" onClick={areaOrder.reset}>
                Alphabetisch
              </button>
            )}
            <button className="text-button" onClick={() => setIsSorting((current) => !current)}>
              {isSorting ? 'Fertig' : 'Gebiete sortieren'}
            </button>
          </div>
        )}

        {isLoading && <p className="hint">Trails werden geladen …</p>}
        {!!error && <p className="form-error">{errorMessage(error)}</p>}

        {areas && areas.length === 0 && (
          <div className="empty">
            <p>Es gibt noch keine Trails.</p>
            <p className="hint">
              {isAdmin
                ? 'Leg in der Verwaltung ein Trailgebiet mit Trails an.'
                : 'Ein Admin muss zuerst Trails anlegen.'}
            </p>
          </div>
        )}

        {areas && areas.length > 0 && result.areas.length === 0 && (
          <p className="hint">Kein Trail heißt „{query.trim()}“. Probier einen anderen Namen.</p>
        )}

        {canSort && isSorting && (
          <AreaSorter
            names={sortedAreas}
            onMove={(areaId, direction) => areaOrder.move(sortedAreas, areaId, direction)}
          />
        )}

        {!(canSort && isSorting) &&
          result.areas.map((area) => {
            // Search results are never hidden in a collapsed area
            const expanded = isSearching || !isCollapsed(area.id)
            const panelId = area.id === FAVORITES_AREA_ID ? 'favorites-trails' : `area-${area.id}-trails`
            return (
              <section key={area.id} className="area">
                <AreaToggle
                  name={area.name}
                  expanded={expanded}
                  controls={panelId}
                  onToggle={() => toggle(area.id)}
                  summary={collapsedSummary(area.trails)}
                  disabled={isSearching}
                />
                <div id={panelId}>
                  {!expanded ? null : area.trails.length === 0 ? (
                    <p className="hint">Noch keine Trails in diesem Gebiet.</p>
                  ) : (
                    <ul className="trail-list">
                      {area.trails.map((trail) => (
                        <li key={trail.id}>
                          <TrailRow
                            trail={trail}
                            matchedAlias={result.matches.get(trail.id)?.matchedAlias}
                            isFavorite={favorites.isFavorite(trail.id)}
                            onToggleFavorite={() => favorites.toggle(trail.id)}
                          />
                          {trail.careNeeds && trail.careNeeds.length > 0 && (
                            <CareNeedPreview careNeeds={trail.careNeeds} />
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            )
          })}
      </main>
    </div>
  )
}
