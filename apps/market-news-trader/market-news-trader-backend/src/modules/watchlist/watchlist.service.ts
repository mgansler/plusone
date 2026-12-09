import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'

import { PrismaService } from '@plusone/market-news-trader-persistence'

import type { CreateWatchlistItemDto, UpdateWatchlistItemDto } from './watchlist.dto'

function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : undefined
}

@Injectable()
export class WatchlistService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.watchlistItem.findMany({ orderBy: { symbol: 'asc' } })
  }

  async create(dto: CreateWatchlistItemDto) {
    try {
      return await this.prisma.watchlistItem.create({
        data: {
          symbol: dto.symbol.trim().toUpperCase(),
          ...(dto.companyName === undefined ? {} : { companyName: dto.companyName.trim() }),
        },
      })
    } catch (error) {
      if (errorCode(error) === 'P2002') {
        throw new ConflictException(`Ticker ${dto.symbol.toUpperCase()} is already on the watchlist.`)
      }
      throw error
    }
  }

  async update(id: string, dto: UpdateWatchlistItemDto) {
    try {
      return await this.prisma.watchlistItem.update({
        where: { id },
        data: {
          ...(dto.companyName === undefined ? {} : { companyName: dto.companyName.trim() }),
          ...(dto.enabled === undefined ? {} : { enabled: dto.enabled }),
        },
      })
    } catch (error) {
      if (errorCode(error) === 'P2025') {
        throw new NotFoundException('Watchlist item not found.')
      }
      throw error
    }
  }

  async remove(id: string) {
    try {
      await this.prisma.watchlistItem.delete({ where: { id } })
      return { deleted: true }
    } catch (error) {
      if (errorCode(error) === 'P2025') {
        throw new NotFoundException('Watchlist item not found.')
      }
      throw error
    }
  }
}
