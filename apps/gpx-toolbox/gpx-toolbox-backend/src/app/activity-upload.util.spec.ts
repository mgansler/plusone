import { gzipSync } from 'node:zlib'

import { BadRequestException } from '@nestjs/common'

import { parseGpx } from '@plusone/gpx-toolbox-utils'

import { fitRecordsToGpx, readUploadedActivity } from './activity-upload.util'

describe('fitRecordsToGpx', () => {
  it('converts FIT GPS records to GPX with time, elevation, heart rate and cadence', () => {
    const xml = fitRecordsToGpx([
      {
        position_lat: 47.8,
        position_long: 11.5,
        timestamp: new Date('2024-01-02T03:04:05.000Z'),
        altitude: 123.4,
        heart_rate: 145,
        cadence: 87,
      },
    ])

    expect(parseGpx(xml)).toEqual([
      {
        latitude: 47.8,
        longitude: 11.5,
        elevation: 123.4,
        time: new Date('2024-01-02T03:04:05.000Z'),
        hr: 145,
        cad: 87,
      },
    ])
  })

  it('skips records without valid GPS coordinates', () => {
    const xml = fitRecordsToGpx([
      { position_lat: 91, position_long: 11 },
      { position_lat: 48, position_long: 11 },
    ])

    expect(parseGpx(xml)).toHaveLength(1)
  })

  it('rejects FIT activities without a GPS track', () => {
    expect(() => fitRecordsToGpx([{ heart_rate: 120 }])).toThrow('No track points found in FIT file')
  })
})

describe('readUploadedActivity', () => {
  it('returns uploaded GPX files without changing their content', async () => {
    const gpx = '<gpx><trk><trkseg><trkpt lat="48" lon="11"/></trkseg></trk></gpx>'

    await expect(
      readUploadedActivity({ buffer: Buffer.from(gpx), originalname: 'activity.GPX', size: Buffer.byteLength(gpx) }),
    ).resolves.toBe(gpx)
  })

  it('rejects missing, oversized and unsupported uploads', async () => {
    await expect(readUploadedActivity(undefined)).rejects.toThrow(BadRequestException)
    await expect(
      readUploadedActivity({ buffer: Buffer.from(''), originalname: 'activity.gpx', size: 50_000_001 }),
    ).rejects.toThrow('50 MB')
    await expect(
      readUploadedActivity({ buffer: Buffer.from(''), originalname: 'activity.fit', size: 0 }),
    ).rejects.toThrow('.gpx or .fit.gz')
  })

  it('rejects invalid compressed FIT data', async () => {
    const buffer = gzipSync(Buffer.from('not a FIT file'))

    await expect(
      readUploadedActivity({ buffer, originalname: 'activity.fit.gz', size: buffer.byteLength }),
    ).rejects.toThrow('Could not read FIT activity file')
  })
})
