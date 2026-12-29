import { HttpService } from '@nestjs/axios'
import { Injectable, Logger, OnModuleInit } from '@nestjs/common'
import { AxiosResponse } from 'axios'
import { lastValueFrom } from 'rxjs'

import { PrismaService } from '@plusone/stgtrails-persistence'

import { AppService } from './app.service'
import { CountryListResponseDto } from './dto/country-list-response.dto'
import { TrailAreaCreateFromCoordinatesDto } from './dto/trail-area-create-from-coordinates.dto'
import { TrailAreaCreateFromUrlDto } from './dto/trail-area-create-from-url.dto'
import { TrailAreaResponseDto } from './dto/trail-area-response.dto'
import { TrailAreaUpdateDto } from './dto/trail-area-update.dto'
import { TrailCreateDto } from './dto/trail-create.dto'
import { TrailUpdateDto } from './dto/trail-update.dto'
import { OsmService } from './osm.service'

@Injectable()
export class TrailAreaService implements OnModuleInit {
  private readonly logger = new Logger(TrailAreaService.name)

  constructor(
    private readonly appService: AppService,
    private readonly osmService: OsmService,
    private readonly prisma: PrismaService,
    private readonly httpService: HttpService,
  ) {}

  async onModuleInit(): Promise<void> {
    const trailAreas = await this.findTrailAreasWithUnknownCountryAndState()
    if (trailAreas.length > 0) {
      this.logger.log(`There are ${trailAreas.length} trail areas without state/country information, updating now.`)
      for (const trailArea of trailAreas) {
        try {
          const address = await this.osmService.reverseLookup({
            latitude: trailArea.latitude,
            longitude: trailArea.longitude,
          })
          await this.updateTrailAreaCountryAndState(trailArea.id, address.countryCode, address.stateCode)
        } catch (e) {
          this.logger.warn(`Failed to update trail area with id ${trailArea.id}: ${e.message}`)
        }
      }
    }
  }

  public async createTrailAreaFromCoordinates(input: TrailAreaCreateFromCoordinatesDto) {
    return this.createTrailArea(input)
  }

  public async createTrailAreaFromUrl(input: TrailAreaCreateFromUrlDto) {
    try {
      // Do not follow redirects, we want the redirect from the first call
      await lastValueFrom(this.httpService.get(input.mapsShortUrl, { maxRedirects: 0 }))
    } catch (e) {
      // HTTP Status Code 302 will be treated as an error
      if (e.response) {
        const redirectUrl: string = (e.response as AxiosResponse).headers['location']
        // redirect URL looks like this: https://www.google.de/maps/search/<latitude>,+<longitude>
        // latitude and longitude can be negative and are seperated by ,+
        const matchRes = redirectUrl.match(/^https:\/\/www\.google\.de\/maps\/search\/(-?\d+\.\d+),\+(-?\d+\.\d+)/)
        if (Array.isArray(matchRes)) {
          const latitude = Number(matchRes[1])
          const longitude = Number(matchRes[2])
          return this.createTrailArea({ latitude, longitude, name: input.name, threshold: input.threshold })
        } else {
          this.logger.warn(`Failed to extract coordinates from request with url: ${input.mapsShortUrl}`)
        }
      }
    }
  }

  public async getTrailAreas(country?: string, state?: string): Promise<Array<TrailAreaResponseDto>> {
    // Prisma 8 rejects undefined filter values instead of ignoring them, and both query parameters are optional
    return this.prisma.orm.TrailArea.where({
      ...(country !== undefined && { country }),
      ...(state !== undefined && { state }),
    }).all()
  }

  public async updateTrailArea(trailAreaId: number, trail: TrailAreaUpdateDto) {
    const trailArea = await this.prisma.orm.TrailArea.where({ id: trailAreaId }).updateFirst(trail)
    if (!trailArea) {
      throw new Error(`Trail area ${trailAreaId} was not found`)
    }
    await this.appService.fetchDataForNewArea(trailArea)
    return trailArea
  }

  public async deleteTrailArea(trailAreaId: number) {
    const trailCount = await this.prisma.orm.Trail.where({ trailAreaId }).aggregate((aggregate) => ({
      count: aggregate.count(),
    }))
    if (trailCount.count > 0) {
      throw new Error("Can't delete a trail area with attached trails.")
    }

    return this.prisma.db.transaction(async (tx) => {
      await tx.orm.SunriseSunset.where({ trailAreaId }).deleteAll()
      await tx.orm.WeatherData.where({ trailAreaId }).deleteAll()
      return tx.orm.TrailArea.where({ id: trailAreaId }).deleteFirst()
    })
  }

  public async createTrail(trailAreaId: number, trail: TrailCreateDto) {
    return this.prisma.orm.Trail.create({ name: trail.name, trailAreaId })
  }

  public async getTrailsOfArea(trailAreaId: number) {
    return this.prisma.orm.Trail.where({ trailAreaId }).all()
  }

  public async updateTrail(trailId: number, trail: TrailUpdateDto) {
    const updated = await this.prisma.orm.Trail.where({ id: trailId }).updateFirst(trail)
    if (!updated) {
      throw new Error(`Trail ${trailId} was not found`)
    }
    return updated
  }

  public async deleteTrail(trailId: number) {
    return this.prisma.orm.Trail.where({ id: trailId }).deleteFirst()
  }

  private async createTrailArea(data: TrailAreaCreateFromCoordinatesDto) {
    const address = await this.osmService.reverseLookup({ latitude: data.latitude, longitude: data.longitude })
    const trailArea = await this.prisma.orm.TrailArea.create({
      ...data,
      country: address.countryCode,
      state: address.stateCode,
    })
    await this.appService.fetchDataForNewArea(trailArea)
    return trailArea
  }

  private async findTrailAreasWithUnknownCountryAndState(): Promise<Array<TrailAreaResponseDto>> {
    return this.prisma.orm.TrailArea.where({
      country: OsmService.UnknownLocation,
      state: OsmService.UnknownLocation,
    }).all()
  }

  private async updateTrailAreaCountryAndState(trailAreaId: number, country: string, state: string) {
    return this.prisma.orm.TrailArea.where({ id: trailAreaId }).updateFirst({ country, state })
  }

  public async getCountries(): Promise<Array<CountryListResponseDto>> {
    const trailAreas = await this.prisma.orm.TrailArea.select('country', 'state').all()
    return [...new Map(trailAreas.map((trailArea) => [`${trailArea.country}:${trailArea.state}`, trailArea])).values()]
  }
}
