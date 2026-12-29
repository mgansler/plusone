import * as Parser from 'rss-parser'

import { defaultArticleBuilder } from './default'
import { fefeArticleBuilder } from './fefe'
import { theyCanTalkArticleBuilder } from './they-can-talk'
import { xkcdAtomArticleBuilder, xkcdRssArticleBuilder } from './xkcd'
import { youtubeArticleBuilder } from './youtube'

export type ArticleBuilderFn = (item: Parser.Item & { id?: string }) => Promise<ArticleInput>

export type ArticleInput = {
  content?: string | null
  date?: Date | string
  guid?: string
  id?: string
  link?: string | null
  title?: string | null
}

export function getArticleBuilderFunction(feedUrl: string): ArticleBuilderFn {
  switch (new URL(feedUrl).hostname) {
    case 'blog.fefe.de':
      return fefeArticleBuilder
    case 'theycantalk.com':
      return theyCanTalkArticleBuilder
    case 'xkcd.com':
      return new URL(feedUrl).pathname === '/atom.xml' ? xkcdAtomArticleBuilder : xkcdRssArticleBuilder
    case 'www.youtube.com':
      return youtubeArticleBuilder
    default:
      return defaultArticleBuilder
  }
}
