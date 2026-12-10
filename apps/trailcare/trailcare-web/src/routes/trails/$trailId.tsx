import { createFileRoute, Link, useRouter } from '@tanstack/react-router'

import { useGetCareEntries, useGetTrail, useGetTrailReports } from '@plusone/trailcare-api-client'

import { AppHeader } from '../../components/app-header'
import { Blaze } from '../../components/blaze'
import { CareEntryForm } from '../../components/care-entry-form'
import { CareLog } from '../../components/care-log'
import { CareNeedChecklist } from '../../components/care-need-checklist'
import { BackIcon, BroomIcon, StarIcon } from '../../components/icons'
import { TrailReportQuickActions } from '../../components/trail-report-quick-actions'
import { errorMessage } from '../../lib/api-error'
import { sweptLabelFromDate } from '../../lib/format'
import { useSession } from '../../lib/session'
import { useFavoriteTrails } from '../../lib/use-favorite-trails'
import { useRecordCare } from '../../lib/use-record-care'

export const Route = createFileRoute('/trails/$trailId')({
  component: TrailPage,
})

function TrailPage() {
  const trailId = Number(Route.useParams().trailId)
  const { isAdmin, isCareTeamOrAdmin } = useSession()
  const router = useRouter()
  const favorites = useFavoriteTrails('trailcare-favorite-trails')
  const { data: trail, error } = useGetTrail(trailId)
  const { data: entries } = useGetCareEntries(trailId)
  const { data: reports, error: reportsError } = useGetTrailReports(trailId)
  const { sweepNow, isPending } = useRecordCare(trailId, trail?.name ?? '')

  const back = (
    <button type="button" className="back-link" aria-label="Zurück zur Übersicht" onClick={() => router.history.back()}>
      <BackIcon className="back-icon" />
    </button>
  )

  return (
    <div className="page">
      <AppHeader back={back} title={trail?.trailAreaName ?? ''} />
      <main className="content">
        {!!error && <p className="form-error">{errorMessage(error, 'Diesen Trail gibt es nicht (mehr).')}</p>}
        {!!reportsError && (
          <p className="form-error">
            {errorMessage(reportsError, 'Die Kontrollhistorie konnte nicht geladen werden.')}
          </p>
        )}
        {trail && (
          <>
            <section className="trail-hero" data-status={trail.sweepStatus}>
              <Blaze
                status={trail.sweepStatus}
                value={trail.daysSinceSwept ?? '–'}
                warning={trail.hasActiveObstacle}
                size="large"
              />
              <div className="trail-hero-text">
                <div className="trail-hero-heading">
                  <h1>{trail.name}</h1>
                  <button
                    type="button"
                    className="favorite-button trail-hero-favorite-button"
                    aria-label={`${trail.name} ${favorites.isFavorite(trail.id) ? 'aus Favoriten entfernen' : 'als Favorit markieren'}`}
                    aria-pressed={favorites.isFavorite(trail.id)}
                    onClick={() => favorites.toggle(trail.id)}
                  >
                    <StarIcon className="favorite-icon" filled={favorites.isFavorite(trail.id)} />
                  </button>
                </div>
                {trail.aliases.length > 0 && <p className="trail-aliases">auch {trail.aliases.join(', ')}</p>}
                <p className="trail-hero-status">{sweptLabelFromDate(trail.lastSweptAt)}</p>
                <p className="hint">
                  Grün bis {days(trail.sweepGreenMaxDays)}, gelb bis {days(trail.sweepYellowMaxDays)} nach dem Fegen
                </p>
                {isAdmin && (
                  <Link to="/admin/trails/$trailId" params={{ trailId: String(trail.id) }} className="text-link">
                    Trail bearbeiten
                  </Link>
                )}
              </div>
            </section>

            <section className="trail-report-panel" aria-labelledby="trail-report-title">
              <h2 className="section-title" id="trail-report-title">
                Kontrollzustand melden
              </h2>
              <TrailReportQuickActions trailId={trail.id} trailName={trail.name} />
            </section>

            <button className="button button-sweep" onClick={sweepNow} disabled={isPending}>
              <BroomIcon className="sweep-icon" />
              Heute gefegt
            </button>

            <details className="panel">
              <summary>Kontrollmeldung mit Arbeit oder weiteren Angaben</summary>
              <CareEntryForm trailId={trail.id} trailName={trail.name} />
            </details>

            <section>
              <h2 className="section-title">Pflegelog</h2>
              {entries && reports && <CareLog entries={entries} reports={reports} />}
            </section>

            {isCareTeamOrAdmin && <CareNeedChecklist trailId={trail.id} />}
          </>
        )}
      </main>
    </div>
  )
}

function days(count: number) {
  return count === 1 ? '1 Tag' : `${count} Tage`
}
