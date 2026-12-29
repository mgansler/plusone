import { HttpModule } from '@nestjs/axios'
import { Module } from '@nestjs/common'

import { PrismaModule } from '@elgato/persistence'
import { SunriseSunsetApiService } from '@shared/nestjs-services'

import { LocationController } from './location.controller'
import { LocationService } from './location.service'

@Module({
  controllers: [LocationController],
  imports: [HttpModule, PrismaModule],
  providers: [LocationService, SunriseSunsetApiService],
  exports: [LocationService],
})
export class LocationModule {}
