import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'

import { PrismaService } from '@plusone/market-news-trader-persistence'

import type { CreateSourceDto, UpdateSourceDto } from './source.dto'

function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : undefined
}

@Injectable()
export class SourcesService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.feedSource.findMany({ orderBy: { name: 'asc' } })
  }

  async create(dto: CreateSourceDto) {
    try {
      return await this.prisma.feedSource.create({ data: { name: dto.name.trim(), feedUrl: dto.feedUrl.trim() } })
    } catch (error) {
      if (errorCode(error) === 'P2002') {
        throw new ConflictException('A source with this feed URL already exists.')
      }
      throw error
    }
  }

  async update(id: string, dto: UpdateSourceDto) {
    try {
      return await this.prisma.feedSource.update({
        where: { id },
        data: {
          ...(dto.name === undefined ? {} : { name: dto.name.trim() }),
          ...(dto.feedUrl === undefined ? {} : { feedUrl: dto.feedUrl.trim() }),
          ...(dto.enabled === undefined ? {} : { enabled: dto.enabled }),
        },
      })
    } catch (error) {
      if (errorCode(error) === 'P2025') {
        throw new NotFoundException('Source not found.')
      }
      if (errorCode(error) === 'P2002') {
        throw new ConflictException('A source with this feed URL already exists.')
      }
      throw error
    }
  }

  async remove(id: string) {
    const source = await this.prisma.feedSource.findUnique({
      where: { id },
      select: { id: true, _count: { select: { articles: true } } },
    })
    if (!source) {
      throw new NotFoundException('Source not found.')
    }
    if (source._count.articles > 0) {
      throw new ConflictException('Sources with stored articles cannot be deleted. Disable the source instead.')
    }

    try {
      await this.prisma.feedSource.delete({ where: { id } })
      return { deleted: true }
    } catch (error) {
      if (errorCode(error) === 'P2025') {
        throw new NotFoundException('Source not found.')
      }
      throw error
    }
  }
}
