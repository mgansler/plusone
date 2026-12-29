import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Item } from 'rss-parser'
import { websearchToTsquery } from '@prisma/orm-postgres/target/full-text'

import { Article, Feed, PrismaService, User } from '@plusone/feeds-persistence'

import { Config, PAGE_SIZE, RECENTLY_READ_COUNT } from '../../app/config'
import { Pagination, Sort } from '../../app/shared'

import { ArticleResponseDto, PaginatedArticleResponseDto, StarArticleDto } from './article.dto'
import { ArticleInput, getArticleBuilderFunction } from './transformation/transformation'

type ArticleFindParams = Pagination & {
  sort: Sort
  searchTerm?: string
  feedId?: Feed['id']
  includeRead: boolean
  starred?: boolean
}

type MarkArticlesReadParams = {
  feedId?: Feed['id']
  searchTerm?: string
}

type UserArticleWhere = {
  userId: string
  starred?: boolean
  unread?: boolean
}

@Injectable()
export class ArticleService {
  private readonly logger = new Logger(ArticleService.name)

  constructor(
    private readonly prismaService: PrismaService,
    private readonly configService: ConfigService<Config, true>,
  ) {}

  async create(item: Item, feed: Feed) {
    const article = await this.itemToArticle(feed.feedUrl, item)
    const guid = article.guid || article.id

    if (!guid) {
      this.logger.warn(`Could not store article for ${feed.originalTitle} as guid is not a string`)
      this.logger.debug(`${article.title}: ${article.guid}`)
      return
    }

    const feedSubscriberIds = (
      await this.prismaService.orm.public.UserFeed.where({ feedId: feed.id }).select('userId').all()
    ).map(({ userId }) => ({ userId }))

    const storedArticle = await this.prismaService.orm.public.Article.upsert({
      create: {
        guid,
        feedId: feed.id,
        title: article.title,
        content: article.content,
        link: article.link,
        date: article.date ? new Date(article.date) : undefined,
      },
      update: {
        content: article.content,
        title: article.title,
      },
      conflictOn: ['guid', 'feedId'],
    })

    await this.prismaService.orm.public.UserArticle.createAll(
      feedSubscriberIds.map(({ userId }) => ({ userId, articleId: storedArticle.id })),
      { onConflict: 'skip', conflictOn: ['userId', 'articleId'] },
    )
  }

  async find(
    userId: User['id'],
    { cursor, sort, searchTerm, feedId, includeRead, starred }: ArticleFindParams,
  ): Promise<PaginatedArticleResponseDto> {
    this.logger.debug(`User is searching for '${searchTerm}', limited by '${feedId}', sorted: '${sort}'.`)

    const where: UserArticleWhere = { userId }
    if (typeof starred !== 'undefined') {
      where.starred = starred
    }
    const articleIds = await this.findArticleIds(feedId, searchTerm)

    return this.getArticlePage(this.normalizePagination(cursor), where, articleIds, { includeRead, sort })
  }

  async findRecentlyReadArticles(userId: User['id']): Promise<Array<ArticleResponseDto>> {
    const recentlyRead = await this.prismaService.orm.public.RecentlyRead.include('article', (article) =>
      article.include('UserArticle', (userArticles) =>
        userArticles.where({ userId }).select('starred', 'unread', 'cursor'),
      ),
    )
      .where({ userId })
      .orderBy((entry) => entry.cursor.desc())
      .all()

    return recentlyRead.flatMap(({ article }) => {
      const userArticle = article?.UserArticle[0]
      if (!article || !userArticle) {
        return []
      }

      const { UserArticle: _userArticle, ...articleData } = article
      return [
        { article: articleData, cursor: userArticle.cursor, unread: userArticle.unread, starred: userArticle.starred },
      ]
    })
  }

  async toggleUnreadForUser(articleId: Article['id'], userId: User['id'], unread: boolean) {
    return this.prismaService.db.transaction(async (tx) => {
      if (unread) {
        // Remove this article
        // Workaround until deleteIfExists is implemented: https://github.com/prisma/prisma/issues/9460
        await tx.orm.public.RecentlyRead.where({ userId, articleId }).deleteAll()
      } else {
        // Remove first entry if over limit and add a new entry
        const currentCursors = (
          await tx.orm.public.RecentlyRead.where({ userId })
            .select('cursor')
            .orderBy((entry) => entry.cursor.desc())
            .limit(Math.max(this.configService.get(RECENTLY_READ_COUNT) - 1, 1))
            .all()
        ).map(({ cursor }) => cursor)
        await tx.orm.public.RecentlyRead.where({ userId })
          .where((entry) => entry.cursor.notIn(currentCursors))
          .deleteAll()

        // Add this article to RecentlyRead
        await tx.orm.public.RecentlyRead.upsert({
          create: { articleId, userId },
          update: {},
          conflictOn: ['userId', 'articleId'],
        })
      }

      // UserArticle has no primary key, only a unique index, so Prisma 8 cannot address a single row with
      // updateFirst(). The filter matches at most one row; update it and read it back.
      if ((await tx.orm.public.UserArticle.where({ userId, articleId }).updateAndCount({ unread })) === 0) {
        throw new Error('Article not found for user')
      }
      return tx.orm.public.UserArticle.where({ userId, articleId })
        .include('article')
        .select('unread', 'cursor', 'starred')
        .firstOrThrow()
    })
  }

  async starArticle({ starred }: StarArticleDto, articleId: Article['id'], userId: User['id']) {
    // See toggleUnreadForUser: no updateFirst() on UserArticle
    const userArticles = this.prismaService.orm.public.UserArticle
    if ((await userArticles.where({ userId, articleId }).updateAndCount({ starred })) === 0) {
      throw new Error('Article not found for user')
    }
    return userArticles.where({ userId, articleId }).firstOrThrow()
  }

  async markArticlesRead({ feedId, searchTerm }: MarkArticlesReadParams, userId: User['id']) {
    const articleIds = await this.findArticleIds(feedId, searchTerm || undefined)
    const query = this.prismaService.orm.public.UserArticle.where({ userId }).with(
      (userArticles) =>
        articleIds !== undefined && userArticles.where((userArticle) => userArticle.articleId.in(articleIds)),
    )
    await query.updateAll({ unread: false })
  }

  async itemToArticle(feedUrl: Feed['feedUrl'], item: Item): Promise<ArticleInput> {
    return getArticleBuilderFunction(feedUrl)(item)
  }

  private normalizePagination(cursor?: Pagination['cursor']): { cursor?: number; take: number } {
    const isFirstRequest = !cursor || cursor === 'false' || Number(cursor) === 0
    return {
      cursor: isFirstRequest ? undefined : Number(cursor),
      take: this.configService.get(PAGE_SIZE),
    }
  }

  private async findArticleIds(feedId?: Feed['id'], searchTerm?: string): Promise<Array<string> | undefined> {
    if (typeof feedId === 'undefined' && typeof searchTerm === 'undefined') {
      return undefined
    }

    const articles = await this.prismaService.orm.public.Article.with(
      (query) => typeof feedId !== 'undefined' && query.where({ feedId }),
    )
      .with(
        (query) =>
          searchTerm && query.where((article) => article.title.fullTextMatches(websearchToTsquery(searchTerm))),
      )
      .select('id')
      .all()
    return articles.map(({ id }) => id)
  }

  private async getArticlePage(
    pagination: { cursor?: number; take: number },
    where: UserArticleWhere,
    articleIds: Array<string> | undefined,
    { includeRead, sort }: Pick<ArticleFindParams, 'includeRead' | 'sort'>,
  ): Promise<PaginatedArticleResponseDto> {
    return this.prismaService.db.transaction(async (tx) => {
      const userArticles = () =>
        tx.orm.public.UserArticle.where(where).with(
          (query) => articleIds !== undefined && query.where((userArticle) => userArticle.articleId.in(articleIds)),
        )

      const totalCount = await userArticles().aggregate((aggregate) => ({
        count: aggregate.count(),
      }))
      const unreadCount = await userArticles()
        .where({ unread: true })
        .aggregate((aggregate) => ({
          count: aggregate.count(),
        }))

      const readPage = async (unread: boolean | undefined, cursor: number | undefined, take: number) => {
        const pageQuery = tx.orm.public.UserArticle.where({ ...where, ...(unread === undefined ? {} : { unread }) })
          .with(
            (query) => articleIds !== undefined && query.where((userArticle) => userArticle.articleId.in(articleIds)),
          )
          .include('article')
          .select('unread', 'cursor', 'starred')
        const ordered =
          sort === Sort.NewestFirst
            ? pageQuery.orderBy((userArticle) => userArticle.cursor.desc())
            : pageQuery.orderBy((userArticle) => userArticle.cursor.asc())
        return cursor === undefined ? ordered.limit(take).all() : ordered.cursor({ cursor }).limit(take).all()
      }

      let content: Awaited<ReturnType<typeof readPage>>
      if (includeRead) {
        content = await readPage(undefined, pagination.cursor, pagination.take)
      } else {
        const cursorRow =
          pagination.cursor === undefined
            ? null
            : await tx.orm.public.UserArticle.where({ userId: where.userId, cursor: pagination.cursor })
                .select('unread')
                .first()

        if (cursorRow?.unread === false) {
          content = await readPage(false, pagination.cursor, pagination.take)
        } else {
          const unread = await readPage(true, pagination.cursor, pagination.take)
          const read =
            unread.length < pagination.take ? await readPage(false, undefined, pagination.take - unread.length) : []
          content = [...unread, ...read]
        }
      }

      return {
        content,
        totalCount: totalCount.count,
        lastCursor: content[content.length - 1]?.cursor,
        pageSize: this.configService.get(PAGE_SIZE),
        unreadCount: unreadCount.count,
      }
    })
  }
}
