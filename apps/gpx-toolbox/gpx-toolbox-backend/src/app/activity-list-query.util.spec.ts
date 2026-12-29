import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'

import { QueryActivityDto } from './dto/activity.dto'
import { filterAndSortActivities } from './activity-list-query.util'

type TestActivity = {
  id: string
  riddenAt: Date
  createdAt: Date
  duration: number | null
  avgHr: number | null
  maxHr: number | null
  route: { distance: number | null; elevationGain: number | null } | null
}

function activity(id: string, riddenAt: string, distance: number | null, elevationGain: number | null): TestActivity {
  return {
    id,
    riddenAt: new Date(riddenAt),
    createdAt: new Date(riddenAt),
    duration: null,
    avgHr: null,
    maxHr: null,
    route: { distance, elevationGain },
  }
}

describe('filterAndSortActivities', () => {
  it('filters by date and route metrics', () => {
    const activities = [
      activity('within', '2026-06-01', 30_000, 700),
      activity('too-short', '2026-06-02', 10_000, 700),
      activity('too-low', '2026-06-03', 30_000, 100),
      activity('too-early', '2025-12-31', 30_000, 700),
    ]

    expect(
      filterAndSortActivities(activities, {
        dateFrom: '2026-01-01',
        minDistance: 20_000,
        maxDistance: 50_000,
        minElevation: 500,
      }).map(({ id }) => id),
    ).toEqual(['within'])
  })

  it('sorts by route metric with null values last and ride date as a tie-breaker', () => {
    const activities = [
      activity('older', '2026-01-01', 10_000, 100),
      activity('newer', '2026-01-02', 10_000, 100),
      activity('no-route-metric', '2026-01-03', null, 100),
    ]

    expect(filterAndSortActivities(activities, { sortBy: 'distance', order: 'ASC' }).map(({ id }) => id)).toEqual([
      'newer',
      'older',
      'no-route-metric',
    ])
  })

  it('keeps zero as a valid route-metric bound', () => {
    const activities = [activity('zero', '2026-01-01', 0, 0), activity('positive', '2026-01-02', 1, 1)]
    expect(filterAndSortActivities(activities, { minElevation: 0, maxElevation: 0 }).map(({ id }) => id)).toEqual([
      'zero',
    ])
  })
})

describe('QueryActivityDto', () => {
  it('converts numeric query strings and treats empty strings as unset', async () => {
    const dto = plainToInstance(QueryActivityDto, { minDistance: '20000', maxDistance: '', minElevation: '0' })
    expect(await validate(dto)).toEqual([])
    expect(dto.minDistance).toBe(20_000)
    expect(dto.maxDistance).toBeUndefined()
    expect(dto.minElevation).toBe(0)
  })

  it('accepts distance and elevationGain as sort field and rejects unknown ones', async () => {
    expect(await validate(plainToInstance(QueryActivityDto, { sortBy: 'distance' }))).toEqual([])
    expect(await validate(plainToInstance(QueryActivityDto, { sortBy: 'elevationGain' }))).toEqual([])
    expect(await validate(plainToInstance(QueryActivityDto, { sortBy: 'name' }))).toHaveLength(1)
  })

  it('rejects negative distances', async () => {
    expect(await validate(plainToInstance(QueryActivityDto, { minDistance: '-1' }))).toHaveLength(1)
  })
})
