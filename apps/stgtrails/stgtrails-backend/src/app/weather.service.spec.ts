import { Test } from '@nestjs/testing'

import { WeatherApiService } from '@plusone/nestjs-services'
import { PrismaService } from '@plusone/stgtrails-persistence'

import { WeatherService } from './weather.service'

describe('WeatherService', () => {
  let weatherService: WeatherService
  let weatherApiService: WeatherApiService
  let weatherDataQuery: {
    select: ReturnType<typeof vi.fn>
    orderBy: ReturnType<typeof vi.fn>
    offset: ReturnType<typeof vi.fn>
    limit: ReturnType<typeof vi.fn>
    all: ReturnType<typeof vi.fn>
  }
  let weatherDataUpsert: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    weatherDataQuery = {
      select: vi.fn(),
      orderBy: vi.fn(),
      offset: vi.fn(),
      limit: vi.fn(),
      all: vi.fn(),
    }
    weatherDataQuery.select.mockReturnValue(weatherDataQuery)
    weatherDataQuery.orderBy.mockReturnValue(weatherDataQuery)
    weatherDataQuery.offset.mockReturnValue(weatherDataQuery)
    weatherDataQuery.limit.mockReturnValue(weatherDataQuery)
    weatherDataUpsert = vi.fn()
    const orm = {
      TrailArea: { all: vi.fn().mockResolvedValue([{ id: 1, name: 'TrailAreaOne', latitude: 1, longitude: 2 }]) },
      WeatherData: { where: vi.fn().mockReturnValue(weatherDataQuery), upsert: weatherDataUpsert },
    }
    const moduleRef = await Test.createTestingModule({
      providers: [
        WeatherService,
        {
          provide: PrismaService,
          useValue: {
            orm,
            db: { transaction: (callback) => callback({ orm }) },
          },
        },
        {
          provide: WeatherApiService,
          useValue: {
            fetchWeatherData: vi.fn().mockResolvedValue({
              time: [new Date(1_000), new Date(2_000), new Date(3_000)],
              temperature2m: [10, 11, 12],
              rain: [0, 1, 2],
              snowfall: [0, 0.01, 0.02],
              snowDepth: [0, 0.0001, 0.0002],
              soilMoisture0To1cm: [0.2, 0.25, 0.3],
              soilMoisture1To3cm: [0.3, 0.35, 0.4],
              soilMoisture3To9cm: [0.4, 0.45, 0.5],
              soilMoisture9To27cm: [0.5, 0.55, 0.6],
              soilTemperature0cm: [-0.1, -0.2, -0.3],
              soilTemperature6cm: [-1.0, -1.1, -1.2],
              windGusts10m: [30, 40, 50],
            }),
          },
        },
      ],
    }).compile()

    weatherService = moduleRef.get<WeatherService, WeatherService>(WeatherService)
    weatherApiService = moduleRef.get<WeatherApiService, WeatherApiService>(WeatherApiService)
  })

  describe('getWeatherDataForTrailArea', () => {
    it('should return snowfall separately from rain', async () => {
      const weatherData = [
        {
          time: new Date(1_000),
          rain: 1,
          snowfall: 0.5,
          temperature2m: 10,
          soilMoisture0To1cm: 0.2,
          soilMoisture1To3cm: 0.3,
          soilMoisture3To9cm: 0.4,
          soilMoisture9To27cm: 0.5,
          soilTemperature0cm: -0.1,
          soilTemperature6cm: -1,
          windGusts10m: 30,
        },
      ]
      weatherDataQuery.all.mockResolvedValue(weatherData)

      await expect(weatherService.getWeatherDataForTrailArea(1, 24, 0)).resolves.toEqual(weatherData)
      expect(weatherDataQuery.select).toHaveBeenCalledWith(
        'time',
        'rain',
        'snowfall',
        'temperature2m',
        'soilMoisture0To1cm',
        'soilMoisture1To3cm',
        'soilMoisture3To9cm',
        'soilMoisture9To27cm',
        'soilTemperature0cm',
        'soilTemperature6cm',
        'windGusts10m',
      )
    })
  })

  describe('updateWeatherForecast', () => {
    it('should regularly update weather data', async () => {
      await weatherService.updateWeatherForecast()

      expect(weatherApiService.fetchWeatherData).toHaveBeenCalledWith({ latitude: 1, longitude: 2 }, 2)
      expect(weatherDataUpsert).toHaveBeenCalledTimes(3)
    })

    it('should update weather data for new trail area', async () => {
      await weatherService.updateWeatherForecast([], true)

      expect(weatherApiService.fetchWeatherData).toHaveBeenCalledWith({ latitude: 1, longitude: 2 }, 7)
      expect(weatherDataUpsert).toHaveBeenCalledTimes(3)
    })
  })
})
