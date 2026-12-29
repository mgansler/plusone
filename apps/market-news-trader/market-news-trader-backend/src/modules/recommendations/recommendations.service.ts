import { Inject, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { PrismaService } from '@plusone/market-news-trader-persistence'

import type { EventMatcher } from '../analysis/analysis-result.schema'
import { EVENT_MATCHER } from '../analysis/analysis-result.schema'
import { MarketDataService } from '../market-data/market-data.service'
import { PaperTradingService } from '../paper-trading/paper-trading.service'

type RecommendationSignal = {
  id: string
  symbol: string
  sentiment: string
  confidence: number
  rationale: string
  eventGroupId: string | null
  recommendation?: unknown
  analysis: {
    event: string | null
    summary: string | null
    article: {
      id: string
      title: string
      url: string
      publishedAt: Date | null
      feedSourceId: string
      feedSource: { name: string; feedUrl: string } | null
    }
  }
}

function hasRecommendationSignal(value: unknown): value is RecommendationSignal {
  if (typeof value !== 'object' || value === null || !('analysis' in value)) {
    return false
  }
  const analysis = value.analysis
  return typeof analysis === 'object' && analysis !== null && 'article' in analysis && analysis.article !== null
}

@Injectable()
export class RecommendationsService {
  private readonly logger = new Logger(RecommendationsService.name)

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PaperTradingService) private readonly paperTrading: PaperTradingService,
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(EVENT_MATCHER) private readonly eventMatcher: EventMatcher,
    @Inject(MarketDataService) private readonly marketData: MarketDataService,
  ) {}

  async findAll() {
    const [recommendations, watchlist] = await Promise.all([
      this.prisma.orm.Recommendation.include('signal', (signal) =>
        signal.include('analysis', (analysis) =>
          analysis.include('article', (article) =>
            article.include('feedSource', (source) => source.select('name', 'feedUrl')),
          ),
        ),
      )
        .include('eventGroup', (group) =>
          group.include('signals', (signals) =>
            signals.include('analysis', (analysis) =>
              analysis.include('article', (article) =>
                article.include('feedSource', (source) => source.select('name', 'feedUrl')),
              ),
            ),
          ),
        )
        .include('paperTrade')
        .orderBy((recommendation) => recommendation.createdAt.desc())
        .limit(200)
        .all(),
      this.prisma.orm.WatchlistItem.select('symbol', 'companyName').all(),
    ])
    const companyNames = new Map(watchlist.map(({ symbol, companyName }) => [symbol, companyName]))

    return recommendations.flatMap(({ signal, eventGroup, paperTrade, ...recommendation }) => {
      if (!hasRecommendationSignal(signal)) {
        return []
      }
      const eventSignals = eventGroup?.signals ?? [signal]
      const sourceArticles = eventSignals.flatMap((eventSignal) => {
        const analysis = eventSignal?.analysis
        const article = analysis?.article
        if (!eventSignal || !analysis || !article) {
          return []
        }
        return [
          {
            title: article.title,
            url: article.url,
            sourceName: article.feedSource?.name ?? '',
            sentiment: eventSignal.sentiment,
            confidence: eventSignal.confidence,
          },
        ]
      })
      const sourceKeys = eventSignals.flatMap((eventSignal) => {
        const article = eventSignal?.analysis?.article
        return article ? [this.publisherKey(article.feedSource?.feedUrl ?? article.url)] : []
      })

      return {
        ...recommendation,
        symbol: signal.symbol,
        companyName: companyNames.get(signal.symbol) ?? null,
        confidence: signal.confidence,
        articleTitle: signal.analysis.article.title,
        articleUrl: signal.analysis.article.url,
        event: eventGroup?.event ?? signal.analysis.event,
        sourceCount: new Set(sourceKeys).size,
        sources: sourceArticles,
        paperTrade: paperTrade
          ? {
              ...paperTrade,
              quantity: Number(paperTrade.quantity),
              unitPrice: Number(paperTrade.unitPrice),
              total: Number(paperTrade.total),
            }
          : null,
      }
    })
  }

  async findOpenEventGroups() {
    const groups = await this.prisma.orm.EventGroup.where((group) => group.status.in(['PENDING', 'CONFLICTED']))
      .include('signals', (signals) =>
        signals.include('analysis', (analysis) =>
          analysis.include('article', (article) =>
            article.include('feedSource', (source) => source.select('name', 'feedUrl')),
          ),
        ),
      )
      .orderBy((group) => group.createdAt.desc())
      .limit(100)
      .all()

    return groups.map((group) => {
      const signals = group.signals.flatMap((signal) => {
        const analysis = signal?.analysis
        const article = analysis?.article
        return signal && analysis && article ? [{ signal, article }] : []
      })
      return {
        id: group.id,
        symbol: group.symbol,
        event: group.event,
        status: group.status,
        expiresAt: group.expiresAt,
        sourceCount: new Set(
          signals.map(({ article }) => this.publisherKey(article.feedSource?.feedUrl ?? article.url)),
        ).size,
        sources: signals.map(({ signal, article }) => ({
          title: article.title,
          url: article.url,
          sourceName: article.feedSource?.name ?? '',
          sentiment: signal.sentiment,
          confidence: signal.confidence,
        })),
      }
    })
  }

  async createFromAnalysis(analysisId: string) {
    const analysis = await this.prisma.orm.Analysis.where({ id: analysisId })
      .include('signals', (signals) =>
        signals.include('analysis', (signalAnalysis) =>
          signalAnalysis.include('article', (article) => article.include('feedSource')),
        ),
      )
      .first()
    if (!analysis || analysis.status !== 'COMPLETED') {
      return { eligible: 0 }
    }

    const policy = await this.getRecommendationPolicy()
    const eligible = await this.createRecommendations(
      analysis.signals.filter(hasRecommendationSignal),
      policy.enabledSymbols,
      policy.minimumConfidence,
    )

    return { eligible }
  }

  async recheckHistoricalSignals() {
    const completedAnalyses = await this.prisma.orm.Analysis.where({ status: 'COMPLETED' })
      .include('signals', (signals) =>
        signals
          .include('recommendation')
          .include('analysis', (analysis) => analysis.include('article', (article) => article.include('feedSource'))),
      )
      .orderBy((analysis) => analysis.completedAt.asc())
      .orderBy((analysis) => analysis.id.asc())
      .all()
    const analyses = completedAnalyses
      .map(({ id, signals }) => ({
        id,
        signals: signals
          .filter(hasRecommendationSignal)
          .filter(({ recommendation, eventGroupId }) => !recommendation && eventGroupId === null),
      }))
      .filter(({ signals }) => signals.length > 0)
    if (analyses.length === 0) {
      return { analysesChecked: 0, signalsChecked: 0, eligibleSignals: 0, failedAnalyses: 0 }
    }

    const policy = await this.getRecommendationPolicy()
    const signalsChecked = analyses.reduce((total, analysis) => total + analysis.signals.length, 0)
    let eligibleSignals = 0
    let failedAnalyses = 0

    for (const analysis of analyses) {
      try {
        eligibleSignals += await this.createRecommendations(
          analysis.signals,
          policy.enabledSymbols,
          policy.minimumConfidence,
        )
      } catch (error) {
        failedAnalyses++
        this.logger.error(`Historical signal recheck failed for analysis ${analysis.id}.`, error)
      }
    }

    this.logger.log(
      `Historical signal recheck completed: ${analyses.length} analysis(es), ${signalsChecked} signal(s), ${eligibleSignals} eligible, ${failedAnalyses} failed.`,
    )
    return { analysesChecked: analyses.length, signalsChecked, eligibleSignals, failedAnalyses }
  }

  private async getRecommendationPolicy() {
    const [watchlist, minimumConfidence] = await Promise.all([
      this.prisma.orm.WatchlistItem.where({ enabled: true }).select('symbol').all(),
      Promise.resolve(this.config.get<number>('MIN_RECOMMENDATION_CONFIDENCE', 0.75)),
    ])

    return {
      enabledSymbols: new Set(watchlist.map(({ symbol }) => symbol.toUpperCase())),
      minimumConfidence,
    }
  }

  private async createRecommendations(signals: Array<unknown>, enabledSymbols: Set<string>, minimumConfidence: number) {
    let eligible = 0

    for (const candidate of signals) {
      if (!hasRecommendationSignal(candidate)) {
        continue
      }
      const signal = candidate
      if (signal.eventGroupId || !this.isEligible(signal, enabledSymbols, minimumConfidence)) {
        continue
      }

      try {
        if (!(await this.isSymbolSupported(signal))) {
          continue
        }
        eligible++
        const group = await this.assignSignalToEventGroup(signal)
        if (group?.status === 'CONFIRMED') {
          await this.createEventRecommendation(group.id)
        }
      } catch (error) {
        this.logger.warn(`Signal ${signal.id} could not be validated or reconciled: ${this.errorMessage(error)}`)
      }
    }

    return eligible
  }

  private async assignSignalToEventGroup(signal: RecommendationSignal) {
    const now = new Date()
    const lookbackDays = this.config.get<number>('EVENT_MATCH_LOOKBACK_DAYS', 7)
    const candidates = await this.prisma.orm.EventGroup.where({ symbol: signal.symbol })
      .where((group) => group.createdAt.gte(new Date(now.getTime() - lookbackDays * 24 * 60 * 60 * 1_000)))
      .include('signals', (signals) =>
        signals
          .limit(1)
          .include('analysis', (analysis) =>
            analysis.include('article', (article) => article.select('title', 'publishedAt')),
          ),
      )
      .orderBy((group) => group.createdAt.desc())
      .limit(20)
      .all()

    let groupId: string | null = null
    let groupStatus: 'PENDING' | 'CONFIRMED' | 'EXPIRED' | 'CONFLICTED' = 'PENDING'
    if (candidates.length > 0) {
      const match = await this.eventMatcher.findMatchingEvent({
        symbol: signal.symbol,
        event: signal.analysis.event ?? signal.analysis.summary ?? signal.analysis.article.title,
        summary: signal.analysis.summary,
        sourceTitle: signal.analysis.article.title,
        publishedAt: signal.analysis.article.publishedAt?.toISOString() ?? null,
        candidates: candidates.map((candidate) => ({
          id: candidate.id,
          event: candidate.event,
          sourceTitle:
            candidate.signals.find((candidateSignal) => candidateSignal?.analysis?.article)?.analysis?.article?.title ??
            candidate.event,
          publishedAt:
            candidate.signals
              .find((candidateSignal) => candidateSignal?.analysis?.article)
              ?.analysis?.article?.publishedAt?.toISOString() ?? null,
        })),
      })
      const minimumMatchConfidence = this.config.get<number>('EVENT_MATCH_CONFIDENCE', 0.85)
      if (match.confidence < minimumMatchConfidence) {
        throw new Error(`Ollama event match confidence ${match.confidence} is below the configured threshold.`)
      }
      if (match.eventGroupId && match.confidence >= minimumMatchConfidence) {
        const matchedGroup = candidates.find(({ id }) => id === match.eventGroupId)
        if (matchedGroup) {
          groupId = matchedGroup.id
          groupStatus = matchedGroup.status
        }
      }
    }

    if (!groupId) {
      const corroborationHours = this.config.get<number>('EVENT_CORROBORATION_HOURS', 24)
      const createdGroup = await this.prisma.orm.EventGroup.create({
        symbol: signal.symbol,
        event: signal.analysis.event ?? signal.analysis.summary ?? signal.analysis.article.title,
        expiresAt: new Date(now.getTime() + corroborationHours * 60 * 60 * 1_000),
      })
      groupId = createdGroup.id
      groupStatus = createdGroup.status
    }

    await this.prisma.orm.AnalysisSignal.where({ id: signal.id }).updateFirst({ eventGroupId: groupId })
    const groupSignals = await this.prisma.orm.AnalysisSignal.where({ eventGroupId: groupId })
      .include('analysis', (analysis) =>
        analysis.include('article', (article) => article.include('feedSource', (source) => source.select('feedUrl'))),
      )
      .all()
    const directions = new Set(groupSignals.map(({ sentiment }) => sentiment))

    if (directions.size > 1) {
      await this.prisma.orm.EventGroup.where({ id: groupId }).updateFirst({ status: 'CONFLICTED' })
      this.logger.warn(`Conflicting reports for ${signal.symbol} event ${groupId}; automatic trading is blocked.`)
      return { id: groupId, status: 'CONFLICTED' as const }
    }

    const publisherCount = new Set(
      groupSignals.flatMap(({ analysis }) =>
        analysis?.article ? [this.publisherKey(analysis.article.feedSource?.feedUrl ?? analysis.article.url)] : [],
      ),
    ).size
    if (groupStatus !== 'CONFLICTED' && publisherCount >= 2 && groupStatus !== 'CONFIRMED') {
      await this.prisma.orm.EventGroup.where({ id: groupId }).updateFirst({ status: 'CONFIRMED' })
      groupStatus = 'CONFIRMED'
      this.logger.log(`Event ${groupId} for ${signal.symbol} confirmed by ${publisherCount} independent sources.`)
    }

    return { id: groupId, status: groupStatus }
  }

  private async createEventRecommendation(eventGroupId: string) {
    const group = await this.prisma.orm.EventGroup.where({ id: eventGroupId })
      .include('signals', (signals) => signals.include('analysis', (analysis) => analysis.include('article')))
      .first()
    if (!group || group.status === 'PENDING' || group.status === 'CONFLICTED' || group.signals.length === 0) {
      return false
    }

    const policy = await this.getRecommendationPolicy()
    const eligibleSignals: Array<RecommendationSignal> = []
    for (const candidate of group.signals) {
      if (!hasRecommendationSignal(candidate)) {
        continue
      }
      if (this.isEligible(candidate, policy.enabledSymbols, policy.minimumConfidence)) {
        eligibleSignals.push(candidate)
      }
    }
    if (eligibleSignals.length === 0) {
      return false
    }

    const signal = eligibleSignals.reduce((best, candidate) =>
      candidate.confidence > best.confidence ? candidate : best,
    )
    if (!(await this.isSymbolSupported(signal))) {
      return false
    }

    const action = signal.sentiment === 'BULLISH' ? 'BUY' : 'SELL'
    const recommendation = await this.prisma.orm.Recommendation.upsert({
      create: { eventGroupId, signalId: signal.id, action, reason: signal.rationale },
      update: {},
      conflictOn: ['eventGroupId'],
    })
    try {
      await this.paperTrading.executeRecommendation({
        id: recommendation.id,
        action: recommendation.action,
        signal: { symbol: signal.symbol },
      })
    } catch (error) {
      this.logger.warn(`Paper trade for ${signal.symbol} is pending: ${this.errorMessage(error)}`)
    }
    return true
  }

  private async processMatureEventGroups() {
    const matureGroups = await this.prisma.orm.EventGroup.where({ status: 'PENDING' })
      .where((group) => group.expiresAt.lte(new Date()))
      .include('signals', (signals) => signals.select('sentiment'))
      .orderBy((group) => group.expiresAt.asc())
      .limit(100)
      .all()
    let released = 0

    for (const group of matureGroups) {
      const directions = new Set(group.signals.map(({ sentiment }) => sentiment))
      if (directions.size > 1) {
        await this.prisma.orm.EventGroup.where({ id: group.id, status: 'PENDING' }).updateFirst({
          status: 'CONFLICTED',
        })
        continue
      }

      const update = await this.prisma.orm.EventGroup.where({ id: group.id, status: 'PENDING' }).updateFirst({
        status: 'EXPIRED',
      })
      if (update) {
        released++
        this.logger.log(`Event ${group.id} expired without corroboration; processing the single-source signal.`)
        await this.createEventRecommendation(group.id)
      }
    }

    return released
  }

  private async processReadyEventGroups() {
    const groups = await this.prisma.orm.EventGroup.where((group) => group.status.in(['CONFIRMED', 'EXPIRED']))
      .include('recommendation', (recommendation) => recommendation.select('id'))
      .orderBy((group) => group.createdAt.asc())
      .limit(100)
      .all()

    for (const group of groups) {
      if (!group.recommendation) {
        await this.createEventRecommendation(group.id)
      }
    }
  }

  async processPendingTrades() {
    await this.processReadyEventGroups()
    const releasedEvents = await this.processMatureEventGroups()
    const quoteRefresh = await this.paperTrading.refreshPositionQuotes()
    const allRecommendations = await this.prisma.orm.Recommendation.include('signal')
      .include('eventGroup', (group) => group.select('status'))
      .include('paperTrade')
      .orderBy((recommendation) => recommendation.createdAt.asc())
      .all()
    const pending = allRecommendations.filter(({ paperTrade }) => !paperTrade).slice(0, 100)
    if (pending.length === 0) {
      return { checked: 0, executed: 0, releasedEvents, quotesUpdated: quoteRefresh.updated }
    }

    const [watchlist, minimumConfidence] = await Promise.all([
      this.prisma.orm.WatchlistItem.where({ enabled: true }).select('symbol').all(),
      Promise.resolve(this.config.get<number>('MIN_RECOMMENDATION_CONFIDENCE', 0.75)),
    ])
    const enabledSymbols = new Set(watchlist.map(({ symbol }) => symbol.toUpperCase()))
    let executed = 0

    for (const recommendation of pending) {
      if (recommendation.eventGroup?.status === 'PENDING' || recommendation.eventGroup?.status === 'CONFLICTED') {
        continue
      }
      if (!this.isEligible(recommendation.signal, enabledSymbols, minimumConfidence)) {
        continue
      }
      try {
        if (!(await this.isSymbolSupported(recommendation.signal))) {
          continue
        }
        const trade = await this.paperTrading.executeRecommendation({
          id: recommendation.id,
          action: recommendation.action,
          signal: { symbol: recommendation.signal.symbol },
        })
        if (trade) {
          executed++
        }
      } catch (error) {
        this.logger.warn(`Paper trade for ${recommendation.signal.symbol} is pending: ${this.errorMessage(error)}`)
      }
    }

    return { checked: pending.length, executed, releasedEvents, quotesUpdated: quoteRefresh.updated }
  }

  private isEligible(
    signal: { symbol: string; sentiment: string; confidence: number },
    enabledSymbols: Set<string>,
    minimumConfidence: number,
  ) {
    return (
      signal.sentiment !== 'NEUTRAL' &&
      signal.confidence >= minimumConfidence &&
      enabledSymbols.has(signal.symbol.toUpperCase())
    )
  }

  private async isSymbolSupported(signal: { id: string; symbol: string }) {
    try {
      const match = await this.marketData.findSymbol(signal.symbol)
      if (!match) {
        this.logger.warn(
          `Signal ${signal.id} rejected: Finnhub has no exact symbol-directory match for ${signal.symbol}.`,
        )
        return false
      }
      return true
    } catch (error) {
      this.logger.warn(`Signal ${signal.id} could not be validated against Finnhub: ${this.errorMessage(error)}`)
      return false
    }
  }

  private errorMessage(error: unknown) {
    return error instanceof Error ? error.message : String(error)
  }

  private publisherKey(feedUrl: string) {
    try {
      return new URL(feedUrl).hostname.toLowerCase().replace(/^www\./, '')
    } catch {
      return feedUrl.toLowerCase()
    }
  }
}
