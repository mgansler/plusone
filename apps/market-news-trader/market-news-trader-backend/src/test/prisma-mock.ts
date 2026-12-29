import { PrismaService } from '@plusone/market-news-trader-persistence'
import type { PrismaOrmMockOptions } from '@plusone/prisma-orm-testing'
import { createPrismaOrmMock } from '@plusone/prisma-orm-testing'

/** Fields of the market-news-trader schema that identify a single row, so `first()` maps to `findUnique`. */
const uniqueFields = [
  'id',
  'symbol',
  'feedUrl',
  'articleId',
  'recommendationId',
  'eventGroupId',
  ['portfolioId', 'symbol'],
] as const

export function createPrismaMock<TDelegates extends Record<string, unknown>>(
  delegates: TDelegates,
  options: PrismaOrmMockOptions = {},
) {
  return createPrismaOrmMock(PrismaService, delegates, { uniqueFields, ...options })
}
