import { Link } from '@tanstack/react-router'

import { SweepStatus, type TrailDto } from '@plusone/trailcare-api-client'

import { CARE_TYPE_LABEL } from '../lib/care-types'
import { relativeDay, sweptLabelFromDate } from '../lib/format'
import { useRecordCare } from '../lib/use-record-care'

import { Blaze } from './blaze'
import { BroomIcon, CheckIcon, StarIcon } from './icons'
import { TrailReportQuickActions } from './trail-report-quick-actions'

type TrailRowProps = { trail: TrailDto; matchedAlias?: string; isFavorite: boolean; onToggleFavorite: () => void }

export function TrailRow({ trail, matchedAlias, isFavorite, onToggleFavorite }: TrailRowProps) {
  const { sweepNow, isPending, isSuccess, reset } = useRecordCare(trail.id, trail.name, () =>
    window.setTimeout(reset, 1_500),
  )
  const last = trail.lastCareEntry
  const lastControlAt = trail.lastControlAt
  const showControlReport = lastControlAt !== undefined
  const showLast = !showControlReport && last && last.type !== 'SWEPT'
  // Kept to a single line each, the full text is in the care log
  const comment = last?.comment && (
    <span className="trail-row-comment" title={last.comment}>
      {' · '}
      {last.comment}
    </span>
  )
  const warningText = trail.activeObstacleReportComment || 'Hindernis im Trail'
  const warningDate = trail.activeObstacleReportPerformedAt
    ? `${capitalize(relativeDay(trail.activeObstacleReportPerformedAt))}: `
    : ''
  const obstacleWarning = trail.hasActiveObstacle &&
    trail.sweepStatus === SweepStatus.RED &&
    trail.activeObstacleReportComment !== undefined && (
      <span className="trail-row-obstacle-warning" title={`${warningDate}${warningText}`}>
        {warningDate}
        {warningText}
      </span>
    )

  return (
    <div className="trail-row" data-status={trail.sweepStatus} data-just-swept={isSuccess || undefined}>
      <Blaze status={trail.sweepStatus} value={trail.daysSinceSwept ?? '–'} warning={trail.hasActiveObstacle} />
      <div className="trail-row-content">
        <div className="trail-row-heading">
          <button
            type="button"
            className="favorite-button"
            aria-label={`${trail.name} ${isFavorite ? 'aus Favoriten entfernen' : 'als Favorit markieren'}`}
            aria-pressed={isFavorite}
            onClick={onToggleFavorite}
          >
            <StarIcon className="favorite-icon" filled={isFavorite} />
          </button>
          <Link to="/trails/$trailId" params={{ trailId: String(trail.id) }} className="trail-row-link">
            <span className="trail-row-name">{trail.name}</span>
          </Link>
        </div>
        <span className="trail-row-text">
          {matchedAlias && <span className="trail-row-alias">auch „{matchedAlias}“</span>}
          <span className="trail-row-meta">
            {sweptLabelFromDate(trail.lastSweptAt)}
            {!showLast && !showControlReport && comment}
          </span>
          {lastControlAt && (
            <span className="trail-row-last" data-type="INSPECTION">
              {capitalize(relativeDay(lastControlAt))}: Kontrolliert
            </span>
          )}
          {showLast && (
            <span className="trail-row-last" data-type={last.type}>
              {capitalize(relativeDay(last.performedAt))}: {CARE_TYPE_LABEL[last.type]}
              {comment}
            </span>
          )}
          {obstacleWarning}
        </span>
      </div>
      <div className="trail-row-actions">
        <TrailReportQuickActions trailId={trail.id} trailName={trail.name} compact />
        <button
          type="button"
          className="sweep-button"
          onClick={sweepNow}
          disabled={isPending}
          aria-label={`${trail.name} jetzt als gefegt eintragen`}
        >
          {isSuccess ? <CheckIcon className="sweep-icon" /> : <BroomIcon className="sweep-icon" />}
        </button>
      </div>
    </div>
  )
}

function capitalize(text: string) {
  return text.charAt(0).toLocaleUpperCase('de') + text.slice(1)
}
