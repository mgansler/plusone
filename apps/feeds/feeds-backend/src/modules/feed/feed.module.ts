import { Module } from '@nestjs/common'

import { PrismaModule } from '@plusone/feeds-persistence'

import { ArticleModule } from '../article/article.module'
import { AuthenticationModule } from '../authentication/authentication.module'
import { DiscoverModule } from '../discover/discover.module'
import { FetchModule } from '../fetch/fetch.module'
import { TagModule } from '../tag/tag.module'

import { FeedController } from './feed.controller'
import { FeedService } from './feed.service'

@Module({
  imports: [ArticleModule, AuthenticationModule, DiscoverModule, FetchModule, TagModule, PrismaModule],
  providers: [FeedService],
  exports: [FeedService],
  controllers: [FeedController],
})
export class FeedModule {}
