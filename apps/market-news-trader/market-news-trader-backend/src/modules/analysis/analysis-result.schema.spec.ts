import { AnalysisResultSchema } from './analysis-result.schema'

describe('AnalysisResultSchema', () => {
  const validResult = {
    event: 'Quarterly results released',
    summary: 'The company reported higher revenue.',
    signals: [
      {
        symbol: 'AAPL',
        sentiment: 'BULLISH',
        confidence: 0.82,
        rationale: 'Revenue exceeded analyst expectations.',
      },
    ],
  }

  it('accepts a complete, bounded analysis result', () => {
    expect(AnalysisResultSchema.parse(validResult)).toEqual(validResult)
  })

  it('uses the summary as the event when the model returns null', () => {
    expect(AnalysisResultSchema.parse({ ...validResult, event: null })).toEqual({
      ...validResult,
      event: validResult.summary,
    })
  })

  it('limits the fallback event to the event field maximum length', () => {
    const summary = 'x'.repeat(301)

    expect(AnalysisResultSchema.parse({ ...validResult, event: null, summary }).event).toHaveLength(300)
  })

  it('normalizes ticker aliases to symbol', () => {
    const result = AnalysisResultSchema.parse({
      ...validResult,
      signals: [
        {
          ticker: 'AAPL',
          sentiment: 'BULLISH',
          confidence: 0.82,
          rationale: 'Revenue exceeded analyst expectations.',
        },
      ],
    })

    expect(result.signals).toEqual(validResult.signals)
  })

  it('rejects invalid tickers, confidence values, and unexpected properties', () => {
    expect(() =>
      AnalysisResultSchema.parse({
        ...validResult,
        signals: [{ ...validResult.signals[0], symbol: 'aapl', confidence: 1.2 }],
      }),
    ).toThrow()
    expect(() => AnalysisResultSchema.parse({ ...validResult, ignoredInstruction: 'buy now' })).toThrow()
  })

  it('rejects missing or conflicting ticker fields', () => {
    expect(() =>
      AnalysisResultSchema.parse({
        ...validResult,
        signals: [
          {
            sentiment: 'BULLISH',
            confidence: 0.82,
            rationale: 'Revenue exceeded analyst expectations.',
          },
        ],
      }),
    ).toThrow()
    expect(() =>
      AnalysisResultSchema.parse({
        ...validResult,
        signals: [{ ...validResult.signals[0], ticker: 'MSFT' }],
      }),
    ).toThrow()
  })

  it('allows articles that do not affect a listed company', () => {
    expect(AnalysisResultSchema.parse({ ...validResult, signals: [] }).signals).toEqual([])
  })
})
