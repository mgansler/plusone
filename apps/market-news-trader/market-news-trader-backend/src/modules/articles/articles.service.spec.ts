import { BadRequestException } from '@nestjs/common'

import type { PrismaService } from '@plusone/market-news-trader-persistence'

import { ArticlesService } from './articles.service'

describe('ArticlesService', () => {
  it('caps the requested page size and includes source and analysis data', async () => {
    const prisma = {
      article: { findMany: vi.fn().mockResolvedValue([]) },
      watchlistItem: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService
    const service = new ArticlesService(prisma)

    await service.findLatest('250')

    expect(prisma.article.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 200,
        include: expect.objectContaining({ feedSource: expect.any(Object), analysis: expect.any(Object) }),
      }),
    )
  })

  it('adds a configured company name to matching ticker signals', async () => {
    const prisma = {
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
    } as unknown as PrismaService
    const service = new ArticlesService(prisma)

    const articles = await service.findLatest()

    expect(articles[0].analysis?.signals[0].companyName).toBe('Apple Inc.')
  })

  it('rejects invalid limits instead of passing them to Prisma', async () => {
    const prisma = { article: { findMany: vi.fn() } } as unknown as PrismaService
    const service = new ArticlesService(prisma)

    await expect(service.findLatest('0')).rejects.toBeInstanceOf(BadRequestException)
    await expect(service.findLatest('not-a-number')).rejects.toBeInstanceOf(BadRequestException)
    expect(prisma.article.findMany).not.toHaveBeenCalled()
  })
})
