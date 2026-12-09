import { Item } from 'rss-parser'

import { RssReader } from '@plusone/rss'

import { FetchService } from './fetch.service'

describe('FetchService', () => {
  it('delegates RSS requests to the shared reader and returns the items', async () => {
    const items = [{ title: 'Market update' }] as Array<Item>
    const rssReader = { fetchFeedItems: vi.fn().mockResolvedValue(items) } as unknown as RssReader
    const service = new FetchService(rssReader)

    await expect(service.fetchFeedItems('https://example.com/feed.xml')).resolves.toEqual(items)
    expect(rssReader.fetchFeedItems).toHaveBeenCalledWith('https://example.com/feed.xml', expect.any(Function))
  })
})
