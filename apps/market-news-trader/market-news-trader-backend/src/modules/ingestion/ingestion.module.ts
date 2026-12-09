import { Module } from '@nestjs/common'

import { RssReader } from '@plusone/rss'
import { PrismaModule } from '@plusone/market-news-trader-persistence'

import { AnalysisModule } from '../analysis/analysis.module'
import { MarketDataModule } from '../market-data/market-data.module'
import { RecommendationsModule } from '../recommendations/recommendations.module'

import { IngestionController } from './ingestion.controller'
import { IngestionService } from './ingestion.service'

@Module({
  imports: [PrismaModule, AnalysisModule, MarketDataModule, RecommendationsModule],
  controllers: [IngestionController],
  providers: [IngestionService, RssReader],
})
export class IngestionModule {}
