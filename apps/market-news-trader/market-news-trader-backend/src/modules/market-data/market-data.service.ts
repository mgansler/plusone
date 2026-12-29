import { BadRequestException, Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { z } from 'zod'

import { PrismaService } from '@plusone/market-news-trader-persistence'

import { FinnhubQuoteSchema } from './finnhub-quote.schema'
import { FinnhubRateLimitError, FinnhubRequestLimiter } from './finnhub-request-limiter'

export type MarketQuote = {
  symbol: string
  price: number
  currency: string
  observedAt: Date
}

type CachedQuote = {
  quote: MarketQuote
  cachedAt: number
}

type FinnhubSymbol = {
  symbol: string
  description: string
  type: string
}

type CachedSymbol = {
  result: FinnhubSymbol | null
  cachedAt: number
}

const FinnhubSymbolSearchSchema = z
  .object({
    result: z.array(
      z
        .object({
          symbol: z.string().min(1),
          description: z.string().optional(),
          displaySymbol: z.string().optional(),
          type: z.string().optional(),
        })
        .passthrough(),
    ),
  })
  .passthrough()

const QUOTE_CACHE_MS = 5 * 60_000
const SYMBOL_CACHE_MS = 6 * 60 * 60_000
export const MAX_QUOTE_AGE_MS = 7 * 24 * 60 * 60_000

@Injectable()
export class MarketDataService {
  private readonly logger = new Logger(MarketDataService.name)
  private readonly cache = new Map<string, CachedQuote>()
  private readonly symbolCache = new Map<string, CachedSymbol>()
  private readonly finnHubLimiter = new FinnhubRequestLimiter()

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly config: ConfigService,
  ) {}

  async getQuote(symbolValue: string): Promise<MarketQuote> {
    const symbol = symbolValue.trim().toUpperCase()
    if (!/^[A-Z][A-Z0-9.-]{0,9}$/.test(symbol)) {
      throw new BadRequestException('The requested ticker symbol is invalid.')
    }

    const cached = this.cache.get(symbol)
    if (cached && Date.now() - cached.cachedAt < QUOTE_CACHE_MS) {
      this.logger.debug(`Using cached Finnhub quote for ${symbol}.`)
      return cached.quote
    }

    const apiKey = this.config.get<string>('FINNHUB_API_KEY')
    if (!apiKey) {
      throw new ServiceUnavailableException('Set FINNHUB_API_KEY to enable quote retrieval.')
    }

    const url = new URL('https://finnhub.io/api/v1/quote')
    url.searchParams.set('symbol', symbol)
    let response: Response
    try {
      response = await this.requestFinnhub(url, apiKey, `quote for ${symbol}`)
    } catch (error) {
      if (error instanceof FinnhubRateLimitError) {
        throw new ServiceUnavailableException(error.message)
      }
      const message = error instanceof Error ? error.message : String(error)
      this.logger.warn(`Finnhub request for ${symbol} failed: ${message}`)
      throw new ServiceUnavailableException(`Finnhub quote service is unavailable: ${message}`)
    }
    if (!response.ok) {
      const body = this.safeExcerpt(await response.text(), apiKey)
      const details = body ? ` Response: ${body}` : ''
      const statusText = response.statusText ? ` ${response.statusText}` : ''
      const cooldown =
        response.status === 429
          ? ` All Finnhub requests are paused until ${new Date(this.finnHubLimiter.nextAllowedAt).toISOString()}.`
          : ''
      const message = `Finnhub quote request failed with HTTP ${response.status}${statusText}.${details}${cooldown}`
      if (response.status !== 429) {
        this.logger.warn(`${message} Symbol: ${symbol}.`)
      }
      throw new ServiceUnavailableException(message)
    }

    const responseText = await response.text()
    const payload = this.parseJsonResponse(responseText, 'quote', symbol, apiKey)
    if (
      typeof payload === 'object' &&
      payload !== null &&
      'c' in payload &&
      payload.c === 0 &&
      't' in payload &&
      payload.t === 0
    ) {
      const message = `Finnhub returned no quote data for ${symbol} (price: 0, timestamp: 0).`
      this.logger.warn(message)
      throw new ServiceUnavailableException(message)
    }

    const parsedQuote = FinnhubQuoteSchema.safeParse(payload)
    if (!parsedQuote.success) {
      const message = this.invalidResponseMessage('quote', symbol, payload, parsedQuote.error.issues, apiKey)
      this.logger.warn(message)
      throw new ServiceUnavailableException(message)
    }
    const quote = parsedQuote.data
    const observedAt = new Date(quote.t * 1_000)
    const age = Date.now() - observedAt.getTime()
    if (quote.c <= 0 || age > MAX_QUOTE_AGE_MS || age < -5 * 60_000) {
      this.logger.warn(`Finnhub returned no usable recent quote for ${symbol}.`)
      throw new ServiceUnavailableException(`Finnhub returned no usable recent quote for ${symbol}.`)
    }

    const savedQuote = await this.prisma.orm.MarketQuote.upsert({
      create: { symbol, price: String(quote.c), currency: 'USD', source: 'finnhub', fetchedAt: observedAt },
      update: { price: String(quote.c), currency: 'USD', source: 'finnhub', fetchedAt: observedAt },
      conflictOn: ['symbol'],
    })
    const result = {
      symbol,
      price: Number(savedQuote.price),
      currency: savedQuote.currency,
      observedAt: savedQuote.fetchedAt,
    }
    this.cache.set(symbol, { quote: result, cachedAt: Date.now() })
    this.logger.log(
      `Stored Finnhub quote for ${symbol}: ${result.price} ${result.currency}, observed ${result.observedAt.toISOString()}.`,
    )
    return result
  }

  async findSymbol(symbolValue: string): Promise<FinnhubSymbol | null> {
    const symbol = symbolValue.trim().toUpperCase()
    if (!/^[A-Z][A-Z0-9.-]{0,9}$/.test(symbol)) {
      throw new BadRequestException('The requested ticker symbol is invalid.')
    }

    const cached = this.symbolCache.get(symbol)
    if (cached && Date.now() - cached.cachedAt < SYMBOL_CACHE_MS) {
      this.logger.debug(`Using cached Finnhub symbol lookup for ${symbol}.`)
      return cached.result
    }

    const apiKey = this.config.get<string>('FINNHUB_API_KEY')
    if (!apiKey) {
      throw new ServiceUnavailableException('Set FINNHUB_API_KEY to enable symbol validation.')
    }

    const url = new URL('https://finnhub.io/api/v1/search')
    url.searchParams.set('q', symbol)
    let response: Response
    try {
      response = await this.requestFinnhub(url, apiKey, `symbol search for ${symbol}`)
    } catch (error) {
      if (error instanceof FinnhubRateLimitError) {
        throw new ServiceUnavailableException(error.message)
      }
      const message = error instanceof Error ? error.message : String(error)
      this.logger.warn(`Finnhub symbol search for ${symbol} failed: ${message}`)
      throw new ServiceUnavailableException(`Finnhub symbol search service is unavailable: ${message}`)
    }
    if (!response.ok) {
      const body = this.safeExcerpt(await response.text(), apiKey)
      const details = body ? ` Response: ${body}` : ''
      const cooldown =
        response.status === 429
          ? ` All Finnhub requests are paused until ${new Date(this.finnHubLimiter.nextAllowedAt).toISOString()}.`
          : ''
      const message = `Finnhub symbol search failed with HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}.${details}${cooldown}`
      if (response.status !== 429) {
        this.logger.warn(`${message} Symbol: ${symbol}.`)
      }
      throw new ServiceUnavailableException(message)
    }

    const responseText = await response.text()
    const payload = this.parseJsonResponse(responseText, 'symbol search', symbol, apiKey)
    const parsedSymbols = FinnhubSymbolSearchSchema.safeParse(payload)
    if (!parsedSymbols.success) {
      const message = this.invalidResponseMessage('symbol search', symbol, payload, parsedSymbols.error.issues, apiKey)
      this.logger.warn(message)
      throw new ServiceUnavailableException(message)
    }

    const match = parsedSymbols.data.result.find((candidate) => candidate.symbol.toUpperCase() === symbol)
    const result = match
      ? {
          symbol: match.symbol,
          description: match.description ?? match.displaySymbol ?? match.symbol,
          type: match.type ?? 'Unknown',
        }
      : null
    this.symbolCache.set(symbol, { result, cachedAt: Date.now() })
    if (result) {
      this.logger.log(`Finnhub symbol directory confirmed ${symbol} as ${result.description} (${result.type}).`)
    } else {
      this.logger.warn(`Finnhub symbol directory returned no exact match for ${symbol}.`)
    }
    return result
  }

  async refreshWatchlistQuotes() {
    if (!this.config.get<string>('FINNHUB_API_KEY')) {
      this.logger.warn('Watchlist quote refresh skipped because FINNHUB_API_KEY is not configured.')
      return { checked: 0, updated: 0, failed: 0 }
    }

    const watchlist = await this.prisma.orm.WatchlistItem.where({ enabled: true })
      .select('symbol')
      .orderBy((item) => item.symbol.asc())
      .all()
    let updated = 0
    let failed = 0
    let checked = 0

    for (const { symbol } of watchlist) {
      checked++
      try {
        await this.getQuote(symbol)
        updated++
      } catch (error) {
        failed++
        if (this.finnHubLimiter.isCoolingDown) {
          break
        }
        this.logger.warn(`Could not refresh the watchlist quote for ${symbol}: ${this.errorMessage(error)}`)
      }
    }

    this.logger.log(`Watchlist quote refresh completed: ${updated}/${checked} checked, ${failed} failed.`)
    return { checked, updated, failed }
  }

  private async requestFinnhub(url: URL, apiKey: string, description: string) {
    return this.finnHubLimiter.schedule(async () => {
      this.logger.log(`Requesting Finnhub ${description}.`)
      const response = await fetch(url, {
        headers: { 'X-Finnhub-Token': apiKey },
        signal: AbortSignal.timeout(15_000),
      })

      if (response.status === 429) {
        const cooldown = this.finnHubLimiter.recordRateLimit(response.headers.get('Retry-After'))
        this.logger.warn(
          `Finnhub rate limit reached for ${description}; all Finnhub requests paused until ${new Date(cooldown.blockedUntil).toISOString()} (${Math.ceil(cooldown.cooldownMs / 1_000)}s, ${cooldown.source}).`,
        )
      } else if (response.ok) {
        this.finnHubLimiter.recordSuccess()
      }

      return response
    })
  }

  async findStoredQuote(symbolValue: string): Promise<MarketQuote | null> {
    const symbol = symbolValue.trim().toUpperCase()
    const quote = await this.prisma.orm.MarketQuote.where({ symbol }).first()
    if (!quote) {
      return null
    }
    return {
      symbol: quote.symbol,
      price: Number(quote.price),
      currency: quote.currency,
      observedAt: quote.fetchedAt,
    }
  }

  private errorMessage(error: unknown) {
    return error instanceof Error ? error.message : String(error)
  }

  private parseJsonResponse(responseText: string, endpoint: string, symbol: string, apiKey: string): unknown {
    try {
      return JSON.parse(responseText)
    } catch {
      const excerpt = this.safeExcerpt(responseText, apiKey)
      const details = excerpt ? ` Response: ${excerpt}` : ''
      const message = `Finnhub returned invalid JSON in its ${endpoint} response for ${symbol}.${details}`
      this.logger.warn(message)
      throw new ServiceUnavailableException(message)
    }
  }

  private invalidResponseMessage(
    endpoint: string,
    symbol: string,
    payload: unknown,
    issues: Array<{ path: Array<PropertyKey>; message: string }>,
    apiKey: string,
  ) {
    const validation = issues
      .map(({ path, message }) => `${path.length ? path.map(String).join('.') : '<root>'}: ${message}`)
      .join('; ')
    const response = this.safeExcerpt(JSON.stringify(payload) ?? String(payload), apiKey)
    const details = response ? ` Response: ${response}` : ''
    return `Finnhub returned an invalid ${endpoint} response for ${symbol}. Validation: ${validation}.${details}`
  }

  private safeExcerpt(value: string, apiKey: string) {
    const sanitized = Array.from(value)
      .filter((character) => {
        const code = character.charCodeAt(0)
        return (code >= 0x20 && code !== 0x7f) || code === 0x09 || code === 0x0a || code === 0x0d
      })
      .join('')
      .replaceAll(apiKey, '[REDACTED]')
      .replace(/\s+/g, ' ')
      .trim()
    const excerpt = sanitized.slice(0, 500)
    return `${excerpt}${sanitized.length > excerpt.length ? '…' : ''}`
  }
}
