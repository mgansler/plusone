import { ConflictException, NotFoundException } from '@nestjs/common'

import type { PrismaService } from '@plusone/market-news-trader-persistence'

import { SourcesService } from './sources.service'

describe('SourcesService', () => {
  it('trims source fields before creating a source', async () => {
    const prisma = {
      feedSource: { create: vi.fn().mockResolvedValue({ id: 'source-1' }) },
    } as unknown as PrismaService
    const service = new SourcesService(prisma)

    await service.create({ name: '  Reuters  ', feedUrl: ' https://example.com/feed.xml ' })

    expect(prisma.feedSource.create).toHaveBeenCalledWith({
      data: { name: 'Reuters', feedUrl: 'https://example.com/feed.xml' },
    })
  })

  it('maps duplicate feed URLs to a conflict response', async () => {
    const prisma = {
      feedSource: { create: vi.fn().mockRejectedValue({ code: 'P2002' }) },
    } as unknown as PrismaService
    const service = new SourcesService(prisma)

    await expect(service.create({ name: 'Reuters', feedUrl: 'https://example.com/feed.xml' })).rejects.toBeInstanceOf(
      ConflictException,
    )
  })

  it('does not delete sources that have stored articles', async () => {
    const prisma = {
      feedSource: {
        findUnique: vi.fn().mockResolvedValue({ id: 'source-1', _count: { articles: 1 } }),
        delete: vi.fn(),
      },
    } as unknown as PrismaService
    const service = new SourcesService(prisma)

    await expect(service.remove('source-1')).rejects.toBeInstanceOf(ConflictException)
    expect(prisma.feedSource.delete).not.toHaveBeenCalled()
  })

  it('returns not found when deleting a missing source', async () => {
    const prisma = {
      feedSource: { findUnique: vi.fn().mockResolvedValue(null), delete: vi.fn() },
    } as unknown as PrismaService
    const service = new SourcesService(prisma)

    await expect(service.remove('missing')).rejects.toBeInstanceOf(NotFoundException)
  })
})
