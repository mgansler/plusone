import { BadRequestException, Inject, Injectable } from '@nestjs/common'

import { PrismaService } from '@plusone/market-news-trader-persistence'

@Injectable()
export class ArticlesService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findLatest(limitValue?: string) {
    const limit = limitValue === undefined ? 50 : Number(limitValue)
    if (!Number.isInteger(limit) || limit < 1) {
      throw new BadRequestException('The limit query parameter must be a positive integer.')
    }

    const [articles, watchlist] = await Promise.all([
      this.prisma.article.findMany({
        take: Math.min(limit, 200),
        orderBy: [{ publishedAt: 'desc' }, { fetchedAt: 'desc' }],
        include: {
          feedSource: { select: { name: true } },
          analysis: {
            include: {
              signals: {
                include: { recommendation: { select: { action: true } } },
                orderBy: { symbol: 'asc' },
              },
            },
          },
        },
      }),
      this.prisma.watchlistItem.findMany({ select: { symbol: true, companyName: true } }),
    ])
    const companyNames = new Map(watchlist.map(({ symbol, companyName }) => [symbol, companyName]))

    return articles.map(({ feedSource, analysis, ...article }) => ({
      ...article,
      sourceName: feedSource.name,
      analysis: analysis
        ? {
            status: analysis.status,
            event: analysis.event,
            summary: analysis.summary,
            error: analysis.error,
            signals: analysis.signals.map(({ recommendation, ...signal }) => ({
              ...signal,
              companyName: companyNames.get(signal.symbol) ?? null,
              recommendation: recommendation?.action ?? null,
            })),
          }
        : null,
    }))
  }
}
