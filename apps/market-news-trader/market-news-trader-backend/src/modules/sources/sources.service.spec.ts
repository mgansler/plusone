import { ConflictException, NotFoundException } from '@nestjs/common'

import { createPrismaMock } from '../../test/prisma-mock'

import { SourcesService } from './sources.service'

describe('SourcesService', () => {
  it('trims source fields before creating a source', async () => {
    const prisma = createPrismaMock({
      feedSource: { create: vi.fn().mockResolvedValue({ id: 'source-1' }) },
    })
    const service = new SourcesService(prisma)

    await service.create({ name: '  Reuters  ', feedUrl: ' https://example.com/feed.xml ' })

    expect(prisma.feedSource.create).toHaveBeenCalledWith({
      data: { name: 'Reuters', feedUrl: 'https://example.com/feed.xml' },
    })
  })

  it('maps duplicate feed URLs to a conflict response', async () => {
    const prisma = createPrismaMock({
      feedSource: { create: vi.fn().mockRejectedValue({ code: 'P2002' }) },
    })
    const service = new SourcesService(prisma)

    await expect(service.create({ name: 'Reuters', feedUrl: 'https://example.com/feed.xml' })).rejects.toBeInstanceOf(
      ConflictException,
    )
  })

  it('does not delete sources that have stored articles', async () => {
    const prisma = createPrismaMock({
      feedSource: {
        findUnique: vi.fn().mockResolvedValue({ id: 'source-1', _count: { articles: 1 } }),
        delete: vi.fn(),
      },
      article: { count: vi.fn().mockResolvedValue(1) },
    })
    const service = new SourcesService(prisma)

    await expect(service.remove('source-1')).rejects.toBeInstanceOf(ConflictException)
    expect(prisma.feedSource.delete).not.toHaveBeenCalled()
  })

  it('returns not found when deleting a missing source', async () => {
    const prisma = createPrismaMock({
      feedSource: { findUnique: vi.fn().mockResolvedValue(null), delete: vi.fn() },
      article: { count: vi.fn().mockResolvedValue(0) },
    })
    const service = new SourcesService(prisma)

    await expect(service.remove('missing')).rejects.toBeInstanceOf(NotFoundException)
  })
})
