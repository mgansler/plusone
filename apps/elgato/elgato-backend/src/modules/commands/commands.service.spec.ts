import { Test } from '@nestjs/testing'
import { Mock } from 'vitest'

import { PrismaService } from '@plusone/elgato-persistence'

import { DeviceService } from '../device/device.service'

import { CommandsService } from './commands.service'

describe('CommandsService', () => {
  let commandsService: CommandsService
  let deviceService: DeviceService
  let prismaService: PrismaService

  let setPowerStateSpy: Mock
  let transitionToColorSpy: Mock
  const commandQuery = {
    where: vi.fn(),
    include: vi.fn(),
    select: vi.fn(),
    create: vi.fn(),
    updateFirst: vi.fn(),
    deleteFirst: vi.fn(),
    firstOrThrow: vi.fn(),
    all: vi.fn(),
  }
  commandQuery.where.mockReturnValue(commandQuery)
  commandQuery.include.mockImplementation((_relation, select) => {
    select?.(commandQuery)
    return commandQuery
  })
  commandQuery.select.mockReturnValue(commandQuery)
  const commandActionQuery = { deleteAll: vi.fn() }
  const commandActionCollection = {
    createAll: vi.fn(),
    where: vi.fn().mockReturnValue(commandActionQuery),
  }
  const orm = { Command: commandQuery, CommandAction: commandActionCollection }

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        {
          provide: DeviceService,
          useValue: {
            setPowerState: vi.fn(),
            transitionToColor: vi.fn(),
          },
        },
        {
          provide: PrismaService,
          useValue: {
            orm,
            db: { transaction: vi.fn((callback) => callback({ orm })) },
          },
        },
        CommandsService,
      ],
    }).compile()

    commandsService = moduleRef.get<CommandsService, CommandsService>(CommandsService)
    deviceService = moduleRef.get<DeviceService, DeviceService>(DeviceService)
    prismaService = moduleRef.get<PrismaService, PrismaService>(PrismaService)

    // default spy for asserting no calls
    setPowerStateSpy = vi.spyOn(deviceService, 'setPowerState')
    transitionToColorSpy = vi.spyOn(deviceService, 'transitionToColor')
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  describe('createCommand', () => {
    it('should create a command', async () => {
      const createSpy = vi.spyOn(prismaService.orm.Command, 'create').mockResolvedValue({
        id: 1,
        name: 'new-name',
        hash: 'fa15dcda61725e1a07c0afc636beca67',
      })
      commandQuery.firstOrThrow.mockResolvedValue({
        id: 1,
        name: 'new-name',
        hash: 'fa15dcda61725e1a07c0afc636beca67',
        actions: [],
      })

      const actual = await commandsService.createCommand({ name: 'new-name', actions: [] })

      expect(actual).toEqual({
        id: 1,
        name: 'new-name',
        hash: 'fa15dcda61725e1a07c0afc636beca67',
        actions: [],
      })
      expect(createSpy).toHaveBeenCalledWith({
        name: 'new-name',
        hash: 'fa15dcda61725e1a07c0afc636beca67',
      })
      expect(commandActionCollection.createAll).not.toHaveBeenCalled()
    })
  })

  describe('getCommands', () => {
    it('should return a list of commands', async () => {
      vi.spyOn(prismaService.orm.Command, 'all').mockResolvedValue([])

      const actual = await commandsService.getCommands()

      expect(actual).toEqual({ commands: [] })
      expect(commandQuery.include).toHaveBeenCalledWith('actions')
    })
  })

  describe('getCommand', () => {
    it('should return a list of commands', async () => {
      const findUniqueSpy = vi.spyOn(prismaService.orm.Command, 'where')
      vi.spyOn(commandQuery, 'firstOrThrow').mockResolvedValue({
        id: 1,
        name: 'my-test-command',
        hash: 'md5-hash-of-name',
      })

      const actual = await commandsService.getCommand(1)

      expect(actual).toEqual({ hash: 'md5-hash-of-name', id: 1, name: 'my-test-command' })
      expect(findUniqueSpy).toHaveBeenCalledWith({ id: 1 })
    })
  })

  describe('updateCommand', () => {
    it('should update a given command', async () => {
      const updateSpy = vi.spyOn(prismaService.orm.Command, 'updateFirst').mockResolvedValue({
        id: 1,
        name: 'new-name',
        hash: 'fa15dcda61725e1a07c0afc636beca67',
      })
      commandQuery.firstOrThrow.mockResolvedValue({
        id: 1,
        name: 'new-name',
        hash: 'fa15dcda61725e1a07c0afc636beca67',
        actions: [],
      })

      const actual = await commandsService.updateCommand(1, { name: 'new-name', actions: [] })

      expect(actual).toEqual({
        id: 1,
        name: 'new-name',
        hash: 'fa15dcda61725e1a07c0afc636beca67',
        actions: [],
      })
      expect(prismaService.orm.Command.where).toHaveBeenCalledWith({ id: 1 })
      expect(updateSpy).toHaveBeenCalledWith({
        name: 'new-name',
        hash: 'fa15dcda61725e1a07c0afc636beca67',
      })
      expect(commandActionCollection.where).toHaveBeenCalledWith({ commandId: 1 })
      expect(commandActionQuery.deleteAll).toHaveBeenCalledOnce()
    })
  })

  describe('deleteCommand', () => {
    it('should delete a command with the given id', async () => {
      const deleteSpy = vi.spyOn(commandQuery, 'deleteFirst')

      await commandsService.deleteCommand(1)

      expect(prismaService.orm.Command.where).toHaveBeenCalledWith({ id: 1 })
      expect(deleteSpy).toHaveBeenCalledOnce()
    })
  })

  describe('executeCommand', () => {
    it('should turn on devices when powerOnly is true', async () => {
      vi.spyOn(commandQuery, 'firstOrThrow').mockResolvedValue({
        id: 1,
        name: 'my-test-command',
        hash: 'md5-hash-of-name',
        actions: [
          {
            macAddress: 'de:vi:ce',
            on: true,
            powerOnly: true,
            hue: null,
            brightness: null,
            saturation: null,
          },
        ],
      })

      const setPowerStateSpy = vi.spyOn(deviceService, 'setPowerState')

      await commandsService.executeCommand('my-test-command')

      expect(setPowerStateSpy).toHaveBeenCalledTimes(1)
      expect(transitionToColorSpy).toHaveBeenCalledTimes(0)
    })

    it('should turn on devices when hue/brightness/saturation are null', async () => {
      vi.spyOn(commandQuery, 'firstOrThrow').mockResolvedValue({
        id: 1,
        name: 'my-test-command',
        hash: 'md5-hash-of-name',
        // fail-safe, this should not happen as it is checked on input
        actions: [
          {
            macAddress: 'de:vi:ce',
            on: true,
            powerOnly: false,
            hue: null,
            brightness: null,
            saturation: null,
          },
        ],
      })

      const setPowerStateSpy = vi.spyOn(deviceService, 'setPowerState')

      await commandsService.executeCommand('my-test-command')

      expect(setPowerStateSpy).toHaveBeenCalledTimes(1)
      expect(transitionToColorSpy).toHaveBeenCalledTimes(0)
    })

    it('should turn transition to color when hue/brightness/saturation are set', async () => {
      vi.spyOn(commandQuery, 'firstOrThrow').mockResolvedValue({
        id: 1,
        name: 'my-test-command',
        hash: 'md5-hash-of-name',
        actions: [
          {
            macAddress: 'de:vi:ce',
            on: true,
            powerOnly: false,
            hue: 0,
            brightness: 100,
            saturation: 100,
          },
        ],
      })

      const transitionToColorSpy = vi.spyOn(deviceService, 'transitionToColor')

      await commandsService.executeCommand('my-test-command')

      expect(setPowerStateSpy).toHaveBeenCalledTimes(0)
      expect(transitionToColorSpy).toHaveBeenCalledTimes(1)
    })

    it('should hande each device individually', async () => {
      vi.spyOn(commandQuery, 'firstOrThrow').mockResolvedValue({
        id: 1,
        name: 'my-test-command',
        hash: 'md5-hash-of-name',
        actions: [
          {
            macAddress: 'de:vi:c1',
            on: true,
            powerOnly: false,
            hue: 0,
            brightness: 100,
            saturation: 100,
          },
          {
            macAddress: 'de:vi:c2',
            on: true,
            powerOnly: true,
            hue: null,
            brightness: null,
            saturation: null,
          },
        ],
      })

      const transitionToColorSpy = vi.spyOn(deviceService, 'transitionToColor')

      await commandsService.executeCommand('my-test-command')

      expect(setPowerStateSpy).toHaveBeenCalledWith('de:vi:c2', { on: true })
      expect(transitionToColorSpy).toHaveBeenCalledWith('de:vi:c1', { hue: 0, saturation: 100, brightness: 100 })
    })
  })
})
