import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common'

import { Feed, isUniqueConstraintError, PrismaService, User, UserTag } from '@plusone/feeds-persistence'

import { TagInputDto, TagResponseDto } from './tag.dto'

@Injectable()
export class TagService {
  private readonly logger = new Logger(TagService.name)

  constructor(private readonly prismaService: PrismaService) {}

  async getAll(userId: User['id']): Promise<Array<TagResponseDto>> {
    return this.prismaService.orm.public.UserTag.select('id', 'name', 'userId').where({ userId }).all()
  }

  async createTag(tagInput: TagInputDto, userId: User['id']): Promise<TagResponseDto> {
    try {
      return await this.prismaService.orm.public.UserTag.create({ name: tagInput.name, userId })
    } catch (e) {
      if (isUniqueConstraintError(e)) {
        this.logger.warn(`This tag already exists: ${tagInput.name}.`)
        throw new HttpException('You already have this tag', HttpStatus.CONFLICT)
      }
      this.logger.error(e)
      throw new HttpException('Internal Server Error', HttpStatus.INTERNAL_SERVER_ERROR)
    }
  }

  async deleteTag(id: UserTag['id'], userId: User['id']): Promise<void> {
    await this.prismaService.db.transaction(async (tx) => {
      const tag = await tx.orm.public.UserTag.whereUnique({ id }).select('userId').firstOrThrow()
      if (tag.userId !== userId) {
        throw new HttpException('This tag does not belong to you.', HttpStatus.FORBIDDEN)
      }
      await tx.orm.public.UserTag.whereUnique({ id }).deleteFirst()
    })
  }

  async getFeedTags(feedId: Feed['id'], userId: User['id']): Promise<Array<TagResponseDto>> {
    const feed = await this.prismaService.orm.public.UserFeed.where({ userId, feedId }).include('tags').firstOrThrow()
    return feed.tags
  }

  async attachToFeed(feedId: Feed['id'], tagId: UserTag['id'], userId: User['id']): Promise<void> {
    await this.prismaService.orm.public.UserFeed.where({ userId, feedId }).updateFirst({
      tags: (tags) => tags.connect({ id: tagId }),
    })
  }

  async detachFromFeed(feedId: Feed['id'], tagId: UserTag['id'], userId: User['id']): Promise<void> {
    await this.prismaService.orm.public.UserFeed.where({ userId, feedId }).updateFirst({
      tags: (tags) => tags.disconnect([{ id: tagId }]),
    })
  }
}
