import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { App, getSignalPresentation } from './app'

const mocks = vi.hoisted(() => ({
  addWatchlistItem: vi.fn(),
  recommendations: [] as Array<{
    id: string
    symbol: string
    companyName: string | null
    action: string
    confidence: number
    reason: string
    articleUrl: string
    articleTitle: string
    event: string | null
    sourceCount: number
    sources: Array<{ title: string; url: string; sourceName: string; sentiment: string; confidence: number }>
    paperTrade: null
  }>,
  eventGroups: [] as Array<{
    id: string
    symbol: string
    event: string
    status: 'PENDING' | 'CONFLICTED'
    sourceCount: number
    expiresAt: string
    sources: Array<{ title: string; url: string; sourceName: string; sentiment: string; confidence: number }>
  }>,
  watchlist: [] as Array<{ id: string; symbol: string; companyName: string | null; enabled: boolean }>,
  portfolio: {
    id: 'paper',
    currency: 'USD',
    initialBalance: 10_000,
    cash: 10_000,
    totalValue: 10_000,
    profitLoss: 0,
    profitLossPercent: 0,
    hasCurrentQuotes: true,
    positions: [] as Array<{
      symbol: string
      quantity: number
      averagePrice: number
      currentPrice: number | null
      marketValue: number
      realizedGain: number
      realizedGainPercent: number
      unrealizedGain: number | null
      unrealizedGainPercent: number | null
      totalGain: number | null
      totalGainPercent: number | null
      quoteObservedAt: string | null
    }>,
  },
  portfolioHistory: [] as Array<{
    capturedAt: string
    totalValue: number
    profitLossPercent: number
    positions: Array<{
      symbol: string
      quantity: number
      marketValue: number
      profitLoss: number
      profitLossPercent: number
    }>
  }>,
}))

vi.mock('@plusone/market-news-trader-api-client', () => ({
  useAddWatchlistItem: () => ({ mutate: mocks.addWatchlistItem, isPending: false }),
  useAnalyzePendingArticles: () => ({ mutate: vi.fn(), isPending: false }),
  useCreateSource: () => ({ mutate: vi.fn(), isPending: false }),
  useGetArticles: () => ({ data: [], isLoading: false }),
  useGetEventGroups: () => ({ data: mocks.eventGroups, isLoading: false }),
  useGetMarketQuote: () => ({ data: undefined, isLoading: false }),
  useGetPaperPortfolio: () => ({
    data: mocks.portfolio,
    isLoading: false,
  }),
  useGetPaperPortfolioHistory: () => ({
    data: { currency: 'USD', snapshots: mocks.portfolioHistory },
    isLoading: false,
  }),
  useGetPaperTrades: () => ({ data: [], isLoading: false }),
  useGetRecommendations: () => ({ data: mocks.recommendations, isLoading: false }),
  useGetSources: () => ({ data: [], isLoading: false }),
  useGetWatchlist: () => ({ data: mocks.watchlist, isLoading: false }),
  useProcessPendingPaperTrades: () => ({ mutate: vi.fn(), isPending: false }),
  useRecheckHistoricalSignals: () => ({ mutate: vi.fn(), isPending: false }),
  useRemoveWatchlistItem: () => ({ mutate: vi.fn(), isPending: false }),
  useRunIngestion: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateSource: () => ({ mutate: vi.fn(), isPending: false }),
}))

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.recommendations = []
    mocks.eventGroups = []
    mocks.watchlist = []
    mocks.portfolio = {
      id: 'paper',
      currency: 'USD',
      initialBalance: 10_000,
      cash: 10_000,
      totalValue: 10_000,
      profitLoss: 0,
      profitLossPercent: 0,
      hasCurrentQuotes: true,
      positions: [],
    }
    mocks.portfolioHistory = []
  })

  it('maps signals to directional labels and increases color intensity with confidence', () => {
    expect(getSignalPresentation('BULLISH', 0.8)).toMatchObject({ label: 'KAUFEN', palette: 'success' })
    expect(getSignalPresentation('BEARISH', 0.8)).toMatchObject({ label: 'VERKAUFEN', palette: 'error' })
    expect(getSignalPresentation('NEUTRAL', 0.8)).toMatchObject({ label: 'HALTEN', palette: 'grey' })
    expect(getSignalPresentation('BULLISH', 0.9).opacity).toBeGreaterThan(getSignalPresentation('BULLISH', 0.3).opacity)
    expect(getSignalPresentation('BULLISH', 2).opacity).toBe(getSignalPresentation('BULLISH', 1).opacity)
  })

  it('shows the paper-trading dashboard and simulation disclaimer', () => {
    const queryClient = new QueryClient()
    render(
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>,
    )

    expect(screen.getByText('Market News Trader')).toBeTruthy()
    expect(screen.getByText(/keine echten Orders/)).toBeTruthy()
    expect(screen.getByText('Noch keine simulierten Positionen.')).toBeTruthy()
    expect(screen.getByText('Noch keine regelbasierten Empfehlungen.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ältere Signale prüfen' })).toBeTruthy()
  })

  it('shows portfolio and per-position performance charts and gain/loss', () => {
    mocks.portfolio = {
      ...mocks.portfolio,
      cash: 9_000,
      totalValue: 10_100,
      profitLoss: 100,
      profitLossPercent: 1,
      positions: [
        {
          symbol: 'AAPL',
          quantity: 10,
          averagePrice: 100,
          currentPrice: 110,
          marketValue: 1_100,
          realizedGain: 20,
          realizedGainPercent: 10,
          unrealizedGain: 80,
          unrealizedGainPercent: 8,
          totalGain: 100,
          totalGainPercent: 10,
          quoteObservedAt: '2026-01-02T12:00:00Z',
        },
        {
          symbol: 'MSFT',
          quantity: 0,
          averagePrice: 0,
          currentPrice: null,
          marketValue: 0,
          realizedGain: 50,
          realizedGainPercent: 5,
          unrealizedGain: 0,
          unrealizedGainPercent: 0,
          totalGain: 50,
          totalGainPercent: 5,
          quoteObservedAt: null,
        },
      ],
    }
    mocks.portfolioHistory = [
      {
        capturedAt: '2026-01-01T12:00:00Z',
        totalValue: 10_000,
        profitLossPercent: 0,
        positions: [
          { symbol: 'AAPL', quantity: 10, marketValue: 1_000, profitLoss: 0, profitLossPercent: 0 },
          { symbol: 'MSFT', quantity: 0, marketValue: 0, profitLoss: 50, profitLossPercent: 5 },
        ],
      },
      {
        capturedAt: '2026-01-02T12:00:00Z',
        totalValue: 10_100,
        profitLossPercent: 1,
        positions: [
          { symbol: 'AAPL', quantity: 10, marketValue: 1_100, profitLoss: 100, profitLossPercent: 10 },
          { symbol: 'MSFT', quantity: 0, marketValue: 0, profitLoss: 50, profitLossPercent: 5 },
        ],
      },
    ]
    const queryClient = new QueryClient()
    render(
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>,
    )

    expect(
      screen.getByRole('img', {
        name: 'Gesamtportfolio – Rendite bezogen auf investiertes Kapital: zeitlicher Verlauf',
      }),
    ).toBeTruthy()
    expect(screen.getByRole('img', { name: 'AAPL Gewinn/Verlust: zeitlicher Verlauf' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'MSFT Gewinn/Verlust: zeitlicher Verlauf' })).toBeTruthy()
    expect(screen.getByText('Position geschlossen')).toBeTruthy()
    expect(screen.getByText(/Gewinn\/Verlust seit Start \(auf investiertes Kapital\):/)).toBeTruthy()
    expect(screen.getAllByText(/\+1,00%/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Realisiert seit Kauf:/)).toHaveLength(2)
    expect(screen.getAllByText(/Offener Gewinn\/Verlust:/)).toHaveLength(2)
  })

  it('shows pending confirmations and blocks conflicting event signals visibly', () => {
    mocks.eventGroups = [
      {
        id: 'event-pending',
        symbol: 'AAPL',
        event: 'Quarterly revenue beat',
        status: 'PENDING',
        sourceCount: 1,
        expiresAt: '2026-11-30T10:00:00Z',
        sources: [
          {
            title: 'Apple reports quarterly results',
            url: 'https://example.com/aapl',
            sourceName: 'Example News',
            sentiment: 'BULLISH',
            confidence: 0.9,
          },
        ],
      },
      {
        id: 'event-conflict',
        symbol: 'MSFT',
        event: 'Product recall',
        status: 'CONFLICTED',
        sourceCount: 2,
        expiresAt: '2026-11-30T10:00:00Z',
        sources: [],
      },
    ]
    const queryClient = new QueryClient()
    render(
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>,
    )

    expect(screen.getByText('AAPL · Quarterly revenue beat')).toBeTruthy()
    expect(screen.getByText(/Wartet auf eine zweite unabhängige Quelle/)).toBeTruthy()
    expect(screen.getByText(/automatischer Handel für dieses Ereignis gesperrt/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Example News: Apple reports quarterly results' })).toBeTruthy()
  })

  it('lets the user add a missing ticker directly from a buy recommendation', () => {
    mocks.recommendations = [
      {
        id: 'recommendation-1',
        symbol: 'AAPL',
        companyName: 'Apple',
        action: 'BUY',
        confidence: 0.9,
        reason: 'Positive product news',
        articleUrl: 'https://example.com/article',
        articleTitle: 'Apple announces a product',
        event: 'Positive product news',
        sourceCount: 1,
        sources: [],
        paperTrade: null,
      },
    ]
    const queryClient = new QueryClient()
    render(
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Zur Watchlist hinzufügen' }))

    expect(mocks.addWatchlistItem).toHaveBeenCalledWith({ data: { symbol: 'AAPL', companyName: 'Apple' } })
  })

  it('only offers the watchlist action for buy recommendations not already on the watchlist', () => {
    mocks.recommendations = [
      {
        id: 'recommendation-buy',
        symbol: 'AAPL',
        companyName: 'Apple',
        action: 'BUY',
        confidence: 0.9,
        reason: 'Positive product news',
        articleUrl: 'https://example.com/buy',
        articleTitle: 'Apple announces a product',
        event: 'Positive product news',
        sourceCount: 1,
        sources: [],
        paperTrade: null,
      },
      {
        id: 'recommendation-sell',
        symbol: 'MSFT',
        companyName: 'Microsoft',
        action: 'SELL',
        confidence: 0.9,
        reason: 'Negative product news',
        articleUrl: 'https://example.com/sell',
        articleTitle: 'Microsoft announces a product',
        event: 'Negative product news',
        sourceCount: 1,
        sources: [],
        paperTrade: null,
      },
    ]
    mocks.watchlist = [{ id: 'watchlist-aapl', symbol: 'AAPL', companyName: 'Apple', enabled: true }]
    const queryClient = new QueryClient()
    render(
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>,
    )

    expect(screen.queryByRole('button', { name: 'Zur Watchlist hinzufügen' })).toBeNull()
  })
})
