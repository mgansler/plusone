import type { ConfigService } from '@nestjs/config'

import type { PrismaService } from '@plusone/market-news-trader-persistence'

import { MarketDataService } from './market-data.service'

describe('MarketDataService', () => {
  afterEach(() => vi.unstubAllGlobals())

  function createService(apiKey?: string) {
    const prisma = {
      marketQuote: {
        upsert: vi.fn().mockImplementation(({ create }) => ({ ...create })),
        findUnique: vi.fn().mockResolvedValue(null),
      },
      watchlistItem: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService
    const config = {
      get: vi.fn((key: string) => (key === 'FINNHUB_API_KEY' ? apiKey : undefined)),
    } as unknown as ConfigService
    return { service: new MarketDataService(prisma, config), prisma }
  }

  it('fetches, validates, stores, and caches a recent USD quote', async () => {
    const observedAt = Math.floor(Date.now() / 1_000)
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ c: 184.25, t: observedAt, h: 185, l: 180, o: 182, pc: 181 }), { status: 200 }),
      )
    vi.stubGlobal('fetch', fetchMock)
    const { service, prisma } = createService('test-key')

    await expect(service.getQuote(' aapl ')).resolves.toMatchObject({ symbol: 'AAPL', price: 184.25, currency: 'USD' })
    await service.getQuote('AAPL')

    expect(fetchMock).toHaveBeenCalledOnce()
    expect(fetchMock).toHaveBeenCalledWith(
      new URL('https://finnhub.io/api/v1/quote?symbol=AAPL'),
      expect.objectContaining({ headers: { 'X-Finnhub-Token': 'test-key' } }),
    )
    expect(prisma.marketQuote.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { symbol: 'AAPL' }, create: expect.objectContaining({ source: 'finnhub' }) }),
    )
  })

  it('requires an API key', async () => {
    const { service } = createService()

    await expect(service.getQuote('AAPL')).rejects.toThrow('Set FINNHUB_API_KEY')
  })

  it('shares a rate-limit cooldown between quote and symbol-search requests', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('rate limit exceeded', { status: 429, headers: { 'Retry-After': '60' } }))
    vi.stubGlobal('fetch', fetchMock)
    const { service } = createService('test-key')

    await expect(service.getQuote('AAPL')).rejects.toThrow(/HTTP 429.*paused until/)
    await expect(service.findSymbol('MSFT')).rejects.toThrow(/paused after a rate limit until/)

    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('includes validation details and the provider response when a quote payload is invalid', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'symbol not found' }), { status: 200 })),
    )
    const { service } = createService('test-key')

    await expect(service.getQuote('SSNLF')).rejects.toThrow(
      /Finnhub returned an invalid quote response for SSNLF\. Validation: .*c.*Response: \{"error":"symbol not found"\}/,
    )
  })

  it('reports Finnhub zero quote values as unavailable market data', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ c: 0, d: null, dp: null, h: 0, l: 0, o: 0, pc: 0, t: 0 }), { status: 200 }),
        ),
    )
    const { service, prisma } = createService('test-key')

    await expect(service.getQuote('SSNLF')).rejects.toThrow(
      'Finnhub returned no quote data for SSNLF (price: 0, timestamp: 0).',
    )
    expect(prisma.marketQuote.upsert).not.toHaveBeenCalled()
  })

  it('looks up symbols in Finnhub and only accepts an exact symbol match', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          count: 1,
          result: [
            {
              description: 'SAMSUNG ELECTRONICS CO LTD',
              displaySymbol: 'SSNLF',
              symbol: 'SSNLF',
              type: 'Common Stock',
            },
          ],
        }),
        { status: 200 },
      ),
    )
    vi.stubGlobal('fetch', fetchMock)
    const { service } = createService('test-key')

    await expect(service.findSymbol(' ssnlf ')).resolves.toEqual({
      symbol: 'SSNLF',
      description: 'SAMSUNG ELECTRONICS CO LTD',
      type: 'Common Stock',
    })
    expect(fetchMock).toHaveBeenCalledWith(
      new URL('https://finnhub.io/api/v1/search?q=SSNLF'),
      expect.objectContaining({ headers: { 'X-Finnhub-Token': 'test-key' } }),
    )
  })

  it('does not accept a partial Finnhub symbol search result', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            count: 1,
            result: [
              { description: 'Microsoft Corporation', displaySymbol: 'MSFT', symbol: 'MSFT', type: 'Common Stock' },
            ],
          }),
          { status: 200 },
        ),
      ),
    )
    const { service } = createService('test-key')

    await expect(service.findSymbol('MSFT.A')).resolves.toBeNull()
  })

  it('refreshes enabled watchlist quotes and records failures without stopping the batch', async () => {
    const now = Math.floor(Date.now() / 1_000)
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ c: 184.25, t: now, h: 185, l: 180, o: 182, pc: 181 }), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response('provider temporarily unavailable', { status: 503 }))
    vi.stubGlobal('fetch', fetchMock)
    const { service, prisma } = createService('test-key')
    vi.mocked(prisma.watchlistItem.findMany).mockResolvedValue([{ symbol: 'AAPL' }, { symbol: 'MSFT' }] as never)

    await expect(service.refreshWatchlistQuotes()).resolves.toEqual({ checked: 2, updated: 1, failed: 1 })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('stops refreshing watchlist quotes when Finnhub rate-limits the first request', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('rate limit exceeded', { status: 429, headers: { 'Retry-After': '60' } }))
    vi.stubGlobal('fetch', fetchMock)
    const { service, prisma } = createService('test-key')
    vi.mocked(prisma.watchlistItem.findMany).mockResolvedValue([
      { symbol: 'AAPL' },
      { symbol: 'MSFT' },
      { symbol: 'NVDA' },
    ] as never)

    await expect(service.refreshWatchlistQuotes()).resolves.toEqual({ checked: 1, updated: 0, failed: 1 })
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('does not request quotes when no Finnhub key is configured', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { service, prisma } = createService()

    await expect(service.refreshWatchlistQuotes()).resolves.toEqual({ checked: 0, updated: 0, failed: 0 })
    expect(prisma.watchlistItem.findMany).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects invalid symbols and missing market prices', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ c: 0, t: Math.floor(Date.now() / 1_000) }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { service } = createService('test-key')

    await expect(service.getQuote('AAPL?token=leak')).rejects.toThrow('ticker symbol is invalid')
    await expect(service.getQuote('AAPL')).rejects.toThrow('no usable recent quote')
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('does not use quotes older than the supported freshness window', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ c: 100, t: 1 }), { status: 200 })))
    const { service } = createService('test-key')

    await expect(service.getQuote('AAPL')).rejects.toThrow('no usable recent quote')
  })
})
