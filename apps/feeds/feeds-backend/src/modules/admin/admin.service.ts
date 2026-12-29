import { Injectable } from '@nestjs/common'

import { PrismaService } from '@plusone/feeds-persistence'

import { AdminStatsResponseDto } from './admin-stats.dto'

@Injectable()
export class AdminService {
  constructor(private readonly prismaService: PrismaService) {}

  async getStats(): Promise<AdminStatsResponseDto> {
    const [articleCount, feedCount, userCount] = await this.prismaService.db.transaction((tx) =>
      Promise.all([
        tx.orm.public.Article.aggregate((aggregate) => ({ count: aggregate.count() })),
        tx.orm.public.Feed.aggregate((aggregate) => ({ count: aggregate.count() })),
        tx.orm.public.User.aggregate((aggregate) => ({ count: aggregate.count() })),
      ]),
    )

    return {
      articleCount: articleCount.count,
      feedCount: feedCount.count,
      userCount: userCount.count,
    }
  }
}
