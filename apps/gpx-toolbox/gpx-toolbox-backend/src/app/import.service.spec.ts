import { Test, TestingModule } from '@nestjs/testing'

import { PrismaService } from '@plusone/gpx-toolbox-persistence'

import { ImportService } from './import.service'

function makePoint(i: number, ele = 100, latBase = 48.0, lngBase = 11.0) {
  return {
    latitude: latBase + i * 0.0001,
    longitude: lngBase + i * 0.0001,
    elevation: ele,
    time: new Date(2024, 0, 1, 10, 0, i),
  }
}

function createPrismaMock(routes: Array<Record<string, unknown>> = []) {
  const createCollection = (all: Array<Record<string, unknown>> = [], first: Record<string, unknown> | null = null) => {
    const query = {
      where: vi.fn(),
      select: vi.fn(),
      all: vi.fn().mockResolvedValue(all),
      first: vi.fn().mockResolvedValue(first),
      updateFirst: vi.fn().mockResolvedValue(first),
    }
    query.where.mockReturnValue(query)
    query.select.mockReturnValue(query)
    return {
      query,
      collection: {
        where: vi.fn((filter) => {
          query.where(filter)
          return query
        }),
        create: vi.fn().mockResolvedValue({ id: '1', name: 'Feierabendrunde' }),
        updateFirst: vi.fn().mockResolvedValue(first),
      },
    }
  }
  const route = createCollection(routes)
  const activity = createCollection()
  activity.collection.create.mockResolvedValue({ id: 'f1', routeId: '1' })
  const orm = {
    Route: route.collection,
    Activity: activity.collection,
  }
  return {
    prisma: { orm, db: { transaction: vi.fn((callback) => callback({ orm })) } },
    routeQuery: route.query,
    routeCollection: route.collection,
    activityCollection: activity.collection,
  }
}

describe('ImportService', () => {
  let service: ImportService

  describe('findBestMatch', () => {
    it('returns null when no existing routes', async () => {
      const module: TestingModule = await Test.createTestingModule({
        providers: [
          ImportService,
          {
            provide: PrismaService,
            useValue: createPrismaMock([]).prisma,
          },
        ],
      }).compile()

      service = module.get<ImportService>(ImportService)

      const points = Array.from({ length: 10 }, (_, i) => makePoint(i, 100))
      const result = await service.findBestMatch(points, 'user-1')

      expect(result).toBeNull()
    })

    it('returns null when routes have no polyline points', async () => {
      // polyline is stored as a JSON string in the DB
      const module: TestingModule = await Test.createTestingModule({
        providers: [
          ImportService,
          {
            provide: PrismaService,
            useValue: createPrismaMock([{ id: '1', name: 'Empty Route', polyline: '[]' }]).prisma,
          },
        ],
      }).compile()

      service = module.get<ImportService>(ImportService)

      const points = Array.from({ length: 10 }, (_, i) => makePoint(i, 100))
      const result = await service.findBestMatch(points, 'user-1')

      expect(result).toBeNull()
    })

    it('matches when activity closely follows an existing route', async () => {
      const module: TestingModule = await Test.createTestingModule({
        providers: [
          ImportService,
          {
            provide: PrismaService,
            useValue: createPrismaMock([
              {
                id: '1',
                name: 'Matching Route',
                polyline: JSON.stringify(
                  Array.from({ length: 20 }, (_, i) => ({
                    lat: 48.0 + i * 0.0001,
                    lng: 11.0 + i * 0.0001,
                  })),
                ),
              },
            ]).prisma,
          },
        ],
      }).compile()

      service = module.get<ImportService>(ImportService)

      const points = Array.from({ length: 20 }, (_, i) => makePoint(i, 100 + i * 0.5, 48.0, 11.0))
      const result = await service.findBestMatch(points, 'user-1')

      expect(result).not.toBeNull()
      expect(result?.routeId).toBe('1')
      expect(result?.routeName).toBe('Matching Route')
    })

    it('returns null when no route is within threshold', async () => {
      // Route far away from the activity
      const module: TestingModule = await Test.createTestingModule({
        providers: [
          ImportService,
          {
            provide: PrismaService,
            useValue: createPrismaMock([
              {
                id: '1',
                name: 'Far Away Route',
                polyline: JSON.stringify(
                  Array.from({ length: 20 }, (_, i) => ({
                    lat: 52.0 + i * 0.0001, // Completely different location
                    lng: 10.0 + i * 0.0001,
                  })),
                ),
              },
            ]).prisma,
          },
        ],
      }).compile()

      service = module.get<ImportService>(ImportService)

      const points = Array.from({ length: 20 }, (_, i) => makePoint(i, 100, 48.0, 11.0))
      const result = await service.findBestMatch(points, 'user-1')

      expect(result).toBeNull()
    })

    it('pre-filters candidates in SQL by bounding box and distance', async () => {
      const prismaMock = createPrismaMock([])
      const module: TestingModule = await Test.createTestingModule({
        providers: [ImportService, { provide: PrismaService, useValue: prismaMock.prisma }],
      }).compile()

      service = module.get<ImportService>(ImportService)

      const points = Array.from({ length: 20 }, (_, i) => makePoint(i, 100, 48.0, 11.0))
      await service.findBestMatch(points, 'user-1', 10_000)

      const filters = prismaMock.routeQuery.where.mock.calls.map(([filter]) => filter)
      expect(filters[0]).toEqual({ userId: 'user-1', source: 'manualImport' })
      const fields = {
        minLat: { lte: (value: number) => ({ minLat: { lte: value } }) },
        maxLat: { gte: (value: number) => ({ maxLat: { gte: value } }) },
        minLng: { lte: (value: number) => ({ minLng: { lte: value } }) },
        maxLng: { gte: (value: number) => ({ maxLng: { gte: value } }) },
        distance: {
          gte: (value: number) => ({ distance: { gte: value } }),
          lte: (value: number) => ({ distance: { lte: value } }),
        },
      }
      const conditions = filters.slice(1).map((filter) => (filter as (filterFields: typeof fields) => unknown)(fields))
      expect(conditions).toContainEqual({ distance: { gte: 8_000 } })
      expect(conditions).toContainEqual({ distance: { lte: 12_000 } })
      // Activity spans 48.0000–48.0019; the search box is grown by 200 m (~0.0018°)
      expect(conditions).toContainEqual({ minLat: { lte: expect.closeTo(48.0019 + 0.0018, 4) } })
      expect(conditions).toContainEqual({ maxLat: { gte: expect.closeTo(48.0 - 0.0018, 4) } })
    })

    it('only considers manually imported routes', async () => {
      const prismaMock = createPrismaMock([])

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          ImportService,
          {
            provide: PrismaService,
            useValue: prismaMock.prisma,
          },
        ],
      }).compile()

      service = module.get<ImportService>(ImportService)

      const points = Array.from({ length: 20 }, (_, i) => makePoint(i, 100, 48.0, 11.0))
      const result = await service.findBestMatch(points, 'user-1')

      expect(prismaMock.routeQuery.where).toHaveBeenCalledWith({ userId: 'user-1', source: 'manualImport' })
      expect(result).toBeNull()
    })
  })

  describe('importGpxActivity', () => {
    const activityGpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">
  <trk><name>Feierabendrunde</name><trkseg>
    <trkpt lat="48.0" lon="11.0"><ele>100</ele><time>2024-01-01T10:00:00Z</time>
      <extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>140</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>
    </trkpt>
    <trkpt lat="48.001" lon="11.001"><ele>110</ele><time>2024-01-01T10:10:00Z</time>
      <extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>170</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>
    </trkpt>
  </trkseg></trk>
</gpx>`

    async function createService() {
      const prismaMock = createPrismaMock([])
      const module: TestingModule = await Test.createTestingModule({
        providers: [
          ImportService,
          {
            provide: PrismaService,
            useValue: prismaMock.prisma,
          },
        ],
      }).compile()

      return module.get<ImportService>(ImportService)
    }

    it('creates a route and an activity with data derived from the track points', async () => {
      service = await createService()

      const result = await service.importGpxActivity(activityGpx, 'user-1')

      expect(result).toEqual({ imported: 1, matched: 0, newRoutes: 1 })
      expect(service['prisma'].orm.Route.create).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Feierabendrunde', source: 'manualImport', status: 'ridden' }),
      )
      expect(service['prisma'].orm.Activity.create).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Feierabendrunde',
          riddenAt: new Date('2024-01-01T10:00:00Z'),
          duration: 600,
          maxHr: 170,
        }),
      )
    })

    it('prefers the given title over the GPX track name', async () => {
      service = await createService()

      await service.importGpxActivity(activityGpx, 'user-1', 'Mit Umweg')

      expect(service['prisma'].orm.Activity.create).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Mit Umweg' }),
      )
    })

    it('stores the activity type provided by the Strava export', async () => {
      service = await createService()

      await service.importGpxActivity(activityGpx, 'user-1', 'Feierabendrunde', 'VirtualRide')

      expect(service['prisma'].orm.Route.create).toHaveBeenCalledWith(
        expect.objectContaining({ activityType: 'VirtualRide' }),
      )
      expect(service['prisma'].orm.Activity.create).toHaveBeenCalledWith(
        expect.objectContaining({ activityType: 'VirtualRide' }),
      )
    })

    it('rejects a GPX file without track points', async () => {
      service = await createService()

      await expect(service.importGpxActivity('<gpx><trk><trkseg></trkseg></trk></gpx>', 'user-1')).rejects.toThrow(
        'No track points found in GPX file',
      )
    })
  })
})
