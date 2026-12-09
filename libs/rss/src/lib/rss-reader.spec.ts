import type { Item } from 'rss-parser'

import { RSS_REQUEST_HEADERS, RssReader } from './rss-reader'

describe('RssReader', () => {
  it('returns parsed feed items', async () => {
    const items = [{ title: 'Market update' }] as Array<Item>
    const parser = { parseURL: vi.fn().mockResolvedValue({ items }) }
    const reader = new RssReader(parser)

    await expect(reader.fetchFeedItems('https://example.com/feed.xml')).resolves.toEqual(items)
    expect(parser.parseURL).toHaveBeenCalledWith('https://example.com/feed.xml')
  })

  it('returns an empty list and reports connection failures', async () => {
    const error = Object.assign(new Error('connection refused'), { code: 'ECONNREFUSED' })
    const parser = { parseURL: vi.fn().mockRejectedValue(error) }
    const reader = new RssReader(parser)
    const warn = vi.fn()

    await expect(reader.fetchFeedItems('https://example.com/feed.xml', warn)).resolves.toEqual([])
    expect(warn).toHaveBeenCalledWith('Failed to connect to https://example.com/feed.xml.')
  })

  it('returns an empty list and reports other parsing failures', async () => {
    const parser = { parseURL: vi.fn().mockRejectedValue(new Error('invalid xml')) }
    const reader = new RssReader(parser)
    const warn = vi.fn()

    await expect(reader.fetchFeedItems('https://example.com/feed.xml', warn)).resolves.toEqual([])
    expect(warn).toHaveBeenCalledWith('Error: invalid xml (https://example.com/feed.xml)')
  })

  it('constructs the default RSS parser in the production module format', () => {
    expect(() => new RssReader()).not.toThrow()
  })

  it('uses a descriptive user agent instead of the rss-parser default', () => {
    expect(RSS_REQUEST_HEADERS['User-Agent']).toBe('PlusOneRssReader/1.0')
  })
})
