import { z } from 'zod'

const tickerSchema = z.string().regex(/^[A-Z][A-Z0-9.-]{0,9}$/)

export const AnalysisSignalSchema = z
  .object({
    symbol: tickerSchema.optional(),
    ticker: tickerSchema.optional(),
    sentiment: z.enum(['BULLISH', 'BEARISH', 'NEUTRAL']),
    confidence: z.number().min(0).max(1),
    rationale: z.string().min(1).max(1_000),
  })
  .strict()
  .refine(({ symbol, ticker }) => (symbol !== undefined) !== (ticker !== undefined), {
    path: ['symbol'],
    message: 'Provide exactly one of symbol or ticker.',
  })
  .transform(({ symbol, ticker, ...signal }) => {
    const normalizedSymbol = symbol ?? ticker
    if (!normalizedSymbol) {
      throw new Error('Analysis signal is missing symbol or ticker.')
    }
    return { ...signal, symbol: normalizedSymbol }
  })

export const AnalysisResultSchema = z
  .object({
    event: z.string().min(1).max(300).nullable(),
    summary: z.string().min(1).max(2_000),
    signals: z.array(AnalysisSignalSchema).max(20),
  })
  .strict()
  .transform(({ event, ...result }) => ({
    ...result,
    event: event ?? result.summary.slice(0, 300),
  }))

export type AnalysisSignal = z.infer<typeof AnalysisSignalSchema>
export type AnalysisResult = z.infer<typeof AnalysisResultSchema>

export type OllamaPingResult = {
  configuredModel: string
  serverModel: string | null
  response: string
  responseTokens: number | null
  inferenceDurationMs: number | null
}

export type ArticleForAnalysis = {
  title: string
  description: string | null
  url: string
}

export type AnalysisModel = {
  analyze(article: ArticleForAnalysis): Promise<AnalysisResult>
  ping(): Promise<OllamaPingResult>
}

export type EventMatchCandidate = {
  id: string
  event: string
  sourceTitle: string
  publishedAt: string | null
}

export type EventMatchRequest = {
  symbol: string
  event: string
  summary: string | null
  sourceTitle: string
  publishedAt: string | null
  candidates: Array<EventMatchCandidate>
}

export type EventMatchResult = {
  eventGroupId: string | null
  confidence: number
}

export type EventMatcher = {
  findMatchingEvent(request: EventMatchRequest): Promise<EventMatchResult>
}

export const ANALYSIS_MODEL = Symbol('ANALYSIS_MODEL')
export const EVENT_MATCHER = Symbol('EVENT_MATCHER')
