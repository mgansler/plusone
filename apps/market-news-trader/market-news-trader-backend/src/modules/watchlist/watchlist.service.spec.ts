import { ConflictException } from '@nestjs/common'

import type { PrismaService } from '@plusone/market-news-trader-persistence'

import { WatchlistService } from './watchlist.service'

describe('WatchlistService', () => {
  it('normalizes symbols and company names before creating an item', async () => {
    const prisma = {
      watchlistItem: { create: vi.fn().mockResolvedValue({ id: 'item-1' }) },
    } as unknown as PrismaService
    const service = new WatchlistService(prisma)

    await service.create({ symbol: ' aapl ', companyName: ' Apple ' })

    expect(prisma.watchlistItem.create).toHaveBeenCalledWith({
      data: { symbol: 'AAPL', companyName: 'Apple' },
    })
  })

  it('maps duplicate ticker symbols to a conflict response', async () => {
    const prisma = {
      watchlistItem: { create: vi.fn().mockRejectedValue({ code: 'P2002' }) },
    } as unknown as PrismaService
    const service = new WatchlistService(prisma)

    await expect(service.create({ symbol: 'AAPL' })).rejects.toBeInstanceOf(ConflictException)
  })
})
