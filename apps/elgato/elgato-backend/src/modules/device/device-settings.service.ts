import { Injectable, Logger } from '@nestjs/common'

import { Device, PrismaService } from '@plusone/elgato-persistence'

import { DeviceSettingsRequestDto } from './dto/device-settings-request.dto'

@Injectable()
export class DeviceSettingsService {
  private logger = new Logger(DeviceSettingsService.name)

  constructor(private readonly prismaService: PrismaService) {}

  async getCurrentSettings(macAddress: Device['macAddress']) {
    return this.prismaService.orm.Device.where({ macAddress }).select('sunrise', 'sunset').firstOrThrow()
  }

  async updateSettings(macAddress: Device['macAddress'], newSettings: DeviceSettingsRequestDto) {
    const updated = await this.prismaService.orm.Device.where({ macAddress })
      .select('sunrise', 'sunset')
      .updateFirst(newSettings)
    if (!updated) {
      throw new Error(`Device '${macAddress}' was not found`)
    }
    return updated
  }
}
