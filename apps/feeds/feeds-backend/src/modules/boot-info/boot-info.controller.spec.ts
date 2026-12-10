import { ConfigService } from '@nestjs/config'

import { Config, PAGE_SIZE } from '../../app/config'
import { APP_VERSION } from '../../app/consts'

import { BootInfoController } from './boot-info.controller'

describe('BootInfoController', () => {
  it('returns the app version and configured page size', () => {
    const configService = { get: vi.fn().mockReturnValue(25) } as unknown as ConfigService<Config, true>
    const controller = new BootInfoController(configService)

    expect(controller.getBootInfo()).toEqual({ appVersion: APP_VERSION, pageSize: 25 })
    expect(configService.get).toHaveBeenCalledWith(PAGE_SIZE)
  })
})
