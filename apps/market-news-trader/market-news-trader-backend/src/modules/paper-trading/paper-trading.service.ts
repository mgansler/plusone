import { Inject, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { isUniqueConstraintError, PrismaService } from '@plusone/market-news-trader-persistence'

import { MAX_QUOTE_AGE_MS, MarketDataService } from '../market-data/market-data.service'

import { calculateTradePerformance } from './portfolio-performance'

type RecommendationForPaperTrade = {
  id: string
  action: 'BUY' | 'SELL'
  signal: { symbol: string }
}

function roundToCents(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function percentageOfBasis(value: number, basis: number) {
  return basis > 0 ? roundToCents((value / basis) * 100) : 0
}

function totalInvestedAmount(performanceBySymbol: ReturnType<typeof calculateTradePerformance>) {
  return [...performanceBySymbol.values()].reduce((total, { investedAmount }) => total + investedAmount, 0)
}

function roundQuantity(value: number) {
  return Math.floor((value + Number.EPSILON) * 100_000_000) / 100_000_000
}

@Injectable()
export class PaperTradingService {
  private readonly logger = new Logger(PaperTradingService.name)

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(MarketDataService) private readonly marketData: MarketDataService,
    @Inject(ConfigService) private readonly config: ConfigService,
  ) {}

  async executeRecommendation(recommendation: RecommendationForPaperTrade) {
    const existingTrade = await this.prisma.orm.PaperTrade.where({ recommendationId: recommendation.id }).first()
    if (existingTrade) {
      return existingTrade
    }

    const portfolio = await this.ensurePortfolio()
    const existingPosition = await this.prisma.orm.PaperPosition.where({
      portfolioId: portfolio.id,
      symbol: recommendation.signal.symbol,
    }).first()
    if (recommendation.action === 'SELL' && (!existingPosition || Number(existingPosition.quantity) <= 0)) {
      return null
    }

    const quote = await this.marketData.getQuote(recommendation.signal.symbol)
    if (quote.currency !== portfolio.currency) {
      this.logger.warn(`Cannot simulate ${recommendation.signal.symbol}: quote currency does not match the portfolio.`)
      return null
    }

    try {
      const trade = await this.prisma.db.transaction(async (transaction) => {
        const recordedTrade = await transaction.orm.PaperTrade.where({ recommendationId: recommendation.id }).first()
        if (recordedTrade) {
          return recordedTrade
        }

        const currentPortfolio = await transaction.orm.PaperPortfolio.where({ id: portfolio.id }).first()
        if (!currentPortfolio) {
          return null
        }

        const currentPosition = await transaction.orm.PaperPosition.where({
          portfolioId: portfolio.id,
          symbol: recommendation.signal.symbol,
        }).first()
        let quantity: number
        let total: number
        let nextCash: number

        if (recommendation.action === 'BUY') {
          const cash = Number(currentPortfolio.cash)
          const orderPercent = this.config.get<number>('PAPER_ORDER_PERCENT', 5)
          const maxPositionPercent = this.config.get<number>('PAPER_MAX_POSITION_PERCENT', 20)
          const maxPositionValue = (Number(currentPortfolio.initialBalance) * maxPositionPercent) / 100
          const currentPositionValue = Number(currentPosition?.quantity ?? 0) * quote.price
          const remainingPositionBudget = Math.max(0, maxPositionValue - currentPositionValue)
          const budget = Math.min((cash * orderPercent) / 100, remainingPositionBudget)
          quantity = roundQuantity(budget / quote.price)
          total = roundToCents(quantity * quote.price)
          if (quantity <= 0 || total <= 0 || total > cash || total > remainingPositionBudget) {
            return null
          }
          nextCash = roundToCents(cash - total)

          if (currentPosition) {
            const oldQuantity = Number(currentPosition.quantity)
            const newQuantity = oldQuantity + quantity
            const averagePrice =
              (oldQuantity * Number(currentPosition.averagePrice) + quantity * quote.price) / newQuantity
            await transaction.orm.PaperPosition.where({ id: currentPosition.id }).updateFirst({
              quantity: String(newQuantity),
              averagePrice: String(averagePrice),
            })
          } else {
            await transaction.orm.PaperPosition.create({
              portfolioId: portfolio.id,
              symbol: recommendation.signal.symbol,
              quantity: String(quantity),
              averagePrice: String(quote.price),
            })
          }
        } else {
          if (!currentPosition || Number(currentPosition.quantity) <= 0) {
            return null
          }
          quantity = Number(currentPosition.quantity)
          total = roundToCents(quantity * quote.price)
          nextCash = roundToCents(Number(currentPortfolio.cash) + total)
          await transaction.orm.PaperPosition.where({ id: currentPosition.id }).updateFirst({
            quantity: '0',
            averagePrice: '0',
          })
        }

        await transaction.orm.PaperPortfolio.where({ id: portfolio.id }).updateFirst({ cash: String(nextCash) })
        return transaction.orm.PaperTrade.create({
          portfolioId: portfolio.id,
          recommendationId: recommendation.id,
          symbol: recommendation.signal.symbol,
          side: recommendation.action,
          quantity: String(quantity),
          unitPrice: String(quote.price),
          total: String(total),
          currency: quote.currency,
        })
      })
      if (trade) {
        await this.captureSnapshotSafely()
        const message =
          typeof trade.side === 'string' && typeof trade.symbol === 'string'
            ? `Simulated ${trade.side} ${trade.quantity} ${trade.symbol} at ${trade.unitPrice} ${trade.currency} (total ${trade.total}).`
            : `Simulated ${recommendation.action} recommendation for ${recommendation.signal.symbol}.`
        this.logger.log(message)
      }
      return trade
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        return this.prisma.orm.PaperTrade.where({ recommendationId: recommendation.id }).first()
      }
      throw error
    }
  }

  async getPortfolio() {
    const portfolio = await this.ensurePortfolio()
    const [positions, trades] = await Promise.all([
      this.prisma.orm.PaperPosition.where({ portfolioId: portfolio.id })
        .orderBy((position) => position.symbol.asc())
        .all(),
      this.prisma.orm.PaperTrade.where({ portfolioId: portfolio.id })
        .orderBy((trade) => trade.tradedAt.asc())
        .orderBy((trade) => trade.id.asc())
        .all(),
    ])
    const positionSymbols = positions.filter(({ quantity }) => Number(quantity) > 0).map(({ symbol }) => symbol)
    const quotes = await this.prisma.orm.MarketQuote.where((quote) => quote.symbol.in(positionSymbols)).all()
    const quoteBySymbol = new Map(quotes.map((quote) => [quote.symbol, quote]))
    const performanceBySymbol = calculateTradePerformance(
      trades.map((trade) => ({
        symbol: trade.symbol,
        side: trade.side,
        quantity: Number(trade.quantity),
        unitPrice: Number(trade.unitPrice),
        tradedAt: trade.tradedAt,
      })),
    )
    const investedAmount = totalInvestedAmount(performanceBySymbol)
    let hasCurrentQuotes = true
    let positionsValue = 0

    const positionViews = positions.map((position) => {
      const quantity = Number(position.quantity)
      const averagePrice = Number(position.averagePrice)
      const storedQuote = quoteBySymbol.get(position.symbol)
      const quoteIsCurrent =
        quantity === 0 || (!!storedQuote && Date.now() - storedQuote.fetchedAt.getTime() <= MAX_QUOTE_AGE_MS)
      const currentPrice = quantity > 0 && quoteIsCurrent && storedQuote ? Number(storedQuote.price) : null
      const marketValue = quantity === 0 ? 0 : quantity * (currentPrice ?? averagePrice)
      const unrealizedGain = quantity === 0 ? 0 : currentPrice === null ? null : marketValue - quantity * averagePrice
      const performance = performanceBySymbol.get(position.symbol)
      const realizedGain = performance?.realizedGain ?? 0
      const realizedCostBasis = performance?.realizedCostBasis ?? 0
      const investedAmount = performance?.investedAmount ?? 0
      const unrealizedCostBasis = quantity * averagePrice
      if (!quoteIsCurrent) {
        hasCurrentQuotes = false
      }
      positionsValue += marketValue

      return {
        symbol: position.symbol,
        quantity,
        averagePrice,
        currentPrice,
        marketValue,
        realizedGain: roundToCents(realizedGain),
        realizedGainPercent: percentageOfBasis(realizedGain, realizedCostBasis),
        unrealizedGain,
        unrealizedGainPercent: unrealizedGain === null ? null : percentageOfBasis(unrealizedGain, unrealizedCostBasis),
        totalGain: unrealizedGain === null ? null : roundToCents(realizedGain + unrealizedGain),
        totalGainPercent:
          unrealizedGain === null ? null : percentageOfBasis(realizedGain + unrealizedGain, investedAmount),
        quoteObservedAt: quantity > 0 && quoteIsCurrent && storedQuote ? storedQuote.fetchedAt : null,
      }
    })

    const cash = Number(portfolio.cash)
    const totalValue = roundToCents(cash + positionsValue)
    const initialBalance = Number(portfolio.initialBalance)
    const profitLoss = roundToCents(totalValue - initialBalance)
    return {
      id: portfolio.id,
      currency: portfolio.currency,
      initialBalance,
      cash,
      totalValue,
      profitLoss,
      profitLossPercent: percentageOfBasis(profitLoss, investedAmount),
      hasCurrentQuotes,
      positions: positionViews,
    }
  }

  async getHistory() {
    const portfolio = await this.ensurePortfolio()
    const [snapshots, trades] = await Promise.all([
      this.prisma.orm.PaperPortfolioSnapshot.where({ portfolioId: portfolio.id })
        .include('positions')
        .orderBy((snapshot) => snapshot.capturedAt.asc())
        .all(),
      this.prisma.orm.PaperTrade.where({ portfolioId: portfolio.id })
        .orderBy((trade) => trade.tradedAt.asc())
        .orderBy((trade) => trade.id.asc())
        .all(),
    ])

    return {
      currency: portfolio.currency,
      snapshots: snapshots.map((snapshot) => {
        const snapshotTrades = trades
          .filter((trade) => trade.tradedAt <= snapshot.capturedAt)
          .map((trade) => ({
            symbol: trade.symbol,
            side: trade.side,
            quantity: Number(trade.quantity),
            unitPrice: Number(trade.unitPrice),
            tradedAt: trade.tradedAt,
          }))
        const performanceBySymbol = calculateTradePerformance(snapshotTrades)
        const profitLoss = roundToCents(Number(snapshot.totalValue) - Number(portfolio.initialBalance))
        const investedAmount = totalInvestedAmount(performanceBySymbol)

        return {
          capturedAt: snapshot.capturedAt,
          cash: Number(snapshot.cash),
          totalValue: Number(snapshot.totalValue),
          profitLoss,
          profitLossPercent: percentageOfBasis(profitLoss, investedAmount),
          positions: snapshot.positions.map((position) => {
            const positionProfitLoss = Number(position.profitLoss)
            const investedAmount = performanceBySymbol.get(position.symbol)?.investedAmount ?? 0

            return {
              symbol: position.symbol,
              quantity: Number(position.quantity),
              marketValue: Number(position.marketValue),
              profitLoss: positionProfitLoss,
              profitLossPercent: percentageOfBasis(positionProfitLoss, investedAmount),
            }
          }),
        }
      }),
    }
  }

  async refreshPositionQuotes() {
    if (!this.config.get<string>('FINNHUB_API_KEY')) {
      await this.captureSnapshotSafely()
      return { checked: 0, updated: 0 }
    }

    const positions = (await this.prisma.orm.PaperPosition.select('symbol', 'quantity').all()).filter(
      ({ quantity }) => Number(quantity) > 0,
    )
    let updated = 0
    for (const position of positions) {
      try {
        await this.marketData.getQuote(position.symbol)
        updated++
      } catch (error) {
        this.logger.warn(`Could not refresh the quote for ${position.symbol}: ${this.errorMessage(error)}`)
      }
    }
    await this.captureSnapshotSafely()
    return { checked: positions.length, updated }
  }

  private async captureSnapshotSafely() {
    try {
      await this.captureSnapshot()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      this.logger.warn(`Could not save portfolio history snapshot: ${message}`)
    }
  }

  private async captureSnapshot() {
    const portfolio = await this.ensurePortfolio()
    const [allPositions, trades] = await Promise.all([
      this.prisma.orm.PaperPosition.where({ portfolioId: portfolio.id }).all(),
      this.prisma.orm.PaperTrade.where({ portfolioId: portfolio.id })
        .orderBy((trade) => trade.tradedAt.asc())
        .orderBy((trade) => trade.id.asc())
        .all(),
    ])
    const positions = allPositions.filter(({ quantity }) => Number(quantity) > 0)
    const symbols = new Set([...positions.map(({ symbol }) => symbol), ...trades.map(({ symbol }) => symbol)])
    const positionSymbols = positions.map(({ symbol }) => symbol)
    const quotes = await this.prisma.orm.MarketQuote.where((quote) => quote.symbol.in(positionSymbols)).all()
    const quoteBySymbol = new Map(quotes.map((quote) => [quote.symbol, quote]))
    const now = Date.now()
    if (
      positions.some((position) => {
        const quote = quoteBySymbol.get(position.symbol)
        return !quote || now - quote.fetchedAt.getTime() > MAX_QUOTE_AGE_MS
      })
    ) {
      this.logger.debug('Skipping portfolio history snapshot because an open position has no recent quote.')
      return
    }

    const performanceBySymbol = calculateTradePerformance(
      trades.map((trade) => ({
        symbol: trade.symbol,
        side: trade.side,
        quantity: Number(trade.quantity),
        unitPrice: Number(trade.unitPrice),
        tradedAt: trade.tradedAt,
      })),
    )
    const positionBySymbol = new Map(positions.map((position) => [position.symbol, position]))
    const snapshotPositions = [...symbols].sort().map((symbol) => {
      const position = positionBySymbol.get(symbol)
      const quantity = Number(position?.quantity ?? 0)
      const averagePrice = Number(position?.averagePrice ?? 0)
      const quote = quoteBySymbol.get(symbol)
      const marketValue = quantity * Number(quote?.price ?? 0)
      const realizedGain = performanceBySymbol.get(symbol)?.realizedGain ?? 0

      return {
        symbol,
        quantity: String(quantity),
        marketValue: String(marketValue),
        profitLoss: String(roundToCents(realizedGain + marketValue - quantity * averagePrice)),
      }
    })
    const cash = Number(portfolio.cash)
    const totalValue = roundToCents(
      cash + snapshotPositions.reduce((sum, position) => sum + Number(position.marketValue), 0),
    )

    await this.prisma.db.transaction(async (tx) => {
      const snapshot = await tx.orm.PaperPortfolioSnapshot.create({
        portfolioId: portfolio.id,
        capturedAt: new Date(),
        cash: String(cash),
        totalValue: String(totalValue),
      })
      if (snapshotPositions.length > 0) {
        await tx.orm.PaperPositionSnapshot.createAll(
          snapshotPositions.map((position) => ({ ...position, snapshotId: snapshot.id })),
        )
      }
    })
  }

  async getTrades() {
    const portfolio = await this.ensurePortfolio()
    const trades = await this.prisma.orm.PaperTrade.where({ portfolioId: portfolio.id })
      .orderBy((trade) => trade.tradedAt.desc())
      .limit(200)
      .all()
    return trades.map((trade) => ({
      ...trade,
      quantity: Number(trade.quantity),
      unitPrice: Number(trade.unitPrice),
      total: Number(trade.total),
    }))
  }

  private ensurePortfolio() {
    const startingCash = this.config.get<number>('PAPER_STARTING_CASH', 10_000)
    return this.prisma.orm.PaperPortfolio.upsert({
      create: {
        id: 'paper',
        currency: 'USD',
        initialBalance: String(startingCash),
        cash: String(startingCash),
      },
      update: {},
      conflictOn: ['id'],
    })
  }

  private errorMessage(error: unknown) {
    return error instanceof Error ? error.message : String(error)
  }
}
