import { z } from 'zod'

export const configSchema = z.object({
  MARKET_NEWS_TRADER_DATABASE_URL: z.string().startsWith('file:').min(6),
  OLLAMA_BASE_URL: z.string().url().default('http://localhost:11434'),
  OLLAMA_MODEL: z.string().min(1).optional(),
  FINNHUB_API_KEY: z.string().min(1).optional(),
  MARKET_NEWS_TRADER_ADMIN_PASSWORD: z.string().min(12).optional(),
  MARKET_NEWS_TRADER_FILE_LOGGER_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((enabled) => enabled === 'true'),
  PAPER_STARTING_CASH: z.coerce.number().positive().default(10_000),
  PAPER_ORDER_PERCENT: z.coerce.number().min(0.01).max(100).default(5),
  PAPER_MAX_POSITION_PERCENT: z.coerce.number().min(0.01).max(100).default(20),
  MIN_RECOMMENDATION_CONFIDENCE: z.coerce.number().min(0).max(1).default(0.75),
  EVENT_CORROBORATION_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  EVENT_MATCH_CONFIDENCE: z.coerce.number().min(0).max(1).default(0.85),
  EVENT_MATCH_LOOKBACK_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  INGESTION_INTERVAL_MINUTES: z.coerce.number().int().min(1).max(60).default(10),
  PORT: z.coerce.number().int().positive().default(3105),
})

export type Config = z.infer<typeof configSchema>
