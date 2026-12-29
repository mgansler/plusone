export { PrismaService } from './lib/prisma.service'
export { PrismaModule } from './lib/prisma.module'
export { isUniqueConstraintError } from './lib/errors'
import type { Scalars } from '@prisma/orm-sqlite/components/runtime'

import type { Models } from './lib/contract/contract.d.js'

export type { Models }
export type Analysis = Scalars<Models.Analysis>
export type AnalysisSignal = Scalars<Models.AnalysisSignal>
export type Article = Scalars<Models.Article>
export type EventGroup = Scalars<Models.EventGroup>
export type FeedSource = Scalars<Models.FeedSource>
export type MarketQuote = Scalars<Models.MarketQuote>
export type PaperPortfolio = Scalars<Models.PaperPortfolio>
export type PaperPortfolioSnapshot = Scalars<Models.PaperPortfolioSnapshot>
export type PaperPosition = Scalars<Models.PaperPosition>
export type PaperPositionSnapshot = Scalars<Models.PaperPositionSnapshot>
export type PaperTrade = Scalars<Models.PaperTrade>
export type Recommendation = Scalars<Models.Recommendation>
export type WatchlistItem = Scalars<Models.WatchlistItem>
export const AnalysisStatus = { PENDING: 'PENDING', COMPLETED: 'COMPLETED', FAILED: 'FAILED' } as const
export type AnalysisStatus = Models.Analysis['status']
export const RecommendationAction = { BUY: 'BUY', SELL: 'SELL' } as const
export type RecommendationAction = Models.Recommendation['action']
export const SignalSentiment = { BULLISH: 'BULLISH', BEARISH: 'BEARISH', NEUTRAL: 'NEUTRAL' } as const
export type SignalSentiment = Models.AnalysisSignal['sentiment']
export const EventGroupStatus = {
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  EXPIRED: 'EXPIRED',
  CONFLICTED: 'CONFLICTED',
} as const
export type EventGroupStatus = Models.EventGroup['status']
export const TradeSide = { BUY: 'BUY', SELL: 'SELL' } as const
export type TradeSide = Models.PaperTrade['side']

export type PrismaEnv = {
  MARKET_NEWS_TRADER_DATABASE_URL: string
}
