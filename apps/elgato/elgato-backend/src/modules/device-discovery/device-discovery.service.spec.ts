import { Test } from '@nestjs/testing'

import { Device, DiscoveredDevice, PrismaModule, PrismaService } from '@plusone/elgato-persistence'

import { getAccessoryInfoResponseStub } from '../../stubs/accessory-info-response.stub'
import { DeviceType } from '../device/enum/device-type'
import { ElgatoModule } from '../elgato/elgato.module'
import { ElgatoService } from '../elgato/elgato.service'

import { DeviceDiscoveryService } from './device-discovery.service'

describe('DeviceDiscoveryService', () => {
  let prismaService: PrismaService
  let elgatoService: ElgatoService
  let deviceDiscoveryService: DeviceDiscoveryService
  const discoveredQuery = {
    firstOrThrow: vi.fn(),
    first: vi.fn(),
    updateFirst: vi.fn(),
  }
  const discoveredCollection = {
    all: vi.fn(),
    where: vi.fn().mockReturnValue(discoveredQuery),
    aggregate: vi.fn(),
  }
  const deviceCollection = {
    upsert: vi.fn(),
    where: vi.fn().mockReturnValue({ first: vi.fn() }),
  }

  const discoveredDevice: DiscoveredDevice = {
    displayName: 'Ring Light',
    fqdn: 'elg.local',
    host: 'elg',
    id: 'de:vi:ce:id',
    macAddress: 'ma:ca:dd:re:ss',
    ipv4: '127.0.0.1',
    isControlled: false,
    name: 'Ring Light 12ab',
    port: 9123,
    productName: 'Elgato Ring Light',
  }

  const device: Device = {
    address: '127.0.0.1',
    displayName: 'Ring Light',
    macAddress: 'ma:ca:dd:re:ss',
    lastSeen: new Date(),
    port: 9123,
    sunrise: false,
    sunset: false,
    type: DeviceType.RingLight,
  }

  const fakeTime = new Date(1970, 0, 1, 1, 0, 0, 0)

  beforeAll(() => {
    vi.useFakeTimers()
    vi.setSystemTime(fakeTime)
  })

  afterAll(() => {
    vi.useRealTimers()
  })

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ElgatoModule, PrismaModule],
      providers: [DeviceDiscoveryService],
    })
      .overrideProvider(PrismaService)
      .useValue({
        orm: {
          DiscoveredDevice: discoveredCollection,
          Device: deviceCollection,
        },
      })
      .compile()

    elgatoService = moduleRef.get<ElgatoService, ElgatoService>(ElgatoService)
    deviceDiscoveryService = moduleRef.get<DeviceDiscoveryService, DeviceDiscoveryService>(DeviceDiscoveryService)
    prismaService = moduleRef.get<PrismaService, PrismaService>(PrismaService)
    discoveredCollection.where.mockReturnValue(discoveredQuery)
    deviceCollection.where.mockReturnValue({ first: vi.fn() })
    discoveredQuery.firstOrThrow.mockResolvedValue(discoveredDevice)
    discoveredQuery.updateFirst.mockResolvedValue(discoveredDevice)
    deviceCollection.upsert.mockResolvedValue(device)
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('getDiscoveredDevices', () => {
    it('should return an emtpy list', async () => {
      vi.spyOn(prismaService.orm.DiscoveredDevice, 'all').mockResolvedValue([])

      const actual = await deviceDiscoveryService.getDiscoveredDevices()
      expect(actual).toEqual([])
    })

    it('should return a single device', async () => {
      vi.spyOn(prismaService.orm.DiscoveredDevice, 'all').mockResolvedValue([discoveredDevice])

      const actual = await deviceDiscoveryService.getDiscoveredDevices()
      expect(actual).toEqual([discoveredDevice])
    })
  })

  describe('addDiscoveredDevice', () => {
    it('should not fail on adding a already controlled device', async () => {
      vi.spyOn(elgatoService, 'getDeviceAccessoryInfo').mockResolvedValue(getAccessoryInfoResponseStub({}))
      const deviceUpsertSpy = vi.spyOn(prismaService.orm.Device, 'upsert').mockResolvedValue(device)
      const discoveredDeviceUpdateSpy = vi.spyOn(discoveredQuery, 'updateFirst').mockResolvedValue(discoveredDevice)

      await deviceDiscoveryService.addDiscoveredDevice('de:vi:ce:id')

      expect(deviceUpsertSpy).toHaveBeenCalledWith({
        create: {
          address: device.address,
          displayName: device.displayName,
          macAddress: device.macAddress,
          lastSeen: fakeTime,
          port: device.port,
          type: DeviceType.RingLight,
        },
        update: { lastSeen: fakeTime },
        conflictOn: ['macAddress'],
      })
      expect(discoveredDeviceUpdateSpy).toHaveBeenCalledWith({ isControlled: true })
    })

    it('should not add a device when accessory info cannot be retrieved', async () => {
      vi.spyOn(elgatoService, 'getDeviceAccessoryInfo').mockRejectedValue(new Error('Could not connect'))
      const deviceUpsertSpy = vi.spyOn(prismaService.orm.Device, 'upsert')
      const discoveredDeviceUpdateSpy = vi.spyOn(discoveredQuery, 'updateFirst')

      await expect(deviceDiscoveryService.addDiscoveredDevice('de:vi:ce:id')).rejects.toThrow('Could not reach device.')

      expect(deviceUpsertSpy).not.toHaveBeenCalled()
      expect(discoveredDeviceUpdateSpy).not.toHaveBeenCalled()
    })
  })

  describe('addManualDevice', () => {
    it('should add a device manually', async () => {
      vi.spyOn(elgatoService, 'getDeviceAccessoryInfo').mockResolvedValue(getAccessoryInfoResponseStub({}))
      const deviceUpsertSpy = vi.spyOn(prismaService.orm.Device, 'upsert').mockResolvedValue(device)

      await deviceDiscoveryService.addManualDevice('127.0.0.1')

      expect(deviceUpsertSpy).toHaveBeenCalledWith({
        create: {
          macAddress: 'ma:ca:dd:re:ss',
          address: '127.0.0.1',
          port: 9123,
          displayName: 'My Generic Display Name',
          lastSeen: new Date(),
          type: DeviceType.LightStrip,
        },
        update: {
          address: '127.0.0.1',
          port: 9123,
          displayName: 'My Generic Display Name',
          lastSeen: new Date(),
        },
        conflictOn: ['macAddress'],
      })
    })

    it('should not add a device when accessory info cannot be retrieved', async () => {
      vi.spyOn(elgatoService, 'getDeviceAccessoryInfo').mockRejectedValue(new Error('Could not connect'))
      const deviceCreateSpy = vi.spyOn(prismaService.orm.Device, 'upsert')

      await expect(deviceDiscoveryService.addManualDevice('127.0.0.1')).rejects.toThrow('Could not connect')

      expect(deviceCreateSpy).not.toHaveBeenCalled()
    })
  })
})
