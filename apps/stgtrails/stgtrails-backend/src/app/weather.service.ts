import { Injectable, Logger } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'

import { FetchWeatherDataParams, WeatherApiService } from '@plusone/nestjs-services'
import { PrismaService, TrailArea } from '@plusone/stgtrails-persistence'

import { WeatherDataResponseDto } from './dto/weather-data-response.dto'

@Injectable()
export class WeatherService {
  private readonly logger = new Logger(WeatherService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly weatherApi: WeatherApiService,
  ) {}

  public async getWeatherDataForTrailArea(
    trailAreaId: number,
    hours: number,
    utcOffsetHours: number,
  ): Promise<Array<WeatherDataResponseDto>> {
    return (
      this.prisma.orm.WeatherData.where({ trailAreaId })
        .select(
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
        .orderBy((weatherData) => weatherData.time.desc())
        // We fetch weather data for UTC but the client may want to retrieve data aligned to the local time zone.
        // Only works when we are east of utc (positive offset).
        .offset(Math.max(0, utcOffsetHours))
        .limit(hours)
        .all()
        // We take the last entries from the database and reverse the order so that the client receives the data in natural order.
        .then((data) => data.reverse())
    )
  }

  @Cron(CronExpression.EVERY_30_MINUTES)
  public async updateWeatherForecast(trailAreas: Array<TrailArea> = [], isNewArea = false) {
    if (trailAreas.length === 0) {
      trailAreas = await this.prisma.orm.TrailArea.all()
    }
    this.logger.log(`Updating weather data for ${trailAreas.length} trail areas.`)

    for (const trailArea of trailAreas) {
      this.logger.log(`Updating weather data for trail area '${trailArea.name} (${trailArea.id})'.`)
      try {
        const weatherData = await this.weatherApi.fetchWeatherData(
          {
            latitude: trailArea.latitude,
            longitude: trailArea.longitude,
          },
          isNewArea ? 7 : 2,
        )

        const transformedData = weatherData.time.map((time, index) => ({
          trailAreaId: trailArea.id,
          time,
          temperature2m: weatherData.temperature2m[index],
          rain: weatherData.rain[index],
          snowfall: weatherData.snowfall[index],
          snowDepth: weatherData.snowDepth[index],
          soilMoisture0To1cm: weatherData.soilMoisture0To1cm[index],
          soilMoisture1To3cm: weatherData.soilMoisture1To3cm[index],
          soilMoisture3To9cm: weatherData.soilMoisture3To9cm[index],
          soilMoisture9To27cm: weatherData.soilMoisture9To27cm[index],
          soilTemperature0cm: weatherData.soilTemperature0cm[index],
          soilTemperature6cm: weatherData.soilTemperature6cm[index],
          windGusts10m: weatherData.windGusts10m[index],
        }))

        await this.prisma.db.transaction((tx) =>
          Promise.all(
            transformedData.map((weatherData) =>
              tx.orm.WeatherData.upsert({
                create: weatherData,
                update: weatherData,
                conflictOn: ['trailAreaId', 'time'],
              }),
            ),
          ),
        )
        this.logger.log(`Successfully updated weather data for trail area '${trailArea.name} (${trailArea.id})'.`)
      } catch (e) {
        this.logger.error(
          `Error while updating weather data for trail area '${trailArea.name} (${trailArea.id})': ${e}`,
        )
      }
    }
  }

  public async getElevationForCoordinates(params: FetchWeatherDataParams): Promise<number> {
    return this.weatherApi.getHeightForCoordinates(params)
  }
}
