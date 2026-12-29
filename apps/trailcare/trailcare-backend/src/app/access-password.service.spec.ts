import { NotFoundException } from '@nestjs/common'
import { Test } from '@nestjs/testing'

import { PrismaService } from '@plusone/trailcare-persistence'
import { createPrismaOrmMock } from '@plusone/prisma-orm-testing'

import { AccessPasswordService } from './access-password.service'
import { verifyPassword } from './auth/password-hash'

function accessPassword(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    label: 'Crew',
    passwordHash: 'scrypt:00:00',
    lastUsedAt: null,
    createdAt: new Date('2026-10-01'),
    updatedAt: new Date('2026-10-01'),
    sessions: [{ id: 's1' }, { id: 's2' }],
    ...overrides,
  }
}

describe('AccessPasswordService', () => {
  let service: AccessPasswordService
  const legacyPrisma = {
    accessPassword: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
      upsert: vi.fn(),
    },
    session: { deleteMany: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
  }
  const prisma = createPrismaOrmMock(PrismaService, legacyPrisma)

  beforeEach(async () => {
    vi.resetAllMocks()
    prisma.accessPassword.create.mockImplementation(async ({ data }) => accessPassword({ ...data, sessions: [] }))
    prisma.accessPassword.update.mockImplementation(async ({ data }) => accessPassword({ ...data, sessions: [] }))
    const module = await Test.createTestingModule({
      providers: [AccessPasswordService, { provide: PrismaService, useValue: prisma }],
    }).compile()
    service = module.get(AccessPasswordService)
  })

  it('lists passwords without their hashes and counts only active sessions', async () => {
    prisma.accessPassword.findMany.mockResolvedValue([accessPassword()])

    const [listed] = await service.list()

    expect(listed).toEqual({
      id: 1,
      label: 'Crew',
      activeSessions: 2,
      lastUsedAt: undefined,
      createdAt: new Date('2026-10-01'),
      updatedAt: new Date('2026-10-01'),
    })
    const include = prisma.accessPassword.findMany.mock.calls[0][0].include
    expect(include.sessions).toBe(true)
  })

  it('generates a password when none is given and stores only its hash', async () => {
    const created = await service.create({ label: 'Crew' })

    expect(created.password).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/)
    const { passwordHash } = prisma.accessPassword.create.mock.calls[0][0].data
    expect(passwordHash).not.toContain(created.password)
    expect(await verifyPassword(created.password, passwordHash)).toBe(true)
    expect(created).not.toHaveProperty('passwordHash')
  })

  it('uses a chosen password', async () => {
    const created = await service.create({ label: 'Crew', password: 'geheim123' })
    expect(created.password).toBe('geheim123')
  })

  it('rotates the password and ends its sessions in one transaction', async () => {
    prisma.accessPassword.findUnique.mockResolvedValue(accessPassword())
    prisma.accessPassword.update.mockImplementation(async ({ data }) => accessPassword({ ...data, sessions: [] }))

    const rotated = await service.rotate(1, { password: 'neues-passwort' })

    expect(prisma.db.transaction).toHaveBeenCalledTimes(1)
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { accessPasswordId: 1 } })
    const { data } = prisma.accessPassword.update.mock.calls[0][0]
    expect(data.lastUsedAt).toBeNull()
    expect(await verifyPassword('neues-passwort', data.passwordHash)).toBe(true)
    expect(rotated).toMatchObject({ password: 'neues-passwort', activeSessions: 0 })
  })

  it('throws when rotating an unknown password', async () => {
    prisma.accessPassword.findUnique.mockResolvedValue(null)
    await expect(service.rotate(1, {})).rejects.toThrow(NotFoundException)
    expect(prisma.db.transaction).not.toHaveBeenCalled()
  })

  it('reports unknown passwords on rename and delete as not found', async () => {
    prisma.accessPassword.findUnique.mockResolvedValue(null)

    await expect(service.updateLabel(1, { label: 'x' })).rejects.toThrow(NotFoundException)
    await expect(service.delete(1)).rejects.toThrow(NotFoundException)
  })
})
