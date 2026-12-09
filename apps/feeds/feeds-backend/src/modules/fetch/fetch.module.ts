import { HttpModule } from '@nestjs/axios'
import { Module } from '@nestjs/common'

import { RssReader } from '@plusone/rss'

import { FetchService } from './fetch.service'

@Module({
  imports: [HttpModule],
  providers: [FetchService, RssReader],
  controllers: [],
  exports: [FetchService],
})
export class FetchModule {}
