import { Injectable } from '@nestjs/common'

import { PrismaService } from '@plusone/elgato-persistence'
import { SunriseSunsetApiService } from '@plusone/nestjs-services'

import { LocationDataResponseDto } from './dto/location-data-response.dto'
import { LocationUpdateRequestDto } from './dto/location-update-request.dto'

@Injectable()
export class LocationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sunriseSunsetApi: SunriseSunsetApiService,
  ) {}

  async updateLocation({ name, longitude, latitude }: LocationUpdateRequestDto) {
    await this.prisma.db.transaction(async (tx) => {
      const current = await tx.orm.Location.first()
      if (current) {
        await tx.orm.Location.where({ name: current.name }).updateFirst({ name, latitude, longitude })
      } else {
        await tx.orm.Location.create({ name, longitude, latitude })
      }
    })
  }

  async getLocation() {
    return this.prisma.orm.Location.firstOrThrow()
  }

  async getLocationData(): Promise<LocationDataResponseDto> {
    const location = await this.prisma.orm.Location.firstOrThrow()
    return {
      ...location,
      ...(await this.sunriseSunsetApi.getLocationData(location))[0],
    }
  }
}
