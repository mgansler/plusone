import { BadRequestException } from '@nestjs/common'
import { XMLParser } from 'fast-xml-parser'

import { ActivityType } from '@plusone/gpx-toolbox-persistence'

/** The parts of the multer upload the GPX imports use */
export type UploadedGpxFile = { buffer: Buffer; originalname?: string; size: number }

const MAX_GPX_FILE_SIZE = 50_000_000
const xmlParser = new XMLParser({ ignoreAttributes: false })

const GPX_ACTIVITY_TYPES: Record<string, ActivityType> = {
  cycling: ActivityType.Ride,
  mountain_biking: ActivityType.Ride,
  running: ActivityType.Run,
  hiking: ActivityType.Hike,
  walking: ActivityType.Walk,
}

/**
 * Validates an uploaded GPX file and returns its content.
 * Throws a BadRequestException if the file is missing, too large or not a .gpx file.
 */
export function readUploadedGpx(file: UploadedGpxFile | undefined): string {
  if (!file) {
    throw new BadRequestException('No GPX file provided')
  }

  if (file.size > MAX_GPX_FILE_SIZE) {
    throw new BadRequestException('File size exceeds 50 MB limit')
  }

  if (!file.originalname?.toLowerCase().endsWith('.gpx')) {
    throw new BadRequestException('File must be a .gpx file')
  }

  return file.buffer.toString('utf-8')
}

/** Returns the track name from the GPX content, if it has one */
export function extractGpxName(gpxContent: string): string | undefined {
  const track = gpxContent.match(/<trk(?:\s[^>]*)?>([\s\S]*?)<\/trk>/)
  const name = track?.[1].match(/<name[^>]*>([^<]+)<\/name>/)?.[1].trim()
  return name || undefined
}

/** Returns the ActivityType represented by the GPX route or track type, if it is known. */
export function extractGpxActivityType(gpxContent: string): ActivityType | null {
  const parsed = xmlParser.parse(gpxContent) as {
    gpx?: {
      trk?: { type?: unknown } | Array<{ type?: unknown }>
      rte?: { type?: unknown } | Array<{ type?: unknown }>
    }
  }
  const tracks = Array.isArray(parsed.gpx?.trk) ? parsed.gpx.trk : [parsed.gpx?.trk]
  const routes = Array.isArray(parsed.gpx?.rte) ? parsed.gpx.rte : [parsed.gpx?.rte]
  const type = [...tracks, ...routes].map((item) => item?.type).find((value) => typeof value === 'string')

  if (typeof type !== 'string') return null
  return GPX_ACTIVITY_TYPES[type.trim().toLowerCase()] ?? null
}
