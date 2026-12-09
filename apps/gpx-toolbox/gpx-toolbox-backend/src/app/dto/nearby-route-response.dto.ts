import { ApiProperty } from '@nestjs/swagger'

import { ActivityType } from '@plusone/gpx-toolbox-persistence'

export class PolylinePointDto {
  @ApiProperty({ example: 48.77 })
  lat: number

  @ApiProperty({ example: 9.16 })
  lng: number
}

export class NearbyRouteResponseDto {
  @ApiProperty({ description: 'Route ID', example: '550e8400-e29b-41d4-a716-446655440000' })
  id: string

  @ApiProperty({ description: 'Route name', example: 'Schwäbische Alb Tour' })
  name: string

  @ApiProperty({ description: 'Distance in meters', example: 15000 })
  distance: number

  @ApiProperty({ description: 'Formatted distance', example: '15.0 km' })
  distanceKm: string

  @ApiProperty({ description: 'Route status', example: 'planned' })
  status: string

  @ApiProperty({ description: 'Route source', example: 'stravaRoute' })
  source: string

  @ApiProperty({ description: 'Activity type', enum: ActivityType, enumName: 'ActivityType', nullable: true })
  activityType: ActivityType | null

  @ApiProperty({ description: 'Route statistics', required: false })
  stats?: Record<string, unknown> | null

  @ApiProperty({ type: [PolylinePointDto], description: 'Simplified route track for overview maps' })
  polyline: Array<PolylinePointDto>

  @ApiProperty({ description: 'Creation timestamp', example: '2024-01-01T00:00:00.000Z' })
  createdAt: string
}
