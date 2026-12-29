import { createPrismaOrmMock } from './prisma-orm-mock'

/* eslint-disable @typescript-eslint/no-explicit-any -- the query builder is untyped in this stand-in */
type Orm = { TrailArea: any; PaperPosition: any; Trail: any }

/** Stands in for an application's `PrismaService`, whose `orm` and `db` are typed by its contract. */
class FakePrismaService {
  readonly orm = {} as Orm
  readonly db = {} as { transaction: (callback: (tx: { orm: Orm }) => unknown) => Promise<unknown> }
}

describe('createPrismaOrmMock', () => {
  it('forwards query-builder calls to Prisma 7 style delegates', async () => {
    const prisma = createPrismaOrmMock(FakePrismaService, {
      trailArea: { findMany: vi.fn().mockResolvedValue([{ id: 1 }]), findUnique: vi.fn(), findFirst: vi.fn() },
    })
    const orm = prisma.orm

    await expect(
      orm.TrailArea.where({ name: 'Area' })
        .orderBy((area: any) => area.name.asc())
        .limit(5)
        .all(),
    ).resolves.toEqual([{ id: 1 }])
    expect(prisma.trailArea.findMany).toHaveBeenCalledWith({
      where: { name: 'Area' },
      orderBy: [{ name: 'asc' }],
      take: 5,
    })

    await orm.TrailArea.where({ id: 1 }).first()
    expect(prisma.trailArea.findUnique).toHaveBeenCalledWith({ where: { id: 1 } })
    await orm.TrailArea.where({ name: 'Area' }).first()
    expect(prisma.trailArea.findFirst).toHaveBeenCalledWith({ where: { name: 'Area' } })
  })

  it('maps first() to findUnique for the configured unique fields', async () => {
    const prisma = createPrismaOrmMock(
      FakePrismaService,
      { paperPosition: { findUnique: vi.fn() } },
      { uniqueFields: [['portfolioId', 'symbol']] },
    )

    await prisma.orm.PaperPosition.where({ portfolioId: 'paper', symbol: 'AAPL' }).first()

    expect(prisma.paperPosition.findUnique).toHaveBeenCalledWith({ where: { portfolioId: 'paper', symbol: 'AAPL' } })
  })

  it('returns null when an update or delete finds no row', async () => {
    const notFound = Object.assign(new Error('not found'), { code: 'P2025' })
    const prisma = createPrismaOrmMock(FakePrismaService, {
      trail: { update: vi.fn().mockRejectedValue(notFound), delete: vi.fn().mockRejectedValue(notFound) },
    })
    const orm = prisma.orm

    await expect(orm.Trail.where({ id: 1 }).updateFirst({ name: 'x' })).resolves.toBeNull()
    await expect(orm.Trail.where({ id: 1 }).deleteFirst()).resolves.toBeNull()
  })

  it('runs transactions with the transaction delegates and records the call', async () => {
    const outside = { create: vi.fn() }
    const inside = { create: vi.fn() }
    const prisma = createPrismaOrmMock(
      FakePrismaService,
      { trail: outside },
      { transactionDelegates: { trail: inside } },
    )
    await prisma.db.transaction((tx) => tx.orm.Trail.create({ name: 'x' }))

    expect(inside.create).toHaveBeenCalledWith({ data: { name: 'x' } })
    expect(outside.create).not.toHaveBeenCalled()
    expect(prisma.db.transaction).toHaveBeenCalledTimes(1)
  })
})
