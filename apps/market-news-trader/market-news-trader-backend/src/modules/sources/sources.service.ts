import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'

import { isUniqueConstraintError, PrismaService } from '@plusone/market-news-trader-persistence'

import type { CreateSourceDto, UpdateSourceDto } from './source.dto'

@Injectable()
export class SourcesService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.orm.FeedSource.orderBy((source) => source.name.asc()).all()
  }

  async create(dto: CreateSourceDto) {
    try {
      return await this.prisma.orm.FeedSource.create({ name: dto.name.trim(), feedUrl: dto.feedUrl.trim() })
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('A source with this feed URL already exists.')
      }
      throw error
    }
  }

  async update(id: string, dto: UpdateSourceDto) {
    try {
      const updated = await this.prisma.orm.FeedSource.where({ id }).updateFirst({
        ...(dto.name === undefined ? {} : { name: dto.name.trim() }),
        ...(dto.feedUrl === undefined ? {} : { feedUrl: dto.feedUrl.trim() }),
        ...(dto.enabled === undefined ? {} : { enabled: dto.enabled }),
      })
      if (!updated) {
        throw new NotFoundException('Source not found.')
      }
      return updated
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('A source with this feed URL already exists.')
      }
      throw error
    }
  }

  async remove(id: string) {
    const source = await this.prisma.orm.FeedSource.where({ id }).select('id').first()
    if (!source) {
      throw new NotFoundException('Source not found.')
    }
    const articles = await this.prisma.orm.Article.where({ feedSourceId: id }).aggregate((aggregate) => ({
      count: aggregate.count(),
    }))
    if (articles.count > 0) {
      throw new ConflictException('Sources with stored articles cannot be deleted. Disable the source instead.')
    }

    const deleted = await this.prisma.orm.FeedSource.where({ id }).deleteFirst()
    if (!deleted) {
      throw new NotFoundException('Source not found.')
    }
    return { deleted: true }
  }
}
