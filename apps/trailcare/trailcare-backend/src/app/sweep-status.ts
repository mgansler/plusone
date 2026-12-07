export const TIME_ZONE = 'Europe/Berlin'

export const SweepStatus = {
  GREEN: 'GREEN',
  YELLOW: 'YELLOW',
  RED: 'RED',
} as const
export type SweepStatus = (typeof SweepStatus)[keyof typeof SweepStatus]

export type SweepThresholds = {
  sweepGreenMaxDays: number
  sweepYellowMaxDays: number
}

export type SweepPauseInterval = {
  startedAt: Date
  endedAt: Date | null
}

/** Used until an admin saves their own thresholds */
export const DEFAULT_SWEEP_THRESHOLDS: SweepThresholds = { sweepGreenMaxDays: 2, sweepYellowMaxDays: 4 }

const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Calendar days between both dates in the trail's time zone (today = 0, yesterday = 1, …) */
export function calendarDaysBetween(earlier: Date, later: Date): number {
  const toUtcDay = (date: Date) => {
    const [year, month, day] = dayFormat.format(date).split('-').map(Number)
    return Date.UTC(year, month - 1, day)
  }
  return Math.round((toUtcDay(later) - toUtcDay(earlier)) / (24 * 60 * 60 * 1000))
}

/**
 * Traffic light for a trail based on its last sweep.
 * Kept as a pure function so seasonal thresholds can be plugged in later.
 */
export function computeSweepStatus(
  lastSweptAt: Date | null | undefined,
  thresholds: SweepThresholds,
  now: Date = new Date(),
): { status: SweepStatus; daysSinceSwept?: number } {
  if (!lastSweptAt) {
    return { status: SweepStatus.RED }
  }

  const daysSinceSwept = Math.max(0, calendarDaysBetween(lastSweptAt, now))
  if (daysSinceSwept <= thresholds.sweepGreenMaxDays) {
    return { status: SweepStatus.GREEN, daysSinceSwept }
  }
  if (daysSinceSwept <= thresholds.sweepYellowMaxDays) {
    return { status: SweepStatus.YELLOW, daysSinceSwept }
  }
  return { status: SweepStatus.RED, daysSinceSwept }
}

/** Traffic light including the latest inspection, unresolved trail obstacles, and global pauses */
export function computeTrailStatus(
  lastSweptAt: Date | null | undefined,
  statusResetAt: Date | null | undefined,
  activeIssueStatus: Exclude<SweepStatus, typeof SweepStatus.GREEN> | undefined,
  thresholds: SweepThresholds,
  pauses: Array<SweepPauseInterval>,
  now: Date = new Date(),
): { status: SweepStatus; daysSinceSwept?: number } {
  const statusReference = statusResetAt ?? lastSweptAt
  const effectiveNow = statusReference ? nowWithoutPausedTime(statusReference, now, pauses) : now
  const timeStatus = computeSweepStatus(statusReference, thresholds, effectiveNow).status
  const status =
    activeIssueStatus && statusPriority(activeIssueStatus) > statusPriority(timeStatus) ? activeIssueStatus : timeStatus
  const daysSinceSwept = statusReference ? Math.max(0, calendarDaysBetween(statusReference, now)) : undefined

  return { status, daysSinceSwept }
}

function nowWithoutPausedTime(reference: Date, now: Date, pauses: Array<SweepPauseInterval>): Date {
  const referenceTime = reference.getTime()
  const nowTime = now.getTime()
  const pausedMilliseconds = pauses.reduce((total, pause) => {
    const start = Math.max(referenceTime, pause.startedAt.getTime())
    const end = Math.min(nowTime, pause.endedAt?.getTime() ?? nowTime)
    return total + Math.max(0, end - start)
  }, 0)

  return new Date(nowTime - pausedMilliseconds)
}

function statusPriority(status: SweepStatus): number {
  switch (status) {
    case SweepStatus.GREEN:
      return 0
    case SweepStatus.YELLOW:
      return 1
    case SweepStatus.RED:
      return 2
  }
}
