import { createRequire } from 'node:module'
import { resolve } from 'node:path'

import type { Item } from 'rss-parser'

type FeedParser = { parseURL: (uri: string) => Promise<{ items: Array<Item> }> }
type FeedParserConstructor = new (options: { timeout: number; headers: Record<string, string> }) => FeedParser
type WarningHandler = (message: string) => void

export const RSS_REQUEST_HEADERS = {
  'User-Agent': 'PlusOneRssReader/1.0',
  Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
}

const requireFromWorkspace = createRequire(resolve(process.cwd(), 'package.json'))

function createParser(): FeedParser {
  const Parser = requireFromWorkspace('rss-parser') as FeedParserConstructor
  return new Parser({ timeout: 30_000, headers: RSS_REQUEST_HEADERS })
}

export class RssReader {
  constructor(private readonly parser: FeedParser = createParser()) {}

  async fetchFeedItems(uri: string, onWarning?: WarningHandler): Promise<Array<Item>> {
    try {
      const feed = await this.parser.parseURL(uri)
      return feed.items
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined
      const message = code === 'ECONNREFUSED' ? `Failed to connect to ${uri}.` : `${error} (${uri})`
      onWarning?.(message)
      return []
    }
  }
}
