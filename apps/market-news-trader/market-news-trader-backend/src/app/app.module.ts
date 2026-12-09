import { join } from 'node:path'

import { Module } from '@nestjs/common'
import type { MiddlewareConsumer, NestModule } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { ScheduleModule } from '@nestjs/schedule'
import { ServeStaticModule } from '@nestjs/serve-static'

import { RequestLoggerMiddleware } from '@plusone/nestjs-services'
import { PrismaModule } from '@plusone/market-news-trader-persistence'

import { ArticlesModule } from '../modules/articles/articles.module'
import { AnalysisModule } from '../modules/analysis/analysis.module'
import { HealthModule } from '../modules/health/health.module'
import { IngestionModule } from '../modules/ingestion/ingestion.module'
import { MarketDataModule } from '../modules/market-data/market-data.module'
import { PaperTradingModule } from '../modules/paper-trading/paper-trading.module'
import { RecommendationsModule } from '../modules/recommendations/recommendations.module'
import { SourcesModule } from '../modules/sources/sources.module'
import { WatchlistModule } from '../modules/watchlist/watchlist.module'

import { configSchema } from './config'

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        'apps/market-news-trader/market-news-trader-backend/.env.local',
        'apps/market-news-trader/market-news-trader-backend/.local.env',
        'libs/market-news-trader/persistence/.local.env',
      ],
      validate: configSchema.parse,
    }),
    ScheduleModule.forRoot(),
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, 'web'),
      renderPath: new RegExp(/^(?!\/api\/).*/),
    }),
    PrismaModule,
    HealthModule,
    SourcesModule,
    WatchlistModule,
    ArticlesModule,
    IngestionModule,
    AnalysisModule,
    MarketDataModule,
    PaperTradingModule,
    RecommendationsModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(RequestLoggerMiddleware)
      // excludes are matched without the global prefix
      .exclude('/health')
      .forRoutes('*')
  }
}
