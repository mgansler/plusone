import { Inject, Injectable, Logger } from '@nestjs/common'
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { SchedulerRegistry } from '@nestjs/schedule'
import type { Item } from 'rss-parser'

import { RssReader } from '@plusone/rss'
import { PrismaService } from '@plusone/market-news-trader-persistence'

import { AnalysisService } from '../analysis/analysis.service'
import { MarketDataService } from '../market-data/market-data.service'
import { RecommendationsService } from '../recommendations/recommendations.service'

const INGESTION_INTERVAL_NAME = 'market-news-trader-ingestion'

@Injectable()
export class IngestionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IngestionService.name)
  private readonly intervalMs: number
  private running = false

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(RssReader) private readonly rssReader: RssReader,
    @Inject(AnalysisService) private readonly analysisService: AnalysisService,
    @Inject(MarketDataService) private readonly marketData: MarketDataService,
    @Inject(RecommendationsService) private readonly recommendations: RecommendationsService,
    @Inject(SchedulerRegistry) private readonly schedulerRegistry: SchedulerRegistry,
    @Inject(ConfigService)
    configService: ConfigService,
  ) {
    this.intervalMs = configService.get<number>('INGESTION_INTERVAL_MINUTES', 10) * 60_000
  }

  onModuleInit() {
    this.logger.log(`Ingestion will run every ${this.intervalMs / 60_000} minutes; starting the first cycle now.`)
    const interval = setInterval(() => {
      void this.run().catch((error: unknown) => this.logger.error('Scheduled ingestion cycle failed.', error))
    }, this.intervalMs)
    this.schedulerRegistry.addInterval(INGESTION_INTERVAL_NAME, interval)
    void this.run().catch((error: unknown) => this.logger.error('Initial ingestion cycle failed.', error))
  }

  onModuleDestroy() {
    if (this.schedulerRegistry.doesExist('interval', INGESTION_INTERVAL_NAME)) {
      this.schedulerRegistry.deleteInterval(INGESTION_INTERVAL_NAME)
    }
  }

  async run() {
    if (this.running) {
      this.logger.warn('Ingestion cycle skipped because another cycle is still running.')
      return { skipped: true, sourcesProcessed: 0, articlesAdded: 0 }
    }

    this.running = true
    let sourcesProcessed = 0
    let articlesAdded = 0
    try {
      this.logger.log('Starting ingestion cycle.')
      let ollamaAvailable = false
      const ollamaPingStartedAt = performance.now()
      try {
        const ping = await this.analysisService.pingModel()
        const durationMs = Math.round(performance.now() - ollamaPingStartedAt)
        const serverModel = ping.serverModel ? `; Ollama reported '${ping.serverModel}'` : ''
        const generationStats = [
          ping.responseTokens === null ? null : `${ping.responseTokens} generated token(s)`,
          ping.inferenceDurationMs === null ? null : `${ping.inferenceDurationMs} ms inference time`,
        ].filter((stat): stat is string => stat !== null)
        const statsText = generationStats.length > 0 ? `; ${generationStats.join(', ')}` : ''
        this.logger.log(
          `Ollama ping succeeded for configured model '${ping.configuredModel}'${serverModel} in ${durationMs} ms${statsText}.`,
        )
        ollamaAvailable = true
      } catch (error) {
        const durationMs = Math.round(performance.now() - ollamaPingStartedAt)
        const message = error instanceof Error ? error.message : String(error)
        this.logger.warn(
          `Ollama ping failed after ${durationMs} ms; skipping article analysis for this ingestion cycle: ${message}`,
        )
      }

      const quoteRefresh = await this.marketData.refreshWatchlistQuotes()
      const pendingTrades = await this.recommendations.processPendingTrades()
      const sources = await this.prisma.feedSource.findMany({ where: { enabled: true }, orderBy: { name: 'asc' } })
      this.logger.log(`Checking ${sources.length} enabled RSS source(s).`)
      for (const source of sources) {
        sourcesProcessed++
        try {
          this.logger.log(`Fetching RSS source '${source.name}'.`)
          let fetchFailed = false
          const items = await this.rssReader.fetchFeedItems(source.feedUrl, (message) => {
            fetchFailed = true
            this.logger.warn(`${source.name}: ${message}`)
          })
          if (fetchFailed) {
            this.logger.warn(`${source.name}: feed request failed; last-fetched time was not updated.`)
            continue
          }

          let stored = 0
          let duplicates = 0
          let invalid = 0
          for (const item of items) {
            const article = this.toArticleData(item)
            if (!article) {
              invalid++
              continue
            }
            try {
              await this.prisma.article.create({ data: { ...article, feedSourceId: source.id } })
              articlesAdded++
              stored++
            } catch (error) {
              if (this.getErrorCode(error) === 'P2002') {
                duplicates++
              } else {
                this.logger.error(`Failed to store article '${article.title}' from ${source.name}.`, error)
              }
            }
          }
          await this.prisma.feedSource.update({ where: { id: source.id }, data: { lastFetchedAt: new Date() } })
          this.logger.log(
            `${source.name}: received ${items.length} item(s), stored ${stored}, skipped ${duplicates} duplicate(s) and ${invalid} invalid item(s).`,
          )
        } catch (error) {
          this.logger.error(`Failed to ingest feed '${source.name}'.`, error)
        }
      }
      const analysis = ollamaAvailable
        ? await this.analysisService.processPendingArticles()
        : { processed: 0, completed: 0, failed: 0 }
      this.logger.log(
        `Ingestion cycle completed: ${sourcesProcessed} source(s), ${articlesAdded} new article(s), ${analysis.completed}/${analysis.processed} analyses completed (${analysis.failed} failed), ${quoteRefresh.updated}/${quoteRefresh.checked} watchlist quote(s) refreshed, ${pendingTrades.executed} pending trade(s) executed.`,
      )
      return { skipped: false, sourcesProcessed, articlesAdded }
    } finally {
      this.running = false
    }
  }

  private toArticleData(item: Item) {
    const externalId = item.guid?.trim() || item.link?.trim()
    const title = item.title?.trim()
    const url = item.link?.trim()
    if (!externalId || !title || !url || !this.isHttpUrl(url)) {
      return null
    }

    const publishedAtValue = item.isoDate ?? item.pubDate
    const parsedDate = publishedAtValue ? new Date(publishedAtValue) : null
    const publishedAt = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null
    const description = (item.contentSnippet ?? item.content ?? item.summary)?.trim().slice(0, 5_000) || null

    return { externalId, title, description, url, publishedAt }
  }

  private isHttpUrl(value: string) {
    try {
      const url = new URL(value)
      return url.protocol === 'http:' || url.protocol === 'https:'
    } catch {
      return false
    }
  }

  private getErrorCode(error: unknown) {
    return typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : undefined
  }
}
