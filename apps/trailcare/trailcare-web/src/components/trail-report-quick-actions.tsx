import { useEffect, useRef, useState } from 'react'

import { TRAIL_CONDITIONS, TRAIL_CONDITION_LABEL } from '../lib/care-types'
import { useRecordTrailReport } from '../lib/use-record-trail-report'

type TrailReportQuickActionsProps = { trailId: number; trailName: string; compact?: boolean }

export function TrailReportQuickActions({ trailId, trailName, compact = false }: TrailReportQuickActionsProps) {
  const menu = useRef<HTMLDetailsElement>(null)
  const [isOpen, setIsOpen] = useState(false)
  const { report, isPending } = useRecordTrailReport(trailId, trailName)

  useEffect(() => {
    if (!isOpen) return

    const handleClickAway = (event: MouseEvent) => {
      if (event.target instanceof Node && menu.current && !menu.current.contains(event.target)) {
        menu.current.open = false
      }
    }

    document.addEventListener('click', handleClickAway)
    return () => document.removeEventListener('click', handleClickAway)
  }, [isOpen])

  const actions = (
    <div className="trail-report-quick-actions" role="group" aria-label={`${trailName}: Zustand melden`}>
      {TRAIL_CONDITIONS.map((condition) => {
        const label = TRAIL_CONDITION_LABEL[condition]
        return (
          <button
            key={condition}
            type="button"
            className="trail-report-option"
            aria-label={`${trailName}: ${label} melden`}
            onClick={() => {
              report({ condition })
              if (menu.current) menu.current.open = false
            }}
            disabled={isPending}
          >
            {label}
          </button>
        )
      })}
    </div>
  )

  if (!compact) return actions

  return (
    <details className="trail-report-menu" ref={menu} onToggle={(event) => setIsOpen(event.currentTarget.open)}>
      <summary className="trail-report-menu-trigger" aria-label={`${trailName}: Zustand melden`}>
        Melden
      </summary>
      {actions}
    </details>
  )
}
