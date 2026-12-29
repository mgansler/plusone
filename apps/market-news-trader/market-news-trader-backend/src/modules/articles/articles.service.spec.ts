import { BadRequestException } from '@nestjs/common'

import { createPrismaMock } from '../../test/prisma-mock'

import { ArticlesService } from './articles.service'

describe('ArticlesService', () => {
  it('caps the requested page size and includes source and analysis data', async () => {
    const prisma = createPrismaMock({
      article: { findMany: vi.fn().mockResolvedValue([]) },
      watchlistItem: { findMany: vi.fn().mockResolvedValue([]) },
    })
    const service = new ArticlesService(prisma)

    await service.findLatest('250')

    expect(prisma.article.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 200,
        include: expect.objectContaining({ feedSource: true, analysis: true }),
      }),
    )
  })

  it('adds a configured company name to matching ticker signals', async () => {
    const prisma = createPrismaMock({
      article: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'article-1',
            title: 'Headline',
            feedSource: { name: 'Example News' },
            analysis: {
              status: 'COMPLETED',
              event: 'Results',
              summary: 'Revenue increased.',
              error: null,
              signals: [
                {
                  symbol: 'AAPL',
                  sentiment: 'BULLISH',
                  confidence: 0.8,
                  rationale: 'Revenue increased.',
                  recommendation: { action: 'BUY' },
                },
              ],
            },
          },
        ]),
      },
      watchlistItem: { findMany: vi.fn().mockResolvedValue([{ symbol: 'AAPL', companyName: 'Apple Inc.' }]) },
    })
    const service = new ArticlesService(prisma)

    const articles = await service.findLatest()

    expect(articles[0].analysis?.signals[0].companyName).toBe('Apple Inc.')
  })

  it('rejects invalid limits instead of passing them to Prisma', async () => {
    const prisma = createPrismaMock({ article: { findMany: vi.fn() } })
    const service = new ArticlesService(prisma)

    await expect(service.findLatest('0')).rejects.toBeInstanceOf(BadRequestException)
    await expect(service.findLatest('not-a-number')).rejects.toBeInstanceOf(BadRequestException)
    expect(prisma.article.findMany).not.toHaveBeenCalled()
  })
})
