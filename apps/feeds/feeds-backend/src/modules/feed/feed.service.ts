import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common'

import { Feed, isUniqueConstraintError, PrismaService, User } from '@plusone/feeds-persistence'

import { Sort } from '../../app/shared'
import { ArticleService } from '../article/article.service'
import { TokenPayload } from '../authentication/jwt.strategy'
import { DiscoverService } from '../discover/discover.service'
import { FetchService } from '../fetch/fetch.service'

import {
  DiscoverResponseDto,
  FeedDiscoverDto,
  FeedInputDto,
  FeedSettingsResponseDto,
  UpdateFeedSettingsInputDto,
  UserFeedResponseDto,
} from './feed.dto'

@Injectable()
export class FeedService {
  private readonly logger = new Logger(FeedService.name)

  constructor(
    private readonly prismaService: PrismaService,
    private readonly discoverService: DiscoverService,
    private readonly fetchService: FetchService,
    private readonly articleService: ArticleService,
  ) {}

  async discover({ url }: FeedDiscoverDto): Promise<DiscoverResponseDto> {
    const discoveredFeed = await this.discoverService.discoverFeedForWebsite(url)

    if (!discoveredFeed) {
      this.logger.log(`Could not discover feed for given URL: ${url}`)
      throw new HttpException('Could not find a feed', HttpStatus.NOT_FOUND)
    }

    return { title: discoveredFeed.title ?? null, feedUrl: discoveredFeed.feedUrl ?? null, url }
  }

  async create(feedInputDto: FeedInputDto, userId: User['id']): Promise<UserFeedResponseDto> {
    let originalTitle: string
    try {
      if (typeof feedInputDto.url !== 'undefined') {
        originalTitle = (await this.discover({ url: feedInputDto.url })).title ?? ''
      } else {
        originalTitle = feedInputDto.title ?? ''
      }
    } catch (e) {
      this.logger.warn(e)
      if (typeof feedInputDto.title === 'undefined' || feedInputDto.title.length < 1) {
        throw new HttpException('Feed discovery failed, you MUST provide a title.', HttpStatus.BAD_REQUEST)
      }
      const articles = await this.fetchService.fetchFeedItems(feedInputDto.feedUrl)
      if (articles.length === 0) {
        throw new HttpException('Could not find any articles for given URL, please check.', HttpStatus.BAD_REQUEST)
      }
      originalTitle = feedInputDto.title
    }

    try {
      // Convert items to articles first so this doesn't count towards the wait time of the transaction
      const items = await this.fetchService.fetchFeedItems(feedInputDto.feedUrl)
      const articles = await Promise.all(
        items.reverse().map((item) => this.articleService.itemToArticle(feedInputDto.feedUrl, item)),
      )

      return await this.prismaService.db.transaction(async (tx) => {
        const feed = await tx.orm.public.Feed.upsert({
          create: {
            feedUrl: feedInputDto.feedUrl,
            originalTitle,
          },
          update: {},
          conflictOn: ['feedUrl'],
        })

        await tx.orm.public.UserFeed.create({
          userId,
          feedId: feed.id,
          title: feedInputDto.title ?? originalTitle,
        })

        const userFeed = await tx.orm.public.UserFeed.where({ userId, feedId: feed.id }).include('tags').firstOrThrow()

        const feedSubscriberIds = (await tx.orm.public.UserFeed.where({ feedId: feed.id }).select('userId').all()).map(
          ({ userId: subscriberId }) => ({ userId: subscriberId }),
        )

        const articleIds: Array<string> = []
        for (const article of articles) {
          const guid = article.guid || article.id
          if (!guid) {
            continue
          }

          const storedArticle = await tx.orm.public.Article.upsert({
            create: {
              guid,
              feedId: feed.id,
              title: article.title,
              content: article.content,
              link: article.link,
              date: article.date ? new Date(article.date) : undefined,
            },
            update: { content: article.content, title: article.title },
            conflictOn: ['guid', 'feedId'],
          })
          articleIds.push(storedArticle.id)

          await tx.orm.public.UserArticle.createAll(
            feedSubscriberIds.map(({ userId: subscriberId }) => ({
              userId: subscriberId,
              articleId: storedArticle.id,
            })),
            { onConflict: 'skip', conflictOn: ['userId', 'articleId'] },
          )
        }

        const count = await tx.orm.public.UserArticle.where({ userId })
          .where((userArticle) => userArticle.articleId.in(articleIds))
          .aggregate((aggregate) => ({ count: aggregate.count() }))

        return {
          feedUrl: feed.feedUrl,
          originalTitle: feed.originalTitle,
          ...userFeed,
          order: userFeed.order === 'ASC' ? Sort.OldestFirst : Sort.NewestFirst,
          unreadCount: count.count,
        }
      })
    } catch (e) {
      if (isUniqueConstraintError(e)) {
        this.logger.warn(`User is already subscribed to feed: ${feedInputDto.title}.`)
        throw new HttpException('You are already subscribed to this feed', HttpStatus.CONFLICT)
      }
      this.logger.error(e)
      throw new HttpException('Internal Server Error', HttpStatus.INTERNAL_SERVER_ERROR)
    }
  }

  async import(feedInputDtos: Array<FeedInputDto>, userId: User['id']) {
    const urisWithoutArticles: Array<string> = []

    for (const feedInput of feedInputDtos) {
      const articles = await this.fetchService.fetchFeedItems(feedInput.feedUrl)
      if (articles.length === 0) {
        urisWithoutArticles.push(feedInput.feedUrl)
        continue
      }
      try {
        await this.create(feedInput, userId)
      } catch (e) {
        this.logger.error(e)
      }
    }

    if (urisWithoutArticles.length > 0) {
      this.logger.debug(`Could not find any articles for these uris:\n\t${urisWithoutArticles.join('\n\t')}`)
    }
  }

  async findFeedsToFetch(): Promise<Array<Feed>> {
    const userFeeds = await this.prismaService.orm.public.UserFeed.where({ disabled: false }).select('feedId').all()
    const feedIds = [...new Set(userFeeds.map(({ feedId }) => feedId))]
    return this.prismaService.orm.public.Feed.where((feed) => feed.id.in(feedIds)).all()
  }

  async findAllFor(user: TokenPayload): Promise<Array<UserFeedResponseDto>> {
    return this.prismaService.db.transaction(async (tx) => {
      const userFeeds = await tx.orm.public.UserFeed.include('tags')
        .include('feed')
        .where({ userId: user.id })
        .orderBy((userFeed) => userFeed.title.asc())
        .all()

      return Promise.all(
        userFeeds.map(async ({ feed, order, ...rest }) => {
          const articleIds = (await tx.orm.public.Article.where({ feedId: feed.id }).select('id').all()).map(
            ({ id }) => id,
          )
          const unread = await tx.orm.public.UserArticle.where({ userId: user.id, unread: true })
            .where((userArticle) => userArticle.articleId.in(articleIds))
            .aggregate((aggregate) => ({ count: aggregate.count() }))

          return {
            ...feed,
            order: order === 'DESC' ? Sort.NewestFirst : Sort.OldestFirst,
            ...rest,
            unreadCount: unread.count,
          }
        }),
      )
    })
  }

  async getFeedSettings(user: TokenPayload, feedId: Feed['id']): Promise<FeedSettingsResponseDto> {
    const entry = await this.prismaService.orm.public.UserFeed.where({ userId: user.id, feedId })
      .select('feedId', 'title', 'expandContent', 'order', 'includeRead', 'disabled')
      .firstOrThrow()

    return {
      id: entry.feedId,
      title: entry.title,
      expandContent: entry.expandContent,
      includeRead: entry.includeRead,
      disabled: entry.disabled,
      order: entry.order === 'ASC' ? Sort.OldestFirst : Sort.NewestFirst,
    }
  }

  async updateFeedSettings(
    user: TokenPayload,
    feedId: Feed['id'],
    { order, includeRead, expandContent, title, disabled }: UpdateFeedSettingsInputDto,
  ) {
    await this.prismaService.orm.public.UserFeed.where({ userId: user.id, feedId }).updateFirst({
      expandContent,
      order: order === Sort.NewestFirst ? 'DESC' : 'ASC',
      includeRead,
      title,
      disabled,
    })
  }
}
