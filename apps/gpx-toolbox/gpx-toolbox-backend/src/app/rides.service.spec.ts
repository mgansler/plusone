import { Test, TestingModule } from '@nestjs/testing'
import { HttpService } from '@nestjs/axios'
import { of } from 'rxjs'

import { PrismaService } from '@plusone/gpx-toolbox-persistence'

import { RidesService } from './rides.service'

describe('RidesService', () => {
  let service: RidesService

  const mockHttpService = {
    get: vi.fn(),
  }

  const routeQuery = { first: vi.fn() }
  const activityQuery = {
    include: vi.fn(),
    all: vi.fn(),
    first: vi.fn(),
    updateFirst: vi.fn(),
    deleteFirst: vi.fn(),
  }
  activityQuery.include.mockReturnValue(activityQuery)
  const mockPrisma = {
    orm: {
      Route: { where: vi.fn().mockReturnValue(routeQuery) },
      Activity: { where: vi.fn().mockReturnValue(activityQuery), create: vi.fn() },
    },
  }

  const userId = 'user-1'

  beforeEach(async () => {
    vi.clearAllMocks()

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RidesService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
        { provide: HttpService, useValue: mockHttpService },
      ],
    }).compile()

    service = module.get<RidesService>(RidesService)
  })

  describe('findAll', () => {
    it('returns paginated activities for a route', async () => {
      const mockActivities = [
        {
          id: 'f1',
          routeId: 'route-1',
          userId,
          riddenAt: new Date('2024-06-01'),
          duration: 3600,
          avgHr: 150,
          maxHr: 170,
          notes: null,
          weather: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'f2',
          routeId: 'route-1',
          userId,
          riddenAt: new Date('2024-07-01'),
          duration: 4200,
          avgHr: 155,
          maxHr: 175,
          notes: null,
          weather: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]

      routeQuery.first.mockResolvedValue({ id: 'route-1' })
      activityQuery.all.mockResolvedValue(mockActivities)

      const result = await service.findAll('route-1', { page: 1, limit: 10 }, userId)

      expect(result.items).toHaveLength(2)
      expect(result.total).toBe(2)
      expect(result.totalPages).toBe(1)
    })

    it('throws when route does not belong to user', async () => {
      routeQuery.first.mockResolvedValue(null)

      await expect(service.findAll('nonexistent-route', {}, userId)).rejects.toThrow('not found')
    })

    it('filters by date range', async () => {
      const mockActivities = [
        {
          id: 'f1',
          routeId: 'route-1',
          userId,
          riddenAt: new Date('2024-06-15'),
          duration: 3600,
          avgHr: 150,
          maxHr: 170,
          notes: null,
          weather: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]

      routeQuery.first.mockResolvedValue({ id: 'route-1' })
      activityQuery.all.mockResolvedValue(mockActivities)

      const result = await service.findAll('route-1', { dateFrom: '2024-06-01', dateTo: '2024-06-30' }, userId)

      expect(mockPrisma.orm.Activity.where).toHaveBeenCalledWith({ routeId: 'route-1', userId })
      expect(result.items).toHaveLength(1)
    })
  })

  describe('findOne', () => {
    it('returns an activity when found', async () => {
      const mockActivity = {
        id: 'f1',
        routeId: 'route-1',
        userId,
        riddenAt: new Date('2024-06-01'),
        duration: 3600,
        avgHr: 150,
        maxHr: 170,
        notes: 'Great ride',
        weather: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }

      activityQuery.first.mockResolvedValue(mockActivity)

      const result = await service.findOne('route-1', 'f1', userId)

      expect(mockPrisma.orm.Activity.where).toHaveBeenCalledWith({ id: 'f1', userId, routeId: 'route-1' })
      expect(result.id).toBe('f1')
      expect(result.riddenAt).toEqual(new Date('2024-06-01'))
      expect(result.duration).toBe(3600)
      expect(result.avgHr).toBe(150)
      expect(result.maxHr).toBe(170)
      expect(result.notes).toBe('Great ride')
    })

    it('throws when activity not found', async () => {
      activityQuery.first.mockResolvedValue(null)

      await expect(service.findOne('route-1', 'nonexistent', userId)).rejects.toThrow('not found')
    })
  })

  describe('create', () => {
    it('creates an activity with weather forecast', async () => {
      const mockRoute = {
        id: 'route-1',
        name: 'Test Route',
        polyline: JSON.stringify([
          { lat: 48.0, lng: 11.0 },
          { lat: 48.001, lng: 11.001 },
        ]),
      }

      routeQuery.first.mockResolvedValue(mockRoute)
      mockPrisma.orm.Activity.create.mockResolvedValue({
        id: 'f1',
        routeId: 'route-1',
        riddenAt: new Date('2024-06-01'),
        duration: null,
        avgHr: null,
        maxHr: null,
        notes: null,
        weather: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        route: mockRoute,
      })
      mockHttpService.get.mockReturnValue(
        of({
          data: {
            daily: {
              time: ['2024-06-01'],
              temperature_2m_max: [25],
              temperature_2m_min: [15],
              rain_sum: [0],
              wind_gusts_10m_max: [20],
            },
          },
        }),
      )

      const result = await service.create('route-1', { riddenAt: '2024-06-01T10:00:00Z' }, userId)

      expect(result.id).toBe('f1')
      expect(mockPrisma.orm.Activity.create.mock.calls[0][0].riddenAt).toEqual(new Date('2024-06-01T10:00:00Z'))
    })

    it('throws when route does not belong to user', async () => {
      routeQuery.first.mockResolvedValue(null)

      await expect(service.create('nonexistent-route', { riddenAt: '2024-06-01T10:00:00Z' }, userId)).rejects.toThrow(
        'not found',
      )
    })
  })

  describe('update', () => {
    it('updates an activity', async () => {
      const existing = {
        id: 'f1',
        routeId: 'route-1',
        userId,
        riddenAt: new Date('2024-06-01'),
        duration: 3600,
        avgHr: 150,
        maxHr: 170,
        notes: null,
        weather: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        route: { id: 'route-1' },
      }
      const updated = { ...existing, duration: 4000, notes: 'Updated notes' }

      activityQuery.first.mockResolvedValue(existing)
      activityQuery.updateFirst.mockResolvedValue(updated)

      const result = await service.update('route-1', 'f1', { duration: 4000, notes: 'Updated notes' }, userId)

      expect(result.duration).toBe(4000)
      expect(result.notes).toBe('Updated notes')
    })

    it('throws when activity not found', async () => {
      activityQuery.first.mockResolvedValue(null)

      await expect(service.update('route-1', 'nonexistent', { duration: 4000 }, userId)).rejects.toThrow('not found')
    })
  })

  describe('remove', () => {
    it('deletes an activity', async () => {
      const existing = {
        id: 'f1',
        routeId: 'route-1',
        userId,
        riddenAt: new Date(),
        duration: 3600,
        avgHr: null,
        maxHr: null,
        notes: null,
        weather: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      activityQuery.first.mockResolvedValue(existing)
      activityQuery.deleteFirst.mockResolvedValue(existing)

      await expect(service.remove('route-1', 'f1', userId)).resolves.toBeUndefined()
      expect(mockPrisma.orm.Activity.where).toHaveBeenCalledWith({ id: 'f1', userId, routeId: 'route-1' })
      expect(activityQuery.deleteFirst).toHaveBeenCalledOnce()
    })

    it('throws when activity not found', async () => {
      activityQuery.first.mockResolvedValue(null)

      await expect(service.remove('route-1', 'nonexistent', userId)).rejects.toThrow('not found')
    })
  })

  describe('getWeatherForecast', () => {
    it('returns weather for a route on a given date', async () => {
      const mockRoute = {
        id: 'route-1',
        polyline: JSON.stringify([
          { lat: 48.0, lng: 11.0 },
          { lat: 48.001, lng: 11.001 },
        ]),
      }

      routeQuery.first.mockResolvedValue(mockRoute)
      mockHttpService.get.mockReturnValue(
        of({
          data: {
            daily: {
              time: ['2024-06-01'],
              temperature_2m_max: [25],
              temperature_2m_min: [15],
              rain_sum: [0],
              wind_gusts_10m_max: [20],
            },
          },
        }),
      )

      const result = await service.getWeatherForecast('route-1', '2024-06-01', userId)

      // Only routes of the user may be used
      expect(mockPrisma.orm.Route.where).toHaveBeenCalledWith({ id: 'route-1', userId })
      expect(result).not.toBeNull()
      expect(result?.temperature2m.max).toBe(25)
      expect(result?.temperature2m.min).toBe(15)
      expect(result?.rain.sum).toBe(0)
    })

    it('returns null when route has no polyline', async () => {
      const mockRoute = {
        id: 'route-1',
        polyline: JSON.stringify([]),
      }

      routeQuery.first.mockResolvedValue(mockRoute)

      const result = await service.getWeatherForecast('route-1', '2024-06-01', userId)

      expect(result).toBeNull()
    })

    it('throws when route not found', async () => {
      routeQuery.first.mockResolvedValue(null)

      await expect(service.getWeatherForecast('nonexistent', '2024-06-01', userId)).rejects.toThrow('not found')
    })
  })
})
