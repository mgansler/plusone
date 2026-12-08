import { gunzipSync } from 'node:zlib'

import { BadRequestException } from '@nestjs/common'
import FitParser, { ParsedFit } from 'fit-file-parser'

import { UploadedGpxFile } from './gpx-upload.util'

const MAX_ACTIVITY_FILE_SIZE = 50_000_000
const MAX_UNCOMPRESSED_FIT_SIZE = 250_000_000
type FitRecord = NonNullable<ParsedFit['records']>[number]

/** Reads an uploaded GPX activity, or converts a compressed FIT activity to GPX. */
export async function readUploadedActivity(file: UploadedGpxFile | undefined): Promise<string> {
  if (!file) {
    throw new BadRequestException('No activity file provided')
  }

  if (file.size > MAX_ACTIVITY_FILE_SIZE) {
    throw new BadRequestException('File size exceeds 50 MB limit')
  }

  const filename = file.originalname?.toLowerCase()
  if (filename?.endsWith('.gpx')) {
    return file.buffer.toString('utf-8')
  }
  if (!filename?.endsWith('.fit.gz')) {
    throw new BadRequestException('File must be a .gpx or .fit.gz file')
  }

  try {
    const fitFile = gunzipSync(file.buffer, { maxOutputLength: MAX_UNCOMPRESSED_FIT_SIZE })
    const parsed = await new FitParser({ force: false, mode: 'list' }).parseAsync(fitFile)
    return fitRecordsToGpx(parsed.records ?? [])
  } catch (error) {
    if (error instanceof BadRequestException) throw error
    throw new BadRequestException('Could not read FIT activity file')
  }
}

/** Converts GPS records from a FIT file to a GPX track with time, elevation and heart rate. */
export function fitRecordsToGpx(records: Array<FitRecord>): string {
  const points = records.filter(hasValidPosition).map((record) => fitRecordToGpxPoint(record))

  if (points.length === 0) {
    throw new BadRequestException('No track points found in FIT file')
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="gpx-toolbox" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">',
    '<trk><trkseg>',
    ...points,
    '</trkseg></trk>',
    '</gpx>',
  ].join('\n')
}

function hasValidPosition(record: FitRecord): record is FitRecord & { position_lat: number; position_long: number } {
  const { position_lat: latitude, position_long: longitude } = record
  return (
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  )
}

function fitRecordToGpxPoint(record: FitRecord & { position_lat: number; position_long: number }): string {
  const { position_lat: latitude, position_long: longitude } = record
  const altitude = record.enhanced_altitude ?? record.altitude
  const time =
    record.timestamp instanceof Date && Number.isFinite(record.timestamp.getTime())
      ? record.timestamp.toISOString()
      : undefined
  const extensions = [
    typeof record.heart_rate === 'number' && Number.isFinite(record.heart_rate) && record.heart_rate > 0
      ? `<gpxtpx:hr>${record.heart_rate}</gpxtpx:hr>`
      : '',
    typeof record.cadence === 'number' && Number.isFinite(record.cadence) && record.cadence >= 0
      ? `<gpxtpx:cad>${record.cadence}</gpxtpx:cad>`
      : '',
  ].filter(Boolean)

  return [
    `<trkpt lat="${latitude}" lon="${longitude}">`,
    Number.isFinite(altitude) ? `<ele>${altitude}</ele>` : '',
    time ? `<time>${time}</time>` : '',
    extensions.length > 0
      ? `<extensions><gpxtpx:TrackPointExtension>${extensions.join('')}</gpxtpx:TrackPointExtension></extensions>`
      : '',
    '</trkpt>',
  ].join('')
}
