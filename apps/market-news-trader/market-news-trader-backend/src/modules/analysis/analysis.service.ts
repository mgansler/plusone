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
    const articles = await this.prisma.article.findMany({
      where: {
        OR: [{ analysis: null }, { analysis: { is: { status: { in: ['PENDING', 'FAILED'] } } } }],
      },
      orderBy: [{ publishedAt: 'desc' }, { fetchedAt: 'desc' }],
      take: 50,
      select: { id: true },
    })
    this.logger.log(`Found ${articles.length} article(s) awaiting analysis.`)

    let completed = 0
    let failed = 0
    for (const article of articles) {
      if (await this.analyzeArticle(article.id)) {
        completed++
      } else {
        failed++
      }
    }
    this.logger.log(`Analysis batch completed: ${completed}/${articles.length} succeeded, ${failed} failed.`)
    return { processed: articles.length, completed, failed }
  }

  async analyzeArticle(articleId: string): Promise<boolean> {
    if (this.inFlight.has(articleId)) {
      return false
    }
    this.inFlight.add(articleId)

    try {
      const article = await this.prisma.article.findUnique({
        where: { id: articleId },
        select: { id: true, title: true, description: true, url: true },
      })
      if (!article) {
        throw new NotFoundException('Article not found.')
      }

      const existing = await this.prisma.analysis.findUnique({ where: { articleId } })
      if (existing?.status === 'COMPLETED') {
        return true
      }

      const startedAt = performance.now()
      this.logger.log(`Analyzing article ${articleId} with the configured local model.`)
      const analysis = await this.prisma.analysis.upsert({
        where: { articleId },
        create: { articleId, status: 'PENDING' },
        update: { status: 'PENDING', error: null, completedAt: null },
      })

      try {
        const result = await this.model.analyze(article)
        await this.prisma.analysis.update({
          where: { id: analysis.id },
          data: {
            status: 'COMPLETED',
            event: result.event,
            summary: result.summary,
            error: null,
            completedAt: new Date(),
            signals: { create: result.signals },
          },
        })
        const durationMs = Math.round(performance.now() - startedAt)
        this.logger.log(
          `Analysis completed for article ${articleId} in ${durationMs} ms: ${result.signals.length} signal(s) extracted.`,
        )
      } catch (error) {
        const message = (error instanceof Error ? error.message : String(error)).slice(0, 2_000)
        const durationMs = Math.round(performance.now() - startedAt)
        await this.prisma.analysis.update({
          where: { id: analysis.id },
          data: { status: 'FAILED', error: message, completedAt: new Date() },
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
