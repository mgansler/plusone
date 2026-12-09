import { configSchema } from './config'

describe('configSchema', () => {
  it('accepts a SQLite database URL', () => {
    expect(configSchema.safeParse({ MARKET_NEWS_TRADER_DATABASE_URL: 'file:./market-news-trader.db' }).success).toBe(
      true,
    )
  })

  it('accepts a sufficiently long admin password and rejects a short one', () => {
    expect(
      configSchema.safeParse({
        MARKET_NEWS_TRADER_DATABASE_URL: 'file:./market-news-trader.db',
        MARKET_NEWS_TRADER_ADMIN_PASSWORD: 'a-strong-password',
      }).success,
    ).toBe(true)
    expect(
      configSchema.safeParse({
        MARKET_NEWS_TRADER_DATABASE_URL: 'file:./market-news-trader.db',
        MARKET_NEWS_TRADER_ADMIN_PASSWORD: 'too-short',
      }).success,
    ).toBe(false)
  })

  it('uses a five-percent order budget, twenty-percent position limit, and 24-hour event window by default', () => {
    expect(configSchema.parse({ MARKET_NEWS_TRADER_DATABASE_URL: 'file:./market-news-trader.db' })).toMatchObject({
      MARKET_NEWS_TRADER_FILE_LOGGER_ENABLED: false,
      PAPER_ORDER_PERCENT: 5,
      PAPER_MAX_POSITION_PERCENT: 20,
      EVENT_CORROBORATION_HOURS: 24,
      EVENT_MATCH_CONFIDENCE: 0.85,
      EVENT_MATCH_LOOKBACK_DAYS: 7,
    })
  })

  it('allows enabling file logging through configuration', () => {
    expect(
      configSchema.parse({
        MARKET_NEWS_TRADER_DATABASE_URL: 'file:./market-news-trader.db',
        MARKET_NEWS_TRADER_FILE_LOGGER_ENABLED: 'true',
      }).MARKET_NEWS_TRADER_FILE_LOGGER_ENABLED,
    ).toBe(true)
  })

  it('rejects a PostgreSQL database URL', () => {
    expect(
      configSchema.safeParse({
        MARKET_NEWS_TRADER_DATABASE_URL: 'postgresql://localhost/market_news_trader',
      }).success,
    ).toBe(false)
  })

  it('rejects an empty SQLite database URL', () => {
    expect(configSchema.safeParse({ MARKET_NEWS_TRADER_DATABASE_URL: 'file:' }).success).toBe(false)
  })

  it('rejects a per-position limit above 100 percent', () => {
    expect(
      configSchema.safeParse({
        MARKET_NEWS_TRADER_DATABASE_URL: 'file:./market-news-trader.db',
        PAPER_MAX_POSITION_PERCENT: 100.1,
      }).success,
    ).toBe(false)
  })
})
