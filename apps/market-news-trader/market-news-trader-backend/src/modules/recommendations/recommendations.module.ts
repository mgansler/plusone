import { Module } from '@nestjs/common'

import { PrismaModule } from '@plusone/market-news-trader-persistence'

import { MarketDataModule } from '../market-data/market-data.module'
import { PaperTradingModule } from '../paper-trading/paper-trading.module'
import { OllamaModule } from '../analysis/ollama.module'

import { RecommendationsController } from './recommendations.controller'
import { RecommendationsService } from './recommendations.service'

@Module({
  imports: [PrismaModule, PaperTradingModule, OllamaModule, MarketDataModule],
  controllers: [RecommendationsController],
  providers: [RecommendationsService],
  exports: [RecommendationsService],
})
export class RecommendationsModule {}
