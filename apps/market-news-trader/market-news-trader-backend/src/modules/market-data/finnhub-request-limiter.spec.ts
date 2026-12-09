import {
  FINNHUB_MAX_REQUESTS_PER_MINUTE,
  FinnhubRateLimitError,
  FinnhubRequestLimiter,
} from './finnhub-request-limiter'

describe('FinnhubRequestLimiter', () => {
  it('paces requests and limits them to 55 in any rolling minute', async () => {
    let now = 1_000
    const limiter = new FinnhubRequestLimiter({
      now: () => now,
      sleep: async (durationMs) => {
        now += durationMs
      },
    })
    const startedAt: Array<number> = []

    await Promise.all(
      Array.from({ length: FINNHUB_MAX_REQUESTS_PER_MINUTE + 1 }, () =>
        limiter.schedule(async () => {
          startedAt.push(now)
        }),
      ),
    )

    expect(startedAt).toHaveLength(FINNHUB_MAX_REQUESTS_PER_MINUTE + 1)
    expect(startedAt[1] - startedAt[0]).toBeGreaterThanOrEqual(1_091)
    const firstRequestAt = startedAt[0] ?? 0
    const lastRequestAt = startedAt.at(-1) ?? 0
    expect(lastRequestAt - firstRequestAt).toBeGreaterThanOrEqual(60_000)
  })

  it('honors Retry-After seconds and blocks requests without invoking them', async () => {
    let now = 1_000
    const limiter = new FinnhubRequestLimiter({
      now: () => now,
      sleep: async (durationMs) => {
        now += durationMs
      },
    })
    const request = vi.fn().mockResolvedValue('done')

    expect(limiter.recordRateLimit('12')).toEqual({ blockedUntil: 13_000, cooldownMs: 12_000, source: 'Retry-After' })
    await expect(limiter.schedule(request)).rejects.toBeInstanceOf(FinnhubRateLimitError)
    expect(request).not.toHaveBeenCalled()

    now = 13_000
    await expect(limiter.schedule(request)).resolves.toBe('done')
    expect(request).toHaveBeenCalledOnce()
  })

  it('accepts an HTTP-date Retry-After value', () => {
    const now = Date.parse('2026-12-06T16:00:00.000Z')
    const limiter = new FinnhubRequestLimiter({ now: () => now })

    expect(limiter.recordRateLimit('Sun, 06 Dec 2026 16:00:45 GMT')).toEqual({
      blockedUntil: now + 45_000,
      cooldownMs: 45_000,
      source: 'Retry-After',
    })
  })

  it('uses a bounded exponential cooldown when Retry-After is missing', () => {
    let now = 0
    const limiter = new FinnhubRequestLimiter({ now: () => now })
    const cooldowns: Array<number> = []

    for (const expected of [30_000, 60_000, 120_000, 240_000, 480_000, 900_000, 900_000]) {
      const result = limiter.recordRateLimit(null)
      cooldowns.push(result.cooldownMs)
      now = result.blockedUntil
      expect(result.cooldownMs).toBe(expected)
    }

    expect(cooldowns).toEqual([30_000, 60_000, 120_000, 240_000, 480_000, 900_000, 900_000])
  })
})
