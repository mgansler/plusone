import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'

import { isUniqueConstraintError, PrismaService } from '@plusone/market-news-trader-persistence'

import type { CreateWatchlistItemDto, UpdateWatchlistItemDto } from './watchlist.dto'

@Injectable()
export class WatchlistService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.orm.WatchlistItem.orderBy((item) => item.symbol.asc()).all()
  }

  async create(dto: CreateWatchlistItemDto) {
    try {
      return await this.prisma.orm.WatchlistItem.create({
        symbol: dto.symbol.trim().toUpperCase(),
        ...(dto.companyName === undefined ? {} : { companyName: dto.companyName.trim() }),
      })
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(`Ticker ${dto.symbol.toUpperCase()} is already on the watchlist.`)
      }
      throw error
    }
  }

  async update(id: string, dto: UpdateWatchlistItemDto) {
    const updated = await this.prisma.orm.WatchlistItem.where({ id }).updateFirst({
      ...(dto.companyName === undefined ? {} : { companyName: dto.companyName.trim() }),
      ...(dto.enabled === undefined ? {} : { enabled: dto.enabled }),
    })
    if (!updated) {
      throw new NotFoundException('Watchlist item not found.')
    }
    return updated
  }

  async remove(id: string) {
    const deleted = await this.prisma.orm.WatchlistItem.where({ id }).deleteFirst()
    if (!deleted) {
      throw new NotFoundException('Watchlist item not found.')
    }
    return { deleted: true }
  }
}
