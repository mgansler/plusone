import { Module } from '@nestjs/common'

import { PrismaModule } from '@plusone/market-news-trader-persistence'

import { ArticlesController } from './articles.controller'
import { ArticlesService } from './articles.service'

@Module({
  imports: [PrismaModule],
  controllers: [ArticlesController],
  providers: [ArticlesService],
})
export class ArticlesModule {}
