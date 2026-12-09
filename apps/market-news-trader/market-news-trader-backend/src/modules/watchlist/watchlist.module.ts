import { Module } from '@nestjs/common'

import { PrismaModule } from '@plusone/market-news-trader-persistence'

import { WatchlistController } from './watchlist.controller'
import { WatchlistService } from './watchlist.service'

@Module({
  imports: [PrismaModule],
  controllers: [WatchlistController],
  providers: [WatchlistService],
  exports: [WatchlistService],
})
export class WatchlistModule {}
