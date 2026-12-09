import { Module } from '@nestjs/common'

import { PrismaModule } from '@plusone/market-news-trader-persistence'

import { MarketDataModule } from '../market-data/market-data.module'

import { PaperTradingController } from './paper-trading.controller'
import { PaperTradingService } from './paper-trading.service'

@Module({
  imports: [PrismaModule, MarketDataModule],
  controllers: [PaperTradingController],
  providers: [PaperTradingService],
  exports: [PaperTradingService],
})
export class PaperTradingModule {}
