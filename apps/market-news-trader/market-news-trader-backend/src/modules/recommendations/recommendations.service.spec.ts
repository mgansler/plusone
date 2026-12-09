import type { ConfigService } from '@nestjs/config'

import type { PrismaService } from '@plusone/market-news-trader-persistence'

import type { PaperTradingService } from '../paper-trading/paper-trading.service'
import type { MarketDataService } from '../market-data/market-data.service'

import { RecommendationsService } from './recommendations.service'

describe('RecommendationsService', () => {
  const signals = [
    {
      id: 'signal-aapl',
      symbol: 'AAPL',
      sentiment: 'BULLISH',
      confidence: 0.75,
      rationale: 'Revenue exceeded expectations.',
    },
    {
      id: 'signal-low-confidence',
      symbol: 'AAPL',
      sentiment: 'BULLISH',
      confidence: 0.74,
      rationale: 'Confidence is below the configured threshold.',
    },
    {
      id: 'signal-neutral',
      symbol: 'AAPL',
      sentiment: 'NEUTRAL',
      confidence: 0.99,
      rationale: 'The impact is unclear.',
    },
    {
      id: 'signal-unlisted',
      symbol: 'MSFT',
      sentiment: 'BEARISH',
      confidence: 0.99,
      rationale: 'MSFT is not on the watchlist.',
    },
    {
      id: 'signal-sell',
      symbol: 'AAPL',
      sentiment: 'BEARISH',
      confidence: 0.9,
      rationale: 'Demand is weakening.',
    },
  ]

  function createService(
    options: {
      status?: string
      pending?: Array<unknown>
      historical?: Array<{ id: string; signals: Array<(typeof signals)[number]> }>
      analysisSignals?: Array<(typeof signals)[number]>
      matchConfidence?: number
      samePublisher?: boolean
      matureEvent?: boolean
      readyEvent?: boolean
      watchlistSymbols?: Array<string>
      symbolSupported?: boolean
    } = {},
  ) {
    type TestSignal = (typeof signals)[number] & {
      eventGroupId: string | null
      analysis: {
        event: string
        summary: string
        article: {
          id: string
          title: string
          url: string
          publishedAt: Date
          feedSourceId: string
          feedSource: { name: string; feedUrl: string }
        }
      }
    }
    type TestGroup = {
      id: string
      symbol: string
      event: string
      status: 'PENDING' | 'CONFIRMED' | 'EXPIRED' | 'CONFLICTED'
      expiresAt: Date
      createdAt: Date
      signalIds: Array<string>
    }
    const groups: Array<TestGroup> = []
    const signalStore = new Map<string, TestSignal>()
    const toSignals = (items: Array<(typeof signals)[number]>, sourceIndex = 0): Array<TestSignal> =>
      items.map((signal, index) => {
        const sourceIndexForSignal = options.samePublisher ? sourceIndex : sourceIndex + index
        const source = `https://publisher-${sourceIndexForSignal}.example/feed`
        const enriched: TestSignal = {
          ...signal,
          eventGroupId: null,
          analysis: {
            event: 'AAPL quarterly revenue exceeded expectations',
            summary: 'The company reported higher quarterly revenue.',
            article: {
              id: `article-${signal.id}`,
              title: `${signal.symbol} quarterly results`,
              url: `https://publisher-${sourceIndexForSignal}.example/${signal.id}`,
              publishedAt: new Date('2026-11-29T10:00:00Z'),
              feedSourceId: `source-${sourceIndexForSignal}`,
              feedSource: { name: `Publisher ${sourceIndexForSignal}`, feedUrl: source },
            },
          },
        }
        signalStore.set(enriched.id, enriched)
        return enriched
      })
    const inputSignals = toSignals(options.analysisSignals ?? signals)
    if ((options.matureEvent || options.readyEvent) && inputSignals[0]) {
      inputSignals[0].eventGroupId = 'event-mature'
      groups.push({
        id: 'event-mature',
        symbol: inputSignals[0].symbol,
        event: inputSignals[0].analysis.event,
        status: options.matureEvent ? 'PENDING' : 'EXPIRED',
        expiresAt: new Date(Date.now() - 1_000),
        createdAt: new Date(Date.now() - 25 * 60 * 60 * 1_000),
        signalIds: [inputSignals[0].id],
      })
    }
    const groupWithSignals = (group: TestGroup) => ({
      ...group,
      signals: group.signalIds
        .map((id) => signalStore.get(id))
        .filter((signal): signal is TestSignal => Boolean(signal)),
      recommendation: null,
    })
    const eventMatcher = {
      findMatchingEvent: vi.fn(async ({ candidates }: { candidates: Array<{ id: string }> }) => ({
        eventGroupId: candidates[0]?.id ?? null,
        confidence: options.matchConfidence ?? 0.95,
      })),
    }
    const watchlistItem = {
      findMany: vi.fn().mockResolvedValue((options.watchlistSymbols ?? ['AAPL']).map((symbol) => ({ symbol }))),
    }
    const prisma = {
      analysis: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'analysis-1',
          status: options.status ?? 'COMPLETED',
          signals: inputSignals,
        }),
        findMany: vi.fn().mockImplementation(async () =>
          (options.historical ?? []).map((analysis, index) => ({
            ...analysis,
            signals: toSignals(analysis.signals, index + 10),
          })),
        ),
      },
      watchlistItem,
      eventGroup: {
        findMany: vi
          .fn()
          .mockImplementation(
            async ({ where }: { where?: { symbol?: string; status?: string | { in?: Array<string> } } } = {}) => {
              const statuses = typeof where?.status === 'string' ? [where.status] : where?.status?.in
              return groups
                .filter(
                  (group) =>
                    (!where?.symbol || group.symbol === where.symbol) && (!statuses || statuses.includes(group.status)),
                )
                .map(groupWithSignals)
            },
          ),
        create: vi.fn().mockImplementation(async ({ data }) => {
          const group: TestGroup = {
            id: `event-${groups.length + 1}`,
            symbol: data.symbol,
            event: data.event,
            status: 'PENDING',
            expiresAt: data.expiresAt,
            createdAt: new Date(),
            signalIds: [],
          }
          groups.push(group)
          return group
        }),
        update: vi.fn().mockImplementation(async ({ where, data }) => {
          const group = groups.find(({ id }) => id === where.id)
          if (!group) throw new Error('Missing test event group')
          group.status = data.status
          return group
        }),
        updateMany: vi.fn().mockImplementation(async ({ where, data }) => {
          const group = groups.find(({ id, status }) => id === where.id && status === where.status)
          if (!group) return { count: 0 }
          group.status = data.status
          return { count: 1 }
        }),
        findUnique: vi.fn().mockImplementation(async ({ where }) => {
          const group = groups.find(({ id }) => id === where.id)
          return group ? groupWithSignals(group) : null
        }),
      },
      analysisSignal: {
        update: vi.fn().mockImplementation(async ({ where, data }) => {
          const signal = signalStore.get(where.id)
          if (!signal) throw new Error('Missing test signal')
          signal.eventGroupId = data.eventGroupId
          const group = groups.find(({ id }) => id === data.eventGroupId)
          if (group && !group.signalIds.includes(signal.id)) group.signalIds.push(signal.id)
          return signal
        }),
        findMany: vi.fn().mockImplementation(async ({ where }) => {
          const group = groups.find(({ id }) => id === where.eventGroupId)
          return group ? groupWithSignals(group).signals : []
        }),
      },
      recommendation: {
        upsert: vi
          .fn()
          .mockImplementation(({ create }) => Promise.resolve({ id: `rec-${create.signalId}`, ...create })),
        findMany: vi.fn().mockResolvedValue(options.pending ?? []),
      },
    } as unknown as PrismaService
    const paperTrading = {
      executeRecommendation: vi.fn().mockResolvedValue({ id: 'trade-1' }),
      refreshPositionQuotes: vi.fn().mockResolvedValue({ checked: 0, updated: 0 }),
    } as unknown as PaperTradingService
    const marketData = {
      findSymbol: vi
        .fn()
        .mockResolvedValue(
          options.symbolSupported === false ? null : { symbol: 'AAPL', description: 'Apple Inc', type: 'Common Stock' },
        ),
    } as unknown as MarketDataService
    const config = {
      get: vi.fn((key: string, defaultValue?: number) => {
        if (key === 'MIN_RECOMMENDATION_CONFIDENCE') return 0.75
        if (key === 'EVENT_MATCH_CONFIDENCE') return 0.85
        if (key === 'EVENT_MATCH_LOOKBACK_DAYS') return 7
        if (key === 'EVENT_CORROBORATION_HOURS') return 24
        return defaultValue
      }),
    } as unknown as ConfigService

    return {
      service: new RecommendationsService(prisma, paperTrading, config, eventMatcher, marketData),
      prisma,
      paperTrading,
      marketData,
      eventMatcher,
      watchlistItem,
    }
  }

  it('creates only watchlisted directional signals meeting the confidence threshold', async () => {
    const { service, prisma, paperTrading } = createService({ analysisSignals: signals.slice(0, 4) })

    await expect(service.createFromAnalysis('analysis-1')).resolves.toEqual({ eligible: 1 })
    expect(prisma.eventGroup.create).toHaveBeenCalledOnce()
    expect(prisma.recommendation.upsert).not.toHaveBeenCalled()
    expect(paperTrading.executeRecommendation).not.toHaveBeenCalled()
  })

  it('does not create recommendations for symbols absent from the Finnhub directory', async () => {
    const { service, prisma, paperTrading, marketData } = createService({
      analysisSignals: [signals[0]],
      symbolSupported: false,
    })

    await expect(service.createFromAnalysis('analysis-1')).resolves.toEqual({ eligible: 0 })

    expect(marketData.findSymbol).toHaveBeenCalledWith('AAPL')
    expect(prisma.eventGroup.create).not.toHaveBeenCalled()
    expect(paperTrading.executeRecommendation).not.toHaveBeenCalled()
  })

  it('waits for independent-source confirmation before creating a paper trade', async () => {
    const { service, paperTrading } = createService({ analysisSignals: [signals[0]] })

    await service.createFromAnalysis('analysis-1')

    expect(paperTrading.executeRecommendation).not.toHaveBeenCalled()
  })

  it('creates one trade after a second independent publisher confirms the same event', async () => {
    const secondSourceSignal = { ...signals[0], id: 'signal-aapl-second' }
    const { service, prisma, paperTrading, eventMatcher } = createService({
      analysisSignals: [signals[0], secondSourceSignal],
    })

    await expect(service.createFromAnalysis('analysis-1')).resolves.toEqual({ eligible: 2 })

    expect(eventMatcher.findMatchingEvent).toHaveBeenCalledOnce()
    expect(prisma.eventGroup.create).toHaveBeenCalledOnce()
    expect(prisma.eventGroup.update).toHaveBeenCalledWith({
      where: { id: 'event-1' },
      data: { status: 'CONFIRMED' },
    })
    expect(prisma.recommendation.upsert).toHaveBeenCalledOnce()
    expect(prisma.recommendation.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { eventGroupId: 'event-1' },
        create: expect.objectContaining({ signalId: 'signal-aapl', action: 'BUY' }),
      }),
    )
    expect(paperTrading.executeRecommendation).toHaveBeenCalledOnce()
  })

  it('does not count multiple feeds from the same publisher as corroboration', async () => {
    const { service, prisma, paperTrading } = createService({
      analysisSignals: [signals[0], { ...signals[0], id: 'signal-aapl-same-publisher' }],
      samePublisher: true,
    })

    await service.createFromAnalysis('analysis-1')

    expect(prisma.recommendation.upsert).not.toHaveBeenCalled()
    expect(paperTrading.executeRecommendation).not.toHaveBeenCalled()
  })

  it('blocks an event when independent reports disagree on direction', async () => {
    const { service, prisma, paperTrading } = createService({
      analysisSignals: [signals[0], { ...signals[0], id: 'signal-aapl-opposing', sentiment: 'BEARISH' }],
    })

    await service.createFromAnalysis('analysis-1')

    expect(prisma.eventGroup.update).toHaveBeenCalledWith({
      where: { id: 'event-1' },
      data: { status: 'CONFLICTED' },
    })
    expect(prisma.recommendation.upsert).not.toHaveBeenCalled()
    expect(paperTrading.executeRecommendation).not.toHaveBeenCalled()
  })

  it('does not create another group when Ollama cannot confidently match recent events', async () => {
    const { service, prisma, paperTrading } = createService({
      analysisSignals: [signals[0], { ...signals[0], id: 'signal-aapl-uncertain' }],
      matchConfidence: 0.6,
    })

    await service.createFromAnalysis('analysis-1')

    expect(prisma.eventGroup.create).toHaveBeenCalledOnce()
    expect(prisma.recommendation.upsert).not.toHaveBeenCalled()
    expect(paperTrading.executeRecommendation).not.toHaveBeenCalled()
  })

  it('releases an unconfirmed single-source event after its waiting period', async () => {
    const { service, paperTrading } = createService({ analysisSignals: [signals[0]], matureEvent: true })

    await expect(service.processPendingTrades()).resolves.toMatchObject({ releasedEvents: 1 })

    expect(paperTrading.executeRecommendation).toHaveBeenCalledOnce()
    expect(paperTrading.executeRecommendation).toHaveBeenCalledWith({
      id: 'rec-signal-aapl',
      action: 'BUY',
      signal: { symbol: 'AAPL' },
    })
  })

  it('retries a ready event when its ticker is added to the watchlist later', async () => {
    const { service, paperTrading, watchlistItem } = createService({
      analysisSignals: [signals[0]],
      readyEvent: true,
      watchlistSymbols: [],
    })

    await service.processPendingTrades()
    expect(paperTrading.executeRecommendation).not.toHaveBeenCalled()

    watchlistItem.findMany.mockResolvedValue([{ symbol: 'AAPL' }])
    await service.processPendingTrades()

    expect(paperTrading.executeRecommendation).toHaveBeenCalledOnce()
  })

  it('does not create recommendations from incomplete analyses', async () => {
    const { service, prisma } = createService({ status: 'FAILED' })

    await expect(service.createFromAnalysis('analysis-1')).resolves.toEqual({ eligible: 0 })
    expect(prisma.recommendation.upsert).not.toHaveBeenCalled()
  })

  it('rechecks older completed signals against the current watchlist and confidence threshold', async () => {
    const { service, prisma, paperTrading } = createService({
      historical: [
        {
          id: 'analysis-old',
          signals: [signals[0], signals[1], signals[2], signals[3]],
        },
      ],
    })

    await expect(service.recheckHistoricalSignals()).resolves.toEqual({
      analysesChecked: 1,
      signalsChecked: 4,
      eligibleSignals: 1,
      failedAnalyses: 0,
    })
    expect(prisma.analysis.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'COMPLETED', signals: expect.any(Object) } }),
    )
    expect(prisma.eventGroup.create).toHaveBeenCalledOnce()
    expect(prisma.recommendation.upsert).not.toHaveBeenCalled()
    expect(paperTrading.executeRecommendation).not.toHaveBeenCalled()
  })

  it('returns an empty result when there are no historical signals to recheck', async () => {
    const { service, prisma } = createService()

    await expect(service.recheckHistoricalSignals()).resolves.toEqual({
      analysesChecked: 0,
      signalsChecked: 0,
      eligibleSignals: 0,
      failedAnalyses: 0,
    })
    expect(prisma.watchlistItem.findMany).not.toHaveBeenCalled()
  })

  it('rechecks watchlist membership and confidence before retrying pending trades', async () => {
    const pending = [
      {
        id: 'rec-1',
        action: 'BUY',
        signal: { symbol: 'AAPL', sentiment: 'BULLISH', confidence: 0.8 },
      },
      {
        id: 'rec-2',
        action: 'BUY',
        signal: { symbol: 'MSFT', sentiment: 'BULLISH', confidence: 0.9 },
      },
    ]
    const { service, paperTrading } = createService({ pending })

    await expect(service.processPendingTrades()).resolves.toEqual({
      checked: 2,
      executed: 1,
      releasedEvents: 0,
      quotesUpdated: 0,
    })
    expect(paperTrading.executeRecommendation).toHaveBeenCalledOnce()
    expect(paperTrading.executeRecommendation).toHaveBeenCalledWith({
      id: 'rec-1',
      action: 'BUY',
      signal: { symbol: 'AAPL' },
    })
  })

  it('keeps recommendations pending when the quote provider is unavailable', async () => {
    const pending = [
      {
        id: 'rec-1',
        action: 'BUY',
        signal: { symbol: 'AAPL', sentiment: 'BULLISH', confidence: 0.9 },
      },
    ]
    const { service, paperTrading } = createService({ pending })
    vi.mocked(paperTrading.executeRecommendation).mockRejectedValue(new Error('quote service unavailable'))

    await expect(service.processPendingTrades()).resolves.toEqual({
      checked: 1,
      executed: 0,
      releasedEvents: 0,
      quotesUpdated: 0,
    })
  })

  it('does not execute an existing pending recommendation if Finnhub no longer recognizes its symbol', async () => {
    const pending = [
      {
        id: 'rec-1',
        action: 'BUY',
        signal: { symbol: 'AAPL', sentiment: 'BULLISH', confidence: 0.9 },
      },
    ]
    const { service, paperTrading } = createService({ pending, symbolSupported: false })

    await expect(service.processPendingTrades()).resolves.toEqual({
      checked: 1,
      executed: 0,
      releasedEvents: 0,
      quotesUpdated: 0,
    })
    expect(paperTrading.executeRecommendation).not.toHaveBeenCalled()
  })

  it('does not create recommendations from legacy event groups with unrecognized symbols', async () => {
    const { service, prisma, paperTrading } = createService({
      analysisSignals: [signals[0]],
      readyEvent: true,
      symbolSupported: false,
    })

    await service.processPendingTrades()

    expect(prisma.recommendation.upsert).not.toHaveBeenCalled()
    expect(paperTrading.executeRecommendation).not.toHaveBeenCalled()
  })
})
