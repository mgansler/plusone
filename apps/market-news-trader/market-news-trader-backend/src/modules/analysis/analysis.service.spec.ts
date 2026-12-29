import { Logger, NotFoundException } from '@nestjs/common'

import { createPrismaMock } from '../../test/prisma-mock'
import type { RecommendationsService } from '../recommendations/recommendations.service'

import type { AnalysisModel } from './analysis-result.schema'
import { AnalysisService } from './analysis.service'

describe('AnalysisService', () => {
  const article = { id: 'article-1', title: 'Headline', description: 'News body', url: 'https://example.com' }
  const result = {
    event: 'Quarterly results released',
    summary: 'The company reported higher revenue.',
    signals: [
      {
        symbol: 'AAPL',
        sentiment: 'BULLISH' as const,
        confidence: 0.82,
        rationale: 'Revenue exceeded analyst expectations.',
      },
    ],
  }

  function createService(overrides: { existing?: unknown; articleResult?: unknown; modelResult?: unknown } = {}) {
    const prisma = createPrismaMock({
      article: {
        findUnique: vi
          .fn()
          .mockResolvedValue(overrides.articleResult === undefined ? article : overrides.articleResult),
        findMany: vi.fn().mockResolvedValue([article]),
      },
      analysis: {
        findUnique: vi.fn().mockResolvedValue(overrides.existing ?? null),
        upsert: vi.fn().mockResolvedValue({ id: 'analysis-1' }),
        update: vi.fn().mockResolvedValue({ id: 'analysis-1', status: 'COMPLETED' }),
      },
      analysisSignal: { createMany: vi.fn() },
    })
    const model = {
      analyze: vi.fn().mockResolvedValue(overrides.modelResult ?? result),
      ping: vi.fn().mockResolvedValue({
        configuredModel: 'local-model',
        serverModel: 'local-model',
        response: 'Ready.',
        responseTokens: 2,
        inferenceDurationMs: 100,
      }),
    } as unknown as AnalysisModel
    const recommendations = { createFromAnalysis: vi.fn().mockResolvedValue({ created: 0 }) }
    return {
      service: new AnalysisService(prisma, model, recommendations as unknown as RecommendationsService),
      prisma,
      model,
      recommendations,
    }
  }

  it('pings the configured analysis model', async () => {
    const { service, model } = createService()

    await expect(service.pingModel()).resolves.toEqual({
      configuredModel: 'local-model',
      serverModel: 'local-model',
      response: 'Ready.',
      responseTokens: 2,
      inferenceDurationMs: 100,
    })
    expect(model.ping).toHaveBeenCalledOnce()
  })

  it('persists validated model output and its signals', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined)
    const { service, prisma, model, recommendations } = createService()

    await expect(service.analyzeArticle(article.id)).resolves.toBe(true)
    expect(model.analyze).toHaveBeenCalledWith(article)
    expect(prisma.analysis.update).toHaveBeenCalledWith({
      where: { id: 'analysis-1' },
      data: expect.objectContaining({
        status: 'COMPLETED',
        event: result.event,
        summary: result.summary,
      }),
    })
    expect(prisma.analysisSignal.createMany).toHaveBeenCalledWith({
      data: result.signals.map((signal) => ({ ...signal, analysisId: 'analysis-1' })),
    })
    expect(recommendations.createFromAnalysis).toHaveBeenCalledWith('analysis-1')
    expect(log.mock.calls.flat().join(' ')).toMatch(/Analysis completed for article article-1 in \d+ ms/)
    log.mockRestore()
  })

  it('records model failures and does not create analysis signals', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    const { service, prisma, model } = createService()
    vi.mocked(model.analyze).mockRejectedValue(new Error('invalid model response'))

    await expect(service.analyzeArticle(article.id)).resolves.toBe(false)
    expect(prisma.analysis.update).toHaveBeenLastCalledWith({
      where: { id: 'analysis-1' },
      data: expect.objectContaining({ status: 'FAILED', error: 'invalid model response' }),
    })
    expect(warn.mock.calls.flat().join(' ')).toMatch(/Analysis failed for article article-1 in \d+ ms/)
    warn.mockRestore()
  })

  it('does not re-run a completed analysis', async () => {
    const { service, model, prisma } = createService({ existing: { id: 'analysis-1', status: 'COMPLETED' } })

    await expect(service.analyzeArticle(article.id)).resolves.toBe(true)
    expect(model.analyze).not.toHaveBeenCalled()
    expect(prisma.analysis.upsert).not.toHaveBeenCalled()
  })

  it('returns not found for a missing article', async () => {
    const { service } = createService({ articleResult: null })

    await expect(service.analyzeArticle('missing')).rejects.toBeInstanceOf(NotFoundException)
  })
})
