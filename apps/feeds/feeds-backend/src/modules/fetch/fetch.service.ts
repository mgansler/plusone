import { Injectable, Logger } from '@nestjs/common'
import { Item } from 'rss-parser'

import { RssReader } from '@plusone/rss'

@Injectable()
export class FetchService {
  private readonly logger = new Logger(FetchService.name)

  constructor(private readonly rssReader: RssReader) {}

  async fetchFeedItems(uri: string): Promise<Array<Item>> {
    return this.rssReader.fetchFeedItems(uri, (message) => this.logger.warn(message))
  }
}
