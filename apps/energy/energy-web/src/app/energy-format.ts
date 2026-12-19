import type { Meter, MeterReading } from '@plusone/energy-local-store'

export function getLocalDate(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatDate(date: string): string {
  const parsedDate = new Date(`${date}T12:00:00`)
  if (Number.isNaN(parsedDate.valueOf())) {
    return date
  }
  return new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: 'short', year: 'numeric' }).format(parsedDate)
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 }).format(value)
}

export function getMeterConsumption(meterId: string, readings: Array<MeterReading>): number | null {
  const chronological = readings
    .filter((reading) => reading.meterId === meterId)
    .sort((left, right) => left.readingDate.localeCompare(right.readingDate))
  if (chronological.length < 2) {
    return null
  }
  const latest = chronological[chronological.length - 1]
  const previous = chronological[chronological.length - 2]
  return latest && previous ? latest.readingValue - previous.readingValue : null
}

export function isMonthlyReadingReminderDue(
  meters: Array<Meter>,
  readings: Array<MeterReading>,
  today = new Date(),
): boolean {
  if (today.getDate() < 5) {
    return false
  }
  const activeMeters = meters.filter((meter) => meter.archivedAt === null)
  if (activeMeters.length === 0) {
    return false
  }

  const monthPrefix = getLocalDate(today).slice(0, 7)
  return activeMeters.some(
    (meter) => !readings.some((reading) => reading.meterId === meter.id && reading.readingDate.startsWith(monthPrefix)),
  )
}
