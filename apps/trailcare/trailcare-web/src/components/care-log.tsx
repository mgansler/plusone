import { useQueryClient } from '@tanstack/react-query'
import type { FormEvent } from 'react'
import { useState } from 'react'

import type {
  CareEntryDto,
  CareType,
  TrailCondition,
  TrailReportDto,
  UpdateTrailReportDtoWorkTypesItem,
} from '@plusone/trailcare-api-client'
import {
  deleteCareEntry,
  deleteTrailReport,
  useUpdateCareEntry,
  useUpdateTrailReport,
} from '@plusone/trailcare-api-client'

import { errorMessage } from '../lib/api-error'
import {
  CARE_TYPE_LABEL,
  CARE_TYPES,
  TRAIL_CONDITIONS,
  TRAIL_CONDITION_LABEL,
  TRAIL_REPORT_WORK_TYPES,
} from '../lib/care-types'
import { formatDate, performedAtForDay, toDayKey } from '../lib/format'
import { useSession } from '../lib/session'

import { useUndo } from './undo-toast'

type CareLogTimelineItem =
  | { kind: 'care'; id: number; performedAt: string; createdAt: string; entry: CareEntryDto }
  | { kind: 'report'; id: number; performedAt: string; createdAt: string; report: TrailReportDto }

export function CareLog({ entries, reports = [] }: { entries: Array<CareEntryDto>; reports?: Array<TrailReportDto> }) {
  const items: Array<CareLogTimelineItem> = [
    ...entries.map((entry) => ({
      kind: 'care' as const,
      id: entry.id,
      performedAt: entry.performedAt,
      createdAt: entry.createdAt,
      entry,
    })),
    ...reports.map((report) => ({
      kind: 'report' as const,
      id: report.id,
      performedAt: report.performedAt,
      createdAt: report.createdAt,
      report,
    })),
  ].sort(
    (left, right) =>
      Date.parse(right.performedAt) - Date.parse(left.performedAt) ||
      Date.parse(right.createdAt) - Date.parse(left.createdAt) ||
      right.id - left.id,
  )

  if (items.length === 0) {
    return <p className="hint">Noch keine Einträge. Trag ein, was du am Trail gemacht hast.</p>
  }

  return (
    <ol className="care-log">
      {items.map((item) =>
        item.kind === 'report' ? (
          <TrailReportLogItem key={`report-${item.id}`} report={item.report} />
        ) : (
          <CareLogItem key={`care-${item.id}`} entry={item.entry} />
        ),
      )}
    </ol>
  )
}

function TrailReportLogItem({ report }: { report: TrailReportDto }) {
  const { isAdmin } = useSession()
  const [isEditing, setIsEditing] = useState(false)

  if (isEditing) {
    return (
      <li className="care-log-item care-log-report" data-condition={report.condition}>
        <TrailReportEditor report={report} onDone={() => setIsEditing(false)} />
      </li>
    )
  }

  return (
    <li className="care-log-item care-log-report" data-condition={report.condition}>
      <div className="care-log-head">
        <span className="care-log-type">Kontrolle · {TRAIL_CONDITION_LABEL[report.condition]}</span>
        <time dateTime={report.performedAt}>{formatDate(report.performedAt)}</time>
      </div>
      {report.workEntries.length > 0 && (
        <p className="care-log-work">
          Gemacht: {report.workEntries.map((entry) => CARE_TYPE_LABEL[entry.type]).join(', ')}
        </p>
      )}
      {report.comment && <p className="care-log-comment">{report.comment}</p>}
      {report.performedBy && <p className="care-log-by">{report.performedBy}</p>}
      {isAdmin && (
        <button className="text-button" type="button" onClick={() => setIsEditing(true)}>
          Bearbeiten
        </button>
      )}
    </li>
  )
}

function TrailReportEditor({ report, onDone }: { report: TrailReportDto; onDone: () => void }) {
  const queryClient = useQueryClient()
  const { notifyError } = useUndo()
  const today = toDayKey(new Date())
  const originalDay = toDayKey(new Date(report.performedAt))
  const [condition, setCondition] = useState<TrailCondition>(report.condition)
  const [workTypes, setWorkTypes] = useState<Array<UpdateTrailReportDtoWorkTypesItem>>(() =>
    report.workEntries.map((entry) => entry.type as unknown as UpdateTrailReportDtoWorkTypesItem),
  )
  const [day, setDay] = useState(originalDay)
  const [performedBy, setPerformedBy] = useState(report.performedBy ?? '')
  const [comment, setComment] = useState(report.comment ?? '')

  const refresh = async () => {
    await queryClient.invalidateQueries()
    onDone()
  }

  const { mutate, isPending } = useUpdateTrailReport({
    mutation: { onSuccess: refresh, onError: (error) => notifyError(errorMessage(error)) },
  })

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    mutate({
      trailId: report.trailId,
      reportId: report.id,
      data: {
        condition,
        workTypes,
        performedAt: day !== originalDay ? (performedAtForDay(day) ?? new Date().toISOString()) : undefined,
        performedBy,
        comment,
      },
    })
  }

  const onDelete = async () => {
    if (!window.confirm(`Kontrollmeldung vom ${formatDate(report.performedAt)} löschen?`)) {
      return
    }
    try {
      await deleteTrailReport(report.trailId, report.id)
      await refresh()
    } catch (error) {
      notifyError(errorMessage(error))
    }
  }

  return (
    <form className="care-form care-form-compact" onSubmit={onSubmit}>
      <fieldset className="chips">
        <legend>Zustand</legend>
        {TRAIL_CONDITIONS.map((trailCondition) => (
          <label key={trailCondition} className="chip" data-condition={trailCondition}>
            <input
              type="radio"
              name={`trail-condition-${report.id}`}
              value={trailCondition}
              checked={condition === trailCondition}
              onChange={() => setCondition(trailCondition)}
            />
            <span>{TRAIL_CONDITION_LABEL[trailCondition]}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="chips">
        <legend>Arbeiten</legend>
        {TRAIL_REPORT_WORK_TYPES.map(({ type, label }) => {
          const updateType = type as unknown as UpdateTrailReportDtoWorkTypesItem
          return (
            <label key={type} className="chip">
              <input
                type="checkbox"
                checked={workTypes.includes(updateType)}
                onChange={(event) =>
                  setWorkTypes((current) =>
                    event.target.checked
                      ? [...current, updateType]
                      : current.filter((workType) => workType !== updateType),
                  )
                }
              />
              <span>{label}</span>
            </label>
          )
        })}
      </fieldset>
      <div className="field-row">
        <label className="field">
          <span>Datum</span>
          <input type="date" value={day} max={today} onChange={(event) => setDay(event.target.value || day)} />
        </label>
        <label className="field">
          <span>Name</span>
          <input
            type="text"
            value={performedBy}
            maxLength={100}
            onChange={(event) => setPerformedBy(event.target.value)}
          />
        </label>
      </div>
      <label className="field">
        <span>Kommentar</span>
        <textarea rows={2} value={comment} maxLength={1000} onChange={(event) => setComment(event.target.value)} />
      </label>
      <div className="button-row">
        <button className="button button-primary" type="submit" disabled={isPending}>
          Speichern
        </button>
        <button className="button" type="button" onClick={onDone}>
          Abbrechen
        </button>
        <button className="button button-danger" type="button" onClick={onDelete}>
          Löschen
        </button>
      </div>
    </form>
  )
}

function CareLogItem({ entry }: { entry: CareEntryDto }) {
  const { isAdmin } = useSession()
  const [isEditing, setIsEditing] = useState(false)

  if (isEditing) {
    return (
      <li className="care-log-item" data-type={entry.type}>
        <CareEntryEditor entry={entry} onDone={() => setIsEditing(false)} />
      </li>
    )
  }

  return (
    <li className="care-log-item" data-type={entry.type}>
      <div className="care-log-head">
        <span className="care-log-type">{CARE_TYPE_LABEL[entry.type]}</span>
        <time dateTime={entry.performedAt}>{formatDate(entry.performedAt)}</time>
      </div>
      {entry.comment && <p className="care-log-comment">{entry.comment}</p>}
      {entry.performedBy && <p className="care-log-by">{entry.performedBy}</p>}
      {isAdmin && (
        <button className="text-button" onClick={() => setIsEditing(true)}>
          Bearbeiten
        </button>
      )}
    </li>
  )
}

function CareEntryEditor({ entry, onDone }: { entry: CareEntryDto; onDone: () => void }) {
  const queryClient = useQueryClient()
  const { notifyError } = useUndo()
  const today = toDayKey(new Date())
  const [type, setType] = useState(entry.type)
  const [day, setDay] = useState(toDayKey(new Date(entry.performedAt)))
  const [performedBy, setPerformedBy] = useState(entry.performedBy ?? '')
  const [comment, setComment] = useState(entry.comment ?? '')

  const refresh = async () => {
    await queryClient.invalidateQueries()
    onDone()
  }

  const { mutate, isPending } = useUpdateCareEntry({
    mutation: { onSuccess: refresh, onError: (error) => notifyError(errorMessage(error)) },
  })

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    const dayChanged = day !== toDayKey(new Date(entry.performedAt))
    mutate({
      entryId: entry.id,
      data: {
        type,
        performedAt: dayChanged ? (performedAtForDay(day) ?? new Date().toISOString()) : undefined,
        performedBy,
        comment,
      },
    })
  }

  const onDelete = async () => {
    if (!window.confirm(`Eintrag „${CARE_TYPE_LABEL[entry.type]}“ vom ${formatDate(entry.performedAt)} löschen?`)) {
      return
    }
    try {
      await deleteCareEntry(entry.id)
      await refresh()
    } catch (error) {
      notifyError(errorMessage(error))
    }
  }

  return (
    <form className="care-form care-form-compact" onSubmit={onSubmit}>
      <div className="field-row">
        <label className="field">
          <span>Art</span>
          <select value={type} onChange={(event) => setType(event.target.value as CareType)}>
            {CARE_TYPES.map((careType) => (
              <option key={careType} value={careType}>
                {CARE_TYPE_LABEL[careType]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Datum</span>
          <input type="date" value={day} max={today} onChange={(event) => setDay(event.target.value || day)} />
        </label>
      </div>
      <label className="field">
        <span>Name</span>
        <input
          type="text"
          value={performedBy}
          maxLength={100}
          onChange={(event) => setPerformedBy(event.target.value)}
        />
      </label>
      <label className="field">
        <span>Kommentar</span>
        <textarea rows={2} value={comment} maxLength={1000} onChange={(event) => setComment(event.target.value)} />
      </label>
      <div className="button-row">
        <button className="button button-primary" type="submit" disabled={isPending}>
          Speichern
        </button>
        <button className="button" type="button" onClick={onDone}>
          Abbrechen
        </button>
        <button className="button button-danger" type="button" onClick={onDelete}>
          Löschen
        </button>
      </div>
    </form>
  )
}
