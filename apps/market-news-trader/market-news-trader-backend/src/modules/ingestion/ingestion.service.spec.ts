import { Logger } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'
import { SchedulerRegistry } from '@nestjs/schedule'
import type { Item } from 'rss-parser'

import type { RssReader } from '@plusone/rss'
import type { PrismaService } from '@plusone/market-news-trader-persistence'

import type { AnalysisService } from '../analysis/analysis.service'
import type { MarketDataService } from '../market-data/market-data.service'
import type { RecommendationsService } from '../recommendations/recommendations.service'

import { IngestionService } from './ingestion.service'

describe('IngestionService', () => {
  const source = { id: 'source-1', name: 'Example News', feedUrl: 'https://example.com/rss.xml' }
  const item = {
    guid: 'article-1',
    title: 'Market update',
    link: 'https://example.com/article-1',
    contentSnippet: '  Company reports results.  ',
    isoDate: '2026-11-28T12:00:00.000Z',
  } as Item

  function createService(articleCreate = vi.fn().mockResolvedValue({ id: 'article-1' })) {
    const prisma = {
      feedSource: {
        findMany: vi.fn().mockResolvedValue([source]),
        update: vi.fn().mockResolvedValue(source),
      },
      article: { create: articleCreate },
    } as unknown as PrismaService
    const rssReader = { fetchFeedItems: vi.fn().mockResolvedValue([item]) } as unknown as RssReader
    const analysisService = {
      pingModel: vi.fn().mockResolvedValue({
        configuredModel: 'local-model',
        serverModel: 'local-model',
        response: 'Ready.',
        responseTokens: 2,
        inferenceDurationMs: 100,
      }),
      processPendingArticles: vi.fn().mockResolvedValue({ processed: 0, completed: 0, failed: 0 }),
    } as unknown as AnalysisService
    const marketData = { refreshWatchlistQuotes: vi.fn().mockResolvedValue({ checked: 0, updated: 0, failed: 0 }) }
    const marketDataService = marketData as unknown as MarketDataService
    const recommendations = { processPendingTrades: vi.fn().mockResolvedValue({ checked: 0, executed: 0 }) }
    const recommendationService = recommendations as unknown as RecommendationsService
    const schedulerRegistry = new SchedulerRegistry()
    const configService = { get: vi.fn().mockReturnValue(10) } as unknown as ConfigService

    return {
      service: new IngestionService(
        prisma,
        rssReader,
        analysisService,
        marketDataService,
        recommendationService,
        schedulerRegistry,
        configService,
      ),
      prisma,
      rssReader,
      analysisService,
      marketDataService,
      recommendationService,
      schedulerRegistry,
    }
  }

  it('registers the configured interval, starts immediately, and removes the interval on destroy', () => {
    const { service, schedulerRegistry } = createService()
    const run = vi.spyOn(service, 'run').mockResolvedValue({ skipped: false, sourcesProcessed: 0, articlesAdded: 0 })

    service.onModuleInit()

    expect(schedulerRegistry.getIntervals()).toContain('market-news-trader-ingestion')
    expect(run).toHaveBeenCalledOnce()

    service.onModuleDestroy()

    expect(schedulerRegistry.getIntervals()).not.toContain('market-news-trader-ingestion')
  })

  it('does not fail to destroy when the interval was never registered', () => {
    const { service } = createService()

    expect(() => service.onModuleDestroy()).not.toThrow()
  })

  it('stores a parsed article with its source and publication date', async () => {
    const { service, prisma, rssReader, analysisService, marketDataService, recommendationService } = createService()

    await expect(service.run()).resolves.toEqual({ skipped: false, sourcesProcessed: 1, articlesAdded: 1 })
    expect(rssReader.fetchFeedItems).toHaveBeenCalledWith(source.feedUrl, expect.any(Function))
    expect(prisma.article.create).toHaveBeenCalledWith({
      data: {
        feedSourceId: source.id,
        externalId: item.guid,
        title: item.title,
        description: 'Company reports results.',
        url: item.link,
        publishedAt: new Date(item.isoDate as string),
      },
    })
    expect(prisma.feedSource.update).toHaveBeenCalledWith({
      where: { id: source.id },
      data: { lastFetchedAt: expect.any(Date) },
    })
    expect(analysisService.pingModel).toHaveBeenCalledOnce()
    expect(analysisService.processPendingArticles).toHaveBeenCalledOnce()
    expect(marketDataService.refreshWatchlistQuotes).toHaveBeenCalledOnce()
    expect(recommendationService.processPendingTrades).toHaveBeenCalledOnce()
  })

  it('pings Ollama on a cycle with no enabled RSS sources', async () => {
    const { service, prisma, analysisService } = createService()
    vi.mocked(prisma.feedSource.findMany).mockResolvedValue([])

    await service.run()

    expect(analysisService.pingModel).toHaveBeenCalledOnce()
    expect(analysisService.processPendingArticles).toHaveBeenCalledOnce()
  })

  it('logs Ollama ping duration and generation metrics', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined)
    const { service } = createService()

    await service.run()

    expect(log.mock.calls.flat().join(' ')).toMatch(
      /Ollama ping succeeded for configured model 'local-model'.* in \d+ ms; 2 generated token\(s\), 100 ms inference time\./,
    )
    log.mockRestore()
  })

  it('continues ingestion but skips article analysis when the Ollama ping fails', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    const { service, analysisService, rssReader, prisma } = createService()
    vi.mocked(analysisService.pingModel).mockRejectedValue(new Error('connection refused'))

    await expect(service.run()).resolves.toEqual({ skipped: false, sourcesProcessed: 1, articlesAdded: 1 })

    expect(rssReader.fetchFeedItems).toHaveBeenCalledOnce()
    expect(prisma.article.create).toHaveBeenCalledOnce()
    expect(analysisService.processPendingArticles).not.toHaveBeenCalled()
    expect(warn.mock.calls.flat().join(' ')).toContain('Ollama ping failed')
    expect(warn.mock.calls.flat().join(' ')).toMatch(/after \d+ ms/)
    expect(warn.mock.calls.flat().join(' ')).toContain('connection refused')
    warn.mockRestore()
  })

  it('ignores duplicate articles on repeated fetches', async () => {
    const { service } = createService(vi.fn().mockRejectedValue({ code: 'P2002' }))

    await expect(service.run()).resolves.toEqual({ skipped: false, sourcesProcessed: 1, articlesAdded: 0 })
  })

  it('skips malformed entries and non-http links', async () => {
    const { service, prisma, rssReader } = createService()
    vi.mocked(rssReader.fetchFeedItems).mockResolvedValue([
      { title: 'No URL', guid: 'missing-link' } as Item,
      { title: 'Invalid scheme', guid: 'bad-link', link: 'javascript:alert(1)' } as Item,
    ])

    await expect(service.run()).resolves.toEqual({ skipped: false, sourcesProcessed: 1, articlesAdded: 0 })
    expect(prisma.article.create).not.toHaveBeenCalled()
  })

  it('does not mark a failed feed request as fetched', async () => {
    const { service, prisma, rssReader } = createService()
    vi.mocked(rssReader.fetchFeedItems).mockImplementation(async (_url, onWarning) => {
      onWarning?.('Error: Status code 403')
      return []
    })

    await expect(service.run()).resolves.toEqual({ skipped: false, sourcesProcessed: 1, articlesAdded: 0 })
    expect(prisma.feedSource.update).not.toHaveBeenCalled()
  })

  it('prevents overlapping ingestion runs', async () => {
    let resolveFeed: ((items: Array<Item>) => void) | undefined
    const { service, rssReader } = createService()
    vi.mocked(rssReader.fetchFeedItems).mockImplementation(() => new Promise((resolve) => (resolveFeed = resolve)))

    const firstRun = service.run()
    await expect(service.run()).resolves.toEqual({ skipped: true, sourcesProcessed: 0, articlesAdded: 0 })
    resolveFeed?.([])
    await firstRun
  })
})
