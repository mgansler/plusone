import { QueryActivityDto } from './dto/activity.dto'

type ActivityWithRoute = {
  riddenAt: Date
  createdAt: Date
  duration: number | null
  avgHr: number | null
  maxHr: number | null
  route: { distance: number | null; elevationGain: number | null } | null
}

/** Apply list filters and sorting to query results; route metrics live on the related route. */
export function filterAndSortActivities<T extends ActivityWithRoute>(
  activities: Array<T>,
  query: QueryActivityDto,
): Array<T> {
  const { dateFrom, dateTo, minDistance, maxDistance, minElevation, maxElevation } = query
  const sortBy = query.sortBy ?? 'riddenAt'

  const filtered = activities.filter((activity) => {
    if (dateFrom && activity.riddenAt < new Date(dateFrom)) return false
    if (dateTo && activity.riddenAt > new Date(dateTo)) return false

    const distance = activity.route?.distance
    if (minDistance != null && (distance == null || distance < minDistance)) return false
    if (maxDistance != null && (distance == null || distance > maxDistance)) return false

    const elevation = activity.route?.elevationGain
    if (minElevation != null && (elevation == null || elevation < minElevation)) return false
    if (maxElevation != null && (elevation == null || elevation > maxElevation)) return false
    return true
  })

  const value = (activity: T): number | Date | null => {
    if (sortBy === 'distance') return activity.route?.distance ?? null
    if (sortBy === 'elevationGain') return activity.route?.elevationGain ?? null
    return activity[sortBy] as number | Date | null
  }
  const direction = query.order === 'ASC' ? 1 : -1
  return filtered.sort((a, b) => {
    const left = value(a)
    const right = value(b)
    if (left == null || right == null) {
      if (left == null && right != null) return 1
      if (left != null && right == null) return -1
    } else {
      const leftValue = left instanceof Date ? left.getTime() : left
      const rightValue = right instanceof Date ? right.getTime() : right
      if (leftValue !== rightValue) return (leftValue - rightValue) * direction
    }

    return sortBy === 'riddenAt' ? 0 : b.riddenAt.getTime() - a.riddenAt.getTime()
  })
}
