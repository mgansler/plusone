import { performance } from 'node:perf_hooks'

import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common'

import { PrismaService } from '@plusone/market-news-trader-persistence'

import { RecommendationsService } from '../recommendations/recommendations.service'

import { ANALYSIS_MODEL } from './analysis-result.schema'
import type { AnalysisModel, OllamaPingResult } from './analysis-result.schema'

@Injectable()
export class AnalysisService {
  private readonly logger = new Logger(AnalysisService.name)
  private readonly inFlight = new Set<string>()

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ANALYSIS_MODEL) private readonly model: AnalysisModel,
    @Inject(RecommendationsService) private readonly recommendations: RecommendationsService,
  ) {}

  pingModel(): Promise<OllamaPingResult> {
    return this.model.ping()
  }

  async processPendingArticles() {
    const [articles, analyses] = await Promise.all([
      this.prisma.orm.Article.select('id')
        .orderBy((article) => article.publishedAt.desc())
        .orderBy((article) => article.fetchedAt.desc())
        .all(),
      this.prisma.orm.Analysis.select('articleId', 'status').all(),
    ])
    const statusByArticleId = new Map(analyses.map(({ articleId, status }) => [articleId, status]))
    const pendingArticleIds = articles
      .filter(({ id }) => {
        const status = statusByArticleId.get(id)
        return status === undefined || status === 'PENDING' || status === 'FAILED'
      })
      .slice(0, 50)
      .map(({ id }) => id)
    this.logger.log(`Found ${pendingArticleIds.length} article(s) awaiting analysis.`)

    let completed = 0
    let failed = 0
    for (const articleId of pendingArticleIds) {
      if (await this.analyzeArticle(articleId)) {
        completed++
      } else {
        failed++
      }
    }
    this.logger.log(`Analysis batch completed: ${completed}/${pendingArticleIds.length} succeeded, ${failed} failed.`)
    return { processed: pendingArticleIds.length, completed, failed }
  }

  async analyzeArticle(articleId: string): Promise<boolean> {
    if (this.inFlight.has(articleId)) {
      return false
    }
    this.inFlight.add(articleId)

    try {
      const article = await this.prisma.orm.Article.where({ id: articleId })
        .select('id', 'title', 'description', 'url')
        .first()
      if (!article) {
        throw new NotFoundException('Article not found.')
      }

      const existing = await this.prisma.orm.Analysis.where({ articleId }).first()
      if (existing?.status === 'COMPLETED') {
        return true
      }

      const startedAt = performance.now()
      this.logger.log(`Analyzing article ${articleId} with the configured local model.`)
      const analysis = await this.prisma.orm.Analysis.upsert({
        create: { articleId, status: 'PENDING' },
        update: { status: 'PENDING', error: null, completedAt: null },
        conflictOn: ['articleId'],
      })

      try {
        const result = await this.model.analyze(article)
        await this.prisma.db.transaction(async (tx) => {
          const updated = await tx.orm.Analysis.where({ id: analysis.id }).updateFirst({
            status: 'COMPLETED',
            event: result.event,
            summary: result.summary,
            error: null,
            completedAt: new Date(),
          })
          if (!updated) {
            throw new Error(`Analysis ${analysis.id} was not found`)
          }
          if (result.signals.length > 0) {
            await tx.orm.AnalysisSignal.createAll(
              result.signals.map((signal) => ({ ...signal, analysisId: analysis.id })),
            )
          }
        })
        const durationMs = Math.round(performance.now() - startedAt)
        this.logger.log(
          `Analysis completed for article ${articleId} in ${durationMs} ms: ${result.signals.length} signal(s) extracted.`,
        )
      } catch (error) {
        const message = (error instanceof Error ? error.message : String(error)).slice(0, 2_000)
        const durationMs = Math.round(performance.now() - startedAt)
        await this.prisma.orm.Analysis.where({ id: analysis.id }).updateFirst({
          status: 'FAILED',
          error: message,
          completedAt: new Date(),
        })
        this.logger.warn(`Analysis failed for article ${articleId} in ${durationMs} ms: ${message}`)
        return false
      }

      try {
        await this.recommendations.createFromAnalysis(analysis.id)
      } catch (error) {
        this.logger.error(`Recommendation generation failed for article ${articleId}.`, error)
      }
      return true
    } finally {
      this.inFlight.delete(articleId)
    }
  }
}
