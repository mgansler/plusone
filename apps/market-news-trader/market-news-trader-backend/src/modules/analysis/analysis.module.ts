import { Module } from '@nestjs/common'

import { PrismaModule } from '@plusone/market-news-trader-persistence'

import { RecommendationsModule } from '../recommendations/recommendations.module'

import { AnalysisController } from './analysis.controller'
import { AnalysisService } from './analysis.service'
import { OllamaModule } from './ollama.module'

@Module({
  imports: [PrismaModule, RecommendationsModule, OllamaModule],
  controllers: [AnalysisController],
  providers: [AnalysisService],
  exports: [AnalysisService],
})
export class AnalysisModule {}
