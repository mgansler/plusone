import type { ConfigService } from '@nestjs/config'

import { createPrismaMock } from '../../test/prisma-mock'
import type { MarketDataService } from '../market-data/market-data.service'

import { PaperTradingService } from './paper-trading.service'

describe('PaperTradingService', () => {
  const portfolio = { id: 'paper', currency: 'USD', initialBalance: 10_000, cash: 10_000 }

  function createService(
    options: {
      position?: unknown
      initialCash?: number
      storedTrade?: unknown
      openPositions?: Array<{ symbol: string; quantity?: number; averagePrice?: number }>
      trades?: Array<{
        id: string
        symbol: string
        side: 'BUY' | 'SELL'
        quantity: number
        unitPrice: number
        tradedAt: Date
      }>
      quotes?: Array<{ symbol: string; price: number; fetchedAt: Date }>
      snapshots?: Array<{
        capturedAt: Date
        cash: number
        totalValue: number
        positions: Array<{ symbol: string; quantity: number; marketValue: number; profitLoss: number }>
      }>
    } = {},
  ) {
    const tx = {
      paperTrade: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'trade-1' }),
      },
      paperPortfolio: {
        findUnique: vi.fn().mockResolvedValue({ ...portfolio, cash: options.initialCash ?? portfolio.cash }),
        update: vi.fn().mockResolvedValue({}),
      },
      paperPosition: {
        findUnique: vi.fn().mockResolvedValue(options.position ?? null),
        findMany: vi.fn().mockResolvedValue(options.openPositions ?? []),
        create: vi.fn().mockResolvedValue({ id: 'position-1' }),
        update: vi.fn().mockResolvedValue({}),
      },
    }
    const legacyPrisma = {
      paperTrade: {
        findUnique: vi.fn().mockResolvedValue(options.storedTrade ?? null),
        findMany: vi.fn().mockResolvedValue(options.trades ?? []),
      },
      paperPortfolio: {
        upsert: vi.fn().mockResolvedValue({ ...portfolio, cash: options.initialCash ?? portfolio.cash }),
      },
      paperPosition: {
        findUnique: vi.fn().mockResolvedValue(options.position ?? null),
        findMany: vi.fn().mockResolvedValue(options.openPositions ?? []),
      },
      marketQuote: { findMany: vi.fn().mockResolvedValue(options.quotes ?? []) },
      paperPortfolioSnapshot: {
        create: vi.fn().mockResolvedValue({ id: 'snapshot-1' }),
        findMany: vi.fn().mockResolvedValue(options.snapshots ?? []),
      },
      paperPositionSnapshot: { createMany: vi.fn() },
    }
    const prisma = createPrismaMock(legacyPrisma, { transactionDelegates: tx })
    const marketData = {
      getQuote: vi.fn().mockResolvedValue({ symbol: 'AAPL', price: 100, currency: 'USD', observedAt: new Date() }),
    } as unknown as MarketDataService
    const config = {
      get: vi.fn((key: string, defaultValue?: number) => {
        if (key === 'PAPER_ORDER_PERCENT') return 10
        if (key === 'PAPER_MAX_POSITION_PERCENT') return 20
        if (key === 'PAPER_STARTING_CASH') return defaultValue ?? 10_000
        if (key === 'FINNHUB_API_KEY') return 'test-key'
        return defaultValue
      }),
    } as unknown as ConfigService

    return { service: new PaperTradingService(prisma, marketData, config), prisma: legacyPrisma, marketData, tx }
  }

  it('uses the configured cash percentage for idempotent BUY trades', async () => {
    const { service, marketData, tx } = createService()

    await service.executeRecommendation({ id: 'recommendation-1', action: 'BUY', signal: { symbol: 'AAPL' } })

    expect(marketData.getQuote).toHaveBeenCalledWith('AAPL')
    expect(tx.paperPosition.create).toHaveBeenCalledWith({
      data: { portfolioId: 'paper', symbol: 'AAPL', quantity: '10', averagePrice: '100' },
    })
    expect(tx.paperPortfolio.update).toHaveBeenCalledWith({ where: { id: 'paper' }, data: { cash: '9000' } })
    expect(tx.paperTrade.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        recommendationId: 'recommendation-1',
        side: 'BUY',
        quantity: '10',
        total: '1000',
      }),
    })
  })

  it('limits a buy to the remaining per-symbol allocation', async () => {
    const { service, tx } = createService({
      initialCash: 8_000,
      position: { id: 'position-1', quantity: 18, averagePrice: 100 },
    })

    await service.executeRecommendation({ id: 'recommendation-1', action: 'BUY', signal: { symbol: 'AAPL' } })

    expect(tx.paperPosition.update).toHaveBeenCalledWith({
      where: { id: 'position-1' },
      data: { quantity: '20', averagePrice: '100' },
    })
    expect(tx.paperPortfolio.update).toHaveBeenCalledWith({ where: { id: 'paper' }, data: { cash: '7800' } })
    expect(tx.paperTrade.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ recommendationId: 'recommendation-1', side: 'BUY', quantity: '2', total: '200' }),
    })
  })

  it('does not buy when the per-symbol allocation is already full', async () => {
    const { service, tx } = createService({
      initialCash: 8_000,
      position: { id: 'position-1', quantity: 20, averagePrice: 100 },
    })

    await expect(
      service.executeRecommendation({ id: 'recommendation-2', action: 'BUY', signal: { symbol: 'AAPL' } }),
    ).resolves.toBeNull()

    expect(tx.paperPosition.update).not.toHaveBeenCalled()
    expect(tx.paperPortfolio.update).not.toHaveBeenCalled()
    expect(tx.paperTrade.create).not.toHaveBeenCalled()
  })

  it('sells the full position and updates cash and cost basis', async () => {
    const { service, tx } = createService({
      initialCash: 2_000,
      position: { id: 'position-1', quantity: 5, averagePrice: 80 },
    })

    await service.executeRecommendation({ id: 'recommendation-2', action: 'SELL', signal: { symbol: 'AAPL' } })

    expect(tx.paperPosition.update).toHaveBeenCalledWith({
      where: { id: 'position-1' },
      data: { quantity: '0', averagePrice: '0' },
    })
    expect(tx.paperPortfolio.update).toHaveBeenCalledWith({ where: { id: 'paper' }, data: { cash: '2500' } })
    expect(tx.paperTrade.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ side: 'SELL', quantity: '5', total: '500' }),
    })
  })

  it('does not request a quote or create a trade when there is no position to sell', async () => {
    const { service, marketData, tx } = createService()

    await expect(
      service.executeRecommendation({ id: 'recommendation-3', action: 'SELL', signal: { symbol: 'AAPL' } }),
    ).resolves.toBeNull()
    expect(marketData.getQuote).not.toHaveBeenCalled()
    expect(tx.paperTrade.create).not.toHaveBeenCalled()
  })

  it('reports portfolio and position gain including realized and unrealized performance', async () => {
    const { service } = createService({
      initialCash: 9_220,
      openPositions: [{ symbol: 'AAPL', quantity: 8, averagePrice: 100 }],
      trades: [
        { id: 'buy', symbol: 'AAPL', side: 'BUY', quantity: 10, unitPrice: 100, tradedAt: new Date('2026-01-01') },
        { id: 'sell', symbol: 'AAPL', side: 'SELL', quantity: 2, unitPrice: 110, tradedAt: new Date('2026-01-02') },
      ],
      quotes: [{ symbol: 'AAPL', price: 120, fetchedAt: new Date() }],
    })

    await expect(service.getPortfolio()).resolves.toMatchObject({
      cash: 9_220,
      totalValue: 10_180,
      profitLoss: 180,
      profitLossPercent: 18,
      positions: [
        {
          symbol: 'AAPL',
          marketValue: 960,
          realizedGain: 20,
          realizedGainPercent: 10,
          unrealizedGain: 160,
          unrealizedGainPercent: 20,
          totalGain: 180,
          totalGainPercent: 18,
        },
      ],
    })
  })

  it('keeps realized performance visible after a position is closed', async () => {
    const { service } = createService({
      initialCash: 10_200,
      openPositions: [{ symbol: 'AAPL', quantity: 0, averagePrice: 0 }],
      trades: [
        { id: 'buy', symbol: 'AAPL', side: 'BUY', quantity: 10, unitPrice: 100, tradedAt: new Date('2026-01-01') },
        { id: 'sell', symbol: 'AAPL', side: 'SELL', quantity: 10, unitPrice: 120, tradedAt: new Date('2026-01-02') },
      ],
    })

    await expect(service.getPortfolio()).resolves.toMatchObject({
      totalValue: 10_200,
      profitLoss: 200,
      profitLossPercent: 20,
      positions: [
        {
          symbol: 'AAPL',
          quantity: 0,
          marketValue: 0,
          realizedGain: 200,
          realizedGainPercent: 20,
          unrealizedGain: 0,
          unrealizedGainPercent: 0,
          totalGain: 200,
          totalGainPercent: 20,
        },
      ],
    })
  })

  it('returns saved portfolio and position history in chronological order', async () => {
    const capturedAt = new Date('2026-01-01T12:00:00Z')
    const { service } = createService({
      snapshots: [
        {
          capturedAt,
          cash: 9_000,
          totalValue: 10_100,
          positions: [{ symbol: 'AAPL', quantity: 10, marketValue: 1_100, profitLoss: 100 }],
        },
      ],
      trades: [
        { id: 'buy', symbol: 'AAPL', side: 'BUY', quantity: 10, unitPrice: 100, tradedAt: new Date('2026-01-01') },
      ],
    })

    await expect(service.getHistory()).resolves.toEqual({
      currency: 'USD',
      snapshots: [
        {
          capturedAt,
          cash: 9_000,
          totalValue: 10_100,
          profitLoss: 100,
          profitLossPercent: 10,
          positions: [{ symbol: 'AAPL', quantity: 10, marketValue: 1_100, profitLoss: 100, profitLossPercent: 10 }],
        },
      ],
    })
  })

  it('saves a portfolio snapshot when open positions have recent quotes', async () => {
    const { service, prisma } = createService({
      initialCash: 9_800,
      openPositions: [{ symbol: 'AAPL', quantity: 2, averagePrice: 80 }],
      trades: [
        { id: 'buy', symbol: 'AAPL', side: 'BUY', quantity: 2, unitPrice: 80, tradedAt: new Date('2026-01-01') },
      ],
      quotes: [{ symbol: 'AAPL', price: 100, fetchedAt: new Date() }],
    })

    await service.refreshPositionQuotes()

    expect(prisma.paperPortfolioSnapshot.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ portfolioId: 'paper', cash: '9800', totalValue: '10000' }),
    })
    expect(prisma.paperPositionSnapshot.createMany).toHaveBeenCalledWith({
      data: [
        {
          snapshotId: 'snapshot-1',
          symbol: 'AAPL',
          quantity: '2',
          marketValue: '200',
          profitLoss: '40',
        },
      ],
    })
  })

  it('skips portfolio snapshots when an open position has no recent quote', async () => {
    const { service, prisma } = createService({ openPositions: [{ symbol: 'AAPL', quantity: 2, averagePrice: 80 }] })

    await service.refreshPositionQuotes()

    expect(prisma.paperPortfolioSnapshot.create).not.toHaveBeenCalled()
  })

  it('returns an existing trade without changing the portfolio again', async () => {
    const storedTrade = { id: 'trade-1' }
    const { service, marketData, tx } = createService({ storedTrade })

    await expect(
      service.executeRecommendation({ id: 'recommendation-1', action: 'BUY', signal: { symbol: 'AAPL' } }),
    ).resolves.toBe(storedTrade)
    expect(marketData.getQuote).not.toHaveBeenCalled()
    expect(tx.paperTrade.create).not.toHaveBeenCalled()
  })

  it('refreshes quotes for open positions when Finnhub is configured', async () => {
    const { service, marketData } = createService({
      openPositions: [{ symbol: 'AAPL', quantity: 2, averagePrice: 80 }],
    })

    await expect(service.refreshPositionQuotes()).resolves.toEqual({ checked: 1, updated: 1 })
    expect(marketData.getQuote).toHaveBeenCalledWith('AAPL')
  })
})
