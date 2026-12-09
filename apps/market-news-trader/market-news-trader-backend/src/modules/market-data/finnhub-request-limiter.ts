export const FINNHUB_MAX_REQUESTS_PER_MINUTE = 55

const RATE_WINDOW_MS = 60_000
const MIN_REQUEST_INTERVAL_MS = Math.ceil(RATE_WINDOW_MS / FINNHUB_MAX_REQUESTS_PER_MINUTE)
const INITIAL_COOLDOWN_MS = 30_000
const MAX_COOLDOWN_MS = 15 * 60_000

type FinnhubRequestLimiterOptions = {
  now?: () => number
  sleep?: (durationMs: number) => Promise<void>
}

export class FinnhubRateLimitError extends Error {
  constructor(private readonly blockedUntil: number) {
    super(`Finnhub requests are paused after a rate limit until ${new Date(blockedUntil).toISOString()}.`)
    this.name = FinnhubRateLimitError.name
  }
}

export class FinnhubRequestLimiter {
  private readonly now: () => number
  private readonly sleep: (durationMs: number) => Promise<void>
  private queue: Promise<void> = Promise.resolve()
  private requestTimes: Array<number> = []
  private lastRequestAt = Number.NEGATIVE_INFINITY
  private blockedUntil = 0
  private consecutiveRateLimits = 0

  constructor(options: FinnhubRequestLimiterOptions = {}) {
    this.now = options.now ?? Date.now
    this.sleep = options.sleep ?? ((durationMs) => new Promise((resolve) => setTimeout(resolve, durationMs)))
  }

  get isCoolingDown() {
    return this.blockedUntil > this.now()
  }

  get nextAllowedAt() {
    return this.blockedUntil
  }

  schedule<T>(request: () => Promise<T>): Promise<T> {
    const result = this.queue.then(async () => {
      await this.waitForSlot()
      this.throwIfCoolingDown()

      const startedAt = this.now()
      this.requestTimes.push(startedAt)
      this.lastRequestAt = startedAt
      return request()
    })

    this.queue = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  }

  recordRateLimit(retryAfter: string | null) {
    this.consecutiveRateLimits++
    const now = this.now()
    const retryAfterMs = this.parseRetryAfter(retryAfter, now)
    const cooldownMs = retryAfterMs ?? this.fallbackCooldownMs()
    this.blockedUntil = Math.max(this.blockedUntil, now + cooldownMs)
    return {
      blockedUntil: this.blockedUntil,
      cooldownMs: this.blockedUntil - now,
      source: retryAfterMs ? 'Retry-After' : 'backoff',
    }
  }

  recordSuccess() {
    this.consecutiveRateLimits = 0
  }

  private async waitForSlot() {
    while (true) {
      this.throwIfCoolingDown()
      const now = this.now()
      this.requestTimes = this.requestTimes.filter((startedAt) => now - startedAt < RATE_WINDOW_MS)

      const spacingWaitMs = this.lastRequestAt + MIN_REQUEST_INTERVAL_MS - now
      const windowWaitMs =
        this.requestTimes.length >= FINNHUB_MAX_REQUESTS_PER_MINUTE ? this.requestTimes[0] + RATE_WINDOW_MS - now : 0
      const waitMs = Math.max(spacingWaitMs, windowWaitMs)
      if (waitMs <= 0) {
        return
      }

      await this.sleep(waitMs)
    }
  }

  private throwIfCoolingDown() {
    if (this.isCoolingDown) {
      throw new FinnhubRateLimitError(this.blockedUntil)
    }
  }

  private parseRetryAfter(retryAfter: string | null, now: number) {
    if (!retryAfter) {
      return null
    }

    const value = retryAfter.trim()
    if (/^\d+(?:\.\d+)?$/.test(value)) {
      const seconds = Number(value)
      return seconds > 0 ? Math.ceil(seconds * 1_000) : null
    }

    const retryAt = Date.parse(value)
    return Number.isFinite(retryAt) && retryAt > now ? retryAt - now : null
  }

  private fallbackCooldownMs() {
    const exponent = Math.min(this.consecutiveRateLimits - 1, 10)
    return Math.min(INITIAL_COOLDOWN_MS * 2 ** exponent, MAX_COOLDOWN_MS)
  }
}
