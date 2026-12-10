import type { FormEvent } from 'react'
import { useState } from 'react'

import { TrailCondition } from '@plusone/trailcare-api-client'
import type { CreateTrailReportDtoWorkTypesItem } from '@plusone/trailcare-api-client'

import {
  TRAIL_CONDITIONS,
  TRAIL_CONDITION_DESCRIPTION,
  TRAIL_CONDITION_LABEL,
  TRAIL_REPORT_WORK_TYPES,
} from '../lib/care-types'
import { performedAtForDay, toDayKey } from '../lib/format'
import { useRecordTrailReport } from '../lib/use-record-trail-report'

const NAME_KEY = 'trailcare-name'

function readName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? ''
  } catch {
    return ''
  }
}

function storeName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name)
  } catch {
    // localStorage unavailable, the name is just not remembered
  }
}

export function CareEntryForm({ trailId, trailName }: { trailId: number; trailName: string }) {
  const today = toDayKey(new Date())
  const [condition, setCondition] = useState<TrailCondition>(TrailCondition.CLEAR)
  const [workTypes, setWorkTypes] = useState<Array<CreateTrailReportDtoWorkTypesItem>>([])
  const [day, setDay] = useState('')
  const [performedBy, setPerformedBy] = useState(readName)
  const [comment, setComment] = useState('')

  const { report, isPending } = useRecordTrailReport(trailId, trailName, () => {
    setCondition(TrailCondition.CLEAR)
    setWorkTypes([])
    setComment('')
    setDay('')
  })

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    storeName(performedBy.trim())
    report({
      condition,
      ...(workTypes.length ? { workTypes } : {}),
      performedAt: day ? performedAtForDay(day) : undefined,
      performedBy: performedBy.trim() || undefined,
      comment: comment.trim() || undefined,
    })
  }

  return (
    <form className="care-form" onSubmit={onSubmit}>
      <fieldset className="chips">
        <legend>Was wurde festgestellt?</legend>
        {TRAIL_CONDITIONS.map((trailCondition) => (
          <label key={trailCondition} className="chip" data-condition={trailCondition}>
            <input
              type="radio"
              name="trail-condition"
              value={trailCondition}
              checked={condition === trailCondition}
              onChange={() => setCondition(trailCondition)}
            />
            <span>{TRAIL_CONDITION_LABEL[trailCondition]}</span>
          </label>
        ))}
      </fieldset>
      <p className="hint" aria-live="polite">
        {TRAIL_CONDITION_DESCRIPTION[condition]}
      </p>

      <fieldset className="chips">
        <legend>Was wurde gemacht? (optional)</legend>
        {TRAIL_REPORT_WORK_TYPES.map(({ type, label }) => (
          <label key={type} className="chip">
            <input
              type="checkbox"
              name="work-types"
              value={type}
              checked={workTypes.includes(type)}
              onChange={(event) =>
                setWorkTypes((current) =>
                  event.target.checked ? [...current, type] : current.filter((workType) => workType !== type),
                )
              }
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>

      <div className="trail-report-extra-fields-content">
        <div className="field-row">
          <label className="field">
            <span>Datum (optional)</span>
            <input type="date" value={day} max={today} onChange={(event) => setDay(event.target.value)} />
          </label>
          <label className="field">
            <span>Dein Name (optional)</span>
            <input
              type="text"
              autoComplete="given-name"
              value={performedBy}
              maxLength={100}
              onChange={(event) => setPerformedBy(event.target.value)}
            />
          </label>
        </div>
        <label className="field">
          <span>Kommentar (optional)</span>
          <textarea
            rows={2}
            value={comment}
            maxLength={1000}
            placeholder={
              condition === TrailCondition.DANGEROUS_OBSTRUCTION
                ? 'Wo ist die Gefahr? Ist die Passage blockiert?'
                : condition === TrailCondition.PASSABLE_OBSTRUCTION
                  ? 'Wo ist das Hindernis? Wie kann man vorbeifahren?'
                  : undefined
            }
            onChange={(event) => setComment(event.target.value)}
          />
        </label>
      </div>

      <button className="button button-primary" type="submit" disabled={isPending}>
        Kontrollmeldung speichern
      </button>
    </form>
  )
}
