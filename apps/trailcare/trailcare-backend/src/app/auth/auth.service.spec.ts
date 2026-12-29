import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'

import { PrismaService, Role } from '@plusone/trailcare-persistence'

import { TRAILCARE_ADMIN_PASSWORD, TRAILCARE_INITIAL_ACCESS_PASSWORD } from '../config'

import { AuthService } from './auth.service'
import { hashPassword } from './password-hash'

describe('AuthService', () => {
  const accessPasswordQuery = {
    select: vi.fn(),
    aggregate: vi.fn(),
    all: vi.fn(),
    where: vi.fn(),
    create: vi.fn(),
    updateFirst: vi.fn(),
  }
  accessPasswordQuery.select.mockReturnValue(accessPasswordQuery)
  accessPasswordQuery.where.mockReturnValue(accessPasswordQuery)
  const prisma = { orm: { AccessPassword: accessPasswordQuery } }
  let config: Map<string, string | undefined>

  async function createService() {
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => config.get(key),
            set: (key: string, value: string) => config.set(key, value),
          },
        },
      ],
    }).compile()
    return module.get(AuthService)
  }

  beforeEach(() => {
    vi.resetAllMocks()
    accessPasswordQuery.select.mockReturnValue(accessPasswordQuery)
    accessPasswordQuery.where.mockReturnValue(accessPasswordQuery)
    accessPasswordQuery.aggregate.mockResolvedValue({ count: 0 })
    accessPasswordQuery.all.mockResolvedValue([])
    config = new Map()
  })

  describe('onModuleInit', () => {
    it('generates an admin password when none is configured', async () => {
      const service = await createService()
      await service.onModuleInit()
      expect(config.get(TRAILCARE_ADMIN_PASSWORD)).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/)
    })

    it('keeps a configured admin password', async () => {
      config.set(TRAILCARE_ADMIN_PASSWORD, 'secret')
      await (await createService()).onModuleInit()
      expect(config.get(TRAILCARE_ADMIN_PASSWORD)).toBe('secret')
    })

    it('seeds the initial access password only into an empty database', async () => {
      config.set(TRAILCARE_INITIAL_ACCESS_PASSWORD, 'crew')
      const service = await createService()

      accessPasswordQuery.aggregate.mockResolvedValue({ count: 0 })
      await service.onModuleInit()
      expect(accessPasswordQuery.create).toHaveBeenCalledWith({
        label: 'Initial',
        passwordHash: expect.stringMatching(/^scrypt:/),
      })

      accessPasswordQuery.create.mockClear()
      accessPasswordQuery.aggregate.mockResolvedValue({ count: 1 })
      await service.onModuleInit()
      expect(accessPasswordQuery.create).not.toHaveBeenCalled()
    })

    it('does not seed without an initial password', async () => {
      accessPasswordQuery.aggregate.mockResolvedValue({ count: 0 })
      await (await createService()).onModuleInit()
      expect(accessPasswordQuery.create).not.toHaveBeenCalled()
    })
  })

  describe('login', () => {
    beforeEach(async () => {
      config.set(TRAILCARE_ADMIN_PASSWORD, 'admin-secret')
      accessPasswordQuery.all.mockResolvedValue([
        { id: 1, passwordHash: await hashPassword('crew-a') },
        { id: 2, passwordHash: await hashPassword('crew-b') },
      ])
    })

    it('grants admin access with the admin password without touching access passwords', async () => {
      expect(await (await createService()).login('admin-secret')).toEqual({ role: Role.ADMIN })
      expect(accessPasswordQuery.all).not.toHaveBeenCalled()
    })

    it('grants user access with any access password and records its use', async () => {
      expect(await (await createService()).login('crew-b')).toEqual({ role: Role.USER, accessPasswordId: 2 })
      expect(accessPasswordQuery.where).toHaveBeenCalledWith({ id: 2 })
      expect(accessPasswordQuery.updateFirst).toHaveBeenCalledWith({ lastUsedAt: expect.any(Date) })
    })

    it('rejects unknown passwords', async () => {
      expect(await (await createService()).login('crew-c')).toBeNull()
      expect(accessPasswordQuery.updateFirst).not.toHaveBeenCalled()
    })
  })
})
