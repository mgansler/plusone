import { Module } from '@nestjs/common'

import { PrismaModule } from '@plusone/market-news-trader-persistence'

import { SourcesController } from './sources.controller'
import { SourcesService } from './sources.service'

@Module({
  imports: [PrismaModule],
  controllers: [SourcesController],
  providers: [SourcesService],
  exports: [SourcesService],
})
export class SourcesModule {}
