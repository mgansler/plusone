import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'

import { CareType, PrismaService } from '@plusone/trailcare-persistence'
import { createPrismaOrmMock } from '@plusone/prisma-orm-testing'

import { CareService } from './care.service'
import { UNDO_WINDOW_MS } from './care-entry.mapper'
import { ADMIN_SESSION, USER_SESSION } from './controller-test-app'

function careEntry(overrides: Record<string, unknown> = {}) {
  return {
    id: 5,
    trailId: 1,
    type: CareType.SWEPT,
    performedAt: new Date(),
    comment: null,
    performedBy: null,
    createdBySessionId: USER_SESSION.id,
    reportId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }
}

describe('CareService', () => {
  let service: CareService
  const config = { get: vi.fn() }
  const legacyPrisma = {
    trail: { findUnique: vi.fn() },
    careEntry: {
      count: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    trailReport: {
      count: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
  }
  const prisma = createPrismaOrmMock(PrismaService, legacyPrisma)

  beforeEach(async () => {
    vi.resetAllMocks()
    config.get.mockReturnValue(20)
    prisma.trail.findUnique.mockResolvedValue({ id: 1 })
    prisma.careEntry.count.mockResolvedValue(0)
    prisma.careEntry.findMany.mockResolvedValue([])
    prisma.trailReport.count.mockResolvedValue(0)
    prisma.trailReport.findMany.mockResolvedValue([])
    prisma.trailReport.findUnique.mockResolvedValue(null)
    prisma.careEntry.create.mockImplementation(async ({ data }) => careEntry(data))
    prisma.careEntry.update.mockImplementation(async ({ data }) => careEntry(data))
    const module = await Test.createTestingModule({
      providers: [
        CareService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: config },
      ],
    }).compile()
    service = module.get(CareService)
  })

  describe('listEntries', () => {
    it('returns the entries newest first', async () => {
      prisma.careEntry.findMany.mockResolvedValue([careEntry({ id: 2 }), careEntry({ id: 1 })])

      const entries = await service.listEntries(1, USER_SESSION)

      expect(entries.map((entry) => entry.id)).toEqual([2, 1])
      expect(prisma.careEntry.findMany).toHaveBeenCalledWith({
        where: { trailId: 1, reportId: null },
        orderBy: [{ performedAt: 'desc' }, { id: 'desc' }],
      })
    })

    it('throws for unknown trails', async () => {
      prisma.trail.findUnique.mockResolvedValue(null)
      await expect(service.listEntries(1)).rejects.toThrow(NotFoundException)
    })
  })

  describe('listAllEntries', () => {
    it('returns all care entries with their trail and area, newest first', async () => {
      prisma.careEntry.findMany.mockResolvedValue([
        {
          ...careEntry({ id: 2 }),
          trail: { name: 'Klabuster', trailArea: { name: 'Heslach' } },
        },
        {
          ...careEntry({ id: 1 }),
          trail: { name: 'Saubuckel', trailArea: { name: 'Heslach' } },
        },
      ])
      prisma.careEntry.count.mockResolvedValue(2)

      const entries = await service.listAllEntries()

      expect(entries).toEqual({
        content: [
          expect.objectContaining({ id: 2, kind: 'CARE_ENTRY', trailName: 'Klabuster', trailAreaName: 'Heslach' }),
          expect.objectContaining({ id: 1, kind: 'CARE_ENTRY', trailName: 'Saubuckel', trailAreaName: 'Heslach' }),
        ],
        pageSize: 20,
        totalCount: 2,
        lastCursor: undefined,
      })
      expect(prisma.careEntry.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { reportId: null }, include: { trail: true } }),
      )
    })

    it('trims the extra row and returns a cursor when another page exists', async () => {
      prisma.careEntry.findMany.mockResolvedValue(
        Array.from({ length: 21 }, (_, index) => ({
          ...careEntry({ id: 40 - index, performedAt: new Date('2026-10-30T12:00:00.000Z') }),
          trail: { name: 'Klabuster', trailArea: { name: 'Heslach' } },
        })),
      )
      prisma.careEntry.count.mockResolvedValue(25)

      const page = await service.listAllEntries()

      expect(page.content).toHaveLength(20)
      expect(page).toMatchObject({ pageSize: 20, totalCount: 25, lastCursor: 21 })
    })

    it('uses the configured page size', async () => {
      config.get.mockReturnValue(5)
      prisma.careEntry.findMany.mockResolvedValue(
        Array.from({ length: 6 }, (_, index) => ({
          ...careEntry({ id: 40 - index }),
          trail: { name: 'Klabuster', trailArea: { name: 'Heslach' } },
        })),
      )

      const page = await service.listAllEntries()

      expect(page.content).toHaveLength(5)
      expect(page).toMatchObject({ pageSize: 5, lastCursor: 36 })
      expect(prisma.careEntry.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { reportId: null } }))
    })

    it('uses the last entry as the cursor for the next page', async () => {
      const performedAt = new Date('2026-10-30T12:00:00.000Z')
      prisma.careEntry.findUnique.mockResolvedValue(careEntry({ id: 20, performedAt }))
      prisma.careEntry.findMany.mockResolvedValue([
        careEntry({ id: 21, performedAt }),
        careEntry({ id: 19, performedAt }),
        careEntry({ id: 18, performedAt: new Date(performedAt.getTime() - 1) }),
      ])

      const page = await service.listAllEntries(20)

      expect(prisma.careEntry.findUnique).toHaveBeenCalledWith({
        where: { id: 20 },
        select: { id: true, performedAt: true },
      })
      expect(page.content.map(({ id }) => id)).toEqual([19, 18])
    })

    it('uses a negative report cursor and keeps same-time care entries after it', async () => {
      const performedAt = new Date('2026-10-30T12:00:00.000Z')
      prisma.trailReport.findUnique.mockResolvedValue({ id: 20, performedAt })
      prisma.careEntry.findMany.mockResolvedValue([careEntry({ id: 21, performedAt })])
      prisma.trailReport.findMany.mockResolvedValue([
        { id: 21, trailId: 1, performedAt, workEntries: [], trail: { name: 'K', trailArea: { name: 'H' } } },
        { id: 19, trailId: 1, performedAt, workEntries: [], trail: { name: 'K', trailArea: { name: 'H' } } },
      ])

      const page = await service.listAllEntries(-20)

      expect(prisma.trailReport.findUnique).toHaveBeenCalledWith({
        where: { id: 20 },
        select: { id: true, performedAt: true },
      })
      expect(page.content.map(({ kind, id }) => `${kind}:${id}`)).toEqual(['TRAIL_REPORT:19', 'CARE_ENTRY:21'])
    })

    it('rejects a zero cursor', async () => {
      await expect(service.listAllEntries(0)).rejects.toThrow(BadRequestException)
      expect(prisma.careEntry.findMany).not.toHaveBeenCalled()
    })
  })

  describe('createEntry', () => {
    it('defaults to now and remembers the creating session', async () => {
      const before = Date.now()
      const entry = await service.createEntry(1, { type: CareType.SWEPT }, USER_SESSION)

      const data = prisma.careEntry.create.mock.calls[0][0].data
      expect(data).toMatchObject({ trailId: 1, type: CareType.SWEPT, createdBySessionId: USER_SESSION.id })
      expect(data.performedAt.getTime()).toBeGreaterThanOrEqual(before)
      expect(entry.undoableUntil).toBeInstanceOf(Date)
    })

    it('trims texts and stores empty ones as null', async () => {
      await service.createEntry(1, { type: CareType.REPAIR, comment: '  Stufe  ', performedBy: '   ' }, USER_SESSION)
      expect(prisma.careEntry.create.mock.calls[0][0].data).toMatchObject({ comment: 'Stufe', performedBy: null })
    })

    it('accepts past dates and small clock skew', async () => {
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000)
      await service.createEntry(1, { type: CareType.SWEPT, performedAt: yesterday }, USER_SESSION)
      await service.createEntry(1, { type: CareType.SWEPT, performedAt: new Date(Date.now() + 60_000) }, USER_SESSION)
      expect(prisma.careEntry.create).toHaveBeenCalledTimes(2)
    })

    it('rejects dates in the future', async () => {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
      await expect(
        service.createEntry(1, { type: CareType.SWEPT, performedAt: tomorrow }, USER_SESSION),
      ).rejects.toThrow(BadRequestException)
      expect(prisma.careEntry.create).not.toHaveBeenCalled()
    })

    it('throws for unknown trails', async () => {
      prisma.trail.findUnique.mockResolvedValue(null)
      await expect(service.createEntry(1, { type: CareType.SWEPT }, USER_SESSION)).rejects.toThrow(NotFoundException)
    })
  })

  describe('updateEntry', () => {
    beforeEach(() => prisma.careEntry.findUnique.mockResolvedValue(careEntry({ comment: 'alt' })))

    it('leaves fields untouched that are not sent', async () => {
      await service.updateEntry(5, { type: CareType.INSPECTION }, ADMIN_SESSION)
      expect(prisma.careEntry.update).toHaveBeenCalledWith({
        where: { id: 5 },
        data: { type: CareType.INSPECTION, performedAt: undefined, comment: undefined, performedBy: undefined },
      })
    })

    it('clears texts sent as empty string', async () => {
      await service.updateEntry(5, { comment: '', performedBy: ' ' }, ADMIN_SESSION)
      expect(prisma.careEntry.update.mock.calls[0][0].data).toMatchObject({ comment: null, performedBy: null })
    })

    it('rejects dates in the future', async () => {
      await expect(
        service.updateEntry(5, { performedAt: new Date(Date.now() + 24 * 60 * 60 * 1000) }, ADMIN_SESSION),
      ).rejects.toThrow(BadRequestException)
    })

    it('throws for unknown entries', async () => {
      prisma.careEntry.findUnique.mockResolvedValue(null)
      await expect(service.updateEntry(5, {}, ADMIN_SESSION)).rejects.toThrow(NotFoundException)
    })
  })

  describe('deleteEntry', () => {
    it('lets the creator undo within the window', async () => {
      prisma.careEntry.findUnique.mockResolvedValue(careEntry())
      await service.deleteEntry(5, USER_SESSION)
      expect(prisma.careEntry.delete).toHaveBeenCalledWith({ where: { id: 5 } })
    })

    it('refuses other users and expired undos', async () => {
      prisma.careEntry.findUnique.mockResolvedValue(careEntry({ createdBySessionId: 'someone-else' }))
      await expect(service.deleteEntry(5, USER_SESSION)).rejects.toThrow(ForbiddenException)

      prisma.careEntry.findUnique.mockResolvedValue(careEntry({ createdAt: new Date(Date.now() - UNDO_WINDOW_MS - 1) }))
      await expect(service.deleteEntry(5, USER_SESSION)).rejects.toThrow(
        new ForbiddenException('Der Eintrag kann nicht mehr rückgängig gemacht werden'),
      )
      expect(prisma.careEntry.delete).not.toHaveBeenCalled()
    })

    it('lets admins delete any entry at any time', async () => {
      prisma.careEntry.findUnique.mockResolvedValue(
        careEntry({ createdBySessionId: 'someone-else', createdAt: new Date(2020, 0, 1) }),
      )
      await service.deleteEntry(5, ADMIN_SESSION)
      expect(prisma.careEntry.delete).toHaveBeenCalled()
    })

    it('throws for unknown entries', async () => {
      prisma.careEntry.findUnique.mockResolvedValue(null)
      await expect(service.deleteEntry(5, ADMIN_SESSION)).rejects.toThrow(NotFoundException)
    })
  })
})
