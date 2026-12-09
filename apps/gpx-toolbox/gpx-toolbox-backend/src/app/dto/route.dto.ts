import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsNumber,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'

import { ActivityType } from '@plusone/gpx-toolbox-persistence'

const ROUTE_SORT_FIELDS = ['name', 'distance', 'elevationGain', 'createdAt', 'updatedAt'] as const
type RouteSortField = (typeof ROUTE_SORT_FIELDS)[number]

export class CreateRouteDto {
  @ApiPropertyOptional({ description: 'Route name (defaults to the GPX track name)' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string

  @ApiPropertyOptional({ description: 'Route description' })
  @IsOptional()
  @IsString()
  description?: string

  @ApiPropertyOptional({ description: 'Route source', enum: ['stravaRoute', 'stravaActivity', 'manualImport'] })
  @IsOptional()
  @IsEnum(['stravaRoute', 'stravaActivity', 'manualImport'])
  source?: 'stravaRoute' | 'stravaActivity' | 'manualImport'

  @ApiPropertyOptional({ description: 'Activity type', enum: ActivityType, enumName: 'ActivityType', nullable: true })
  @IsOptional()
  @IsEnum(ActivityType)
  activityType?: ActivityType | null

  @ApiPropertyOptional({
    description:
      'If the user already has a route with exactly this GPX content, return it instead of creating another one',
  })
  @IsOptional()
  // Multipart form fields arrive as strings
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  skipDuplicate?: boolean
}

/** The multipart form of a route upload: the GPX file next to the fields of `CreateRouteDto` */
export class ImportRouteUploadDto extends CreateRouteDto {
  @ApiProperty({ description: 'The GPX file', type: 'string', format: 'binary' })
  file: Buffer
}

export class ImportRouteResultDto {
  @ApiProperty({ description: 'ID of the created route, or of the existing one for a duplicate' })
  id: string

  @ApiProperty({ description: 'Route name' })
  name: string

  @ApiProperty({ description: 'Length of the track in meters' })
  totalDistance: number

  @ApiProperty({ description: 'Elevation gain in meters' })
  elevationGain: number

  @ApiProperty({ description: 'Elevation loss in meters' })
  elevationLoss: number

  @ApiProperty({ description: 'True if skipDuplicate was set and the user already had this route' })
  duplicate: boolean
}

export class UpdateRouteDto {
  @ApiPropertyOptional({ description: 'Route name' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string

  @ApiPropertyOptional({ description: 'Route description' })
  @IsOptional()
  @IsString()
  description?: string

  @ApiPropertyOptional({ description: 'Route status', enum: ['planned', 'ridden', 'foundOnline'] })
  @IsOptional()
  @IsEnum(['planned', 'ridden', 'foundOnline'])
  status?: 'planned' | 'ridden' | 'foundOnline'

  @ApiPropertyOptional({ description: 'Activity type', enum: ActivityType, enumName: 'ActivityType', nullable: true })
  @IsOptional()
  @IsEnum(ActivityType)
  activityType?: ActivityType | null

  @ApiPropertyOptional({ description: 'Rating tags', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(10)
  ratingTags?: Array<string>

  @ApiPropertyOptional({ description: 'Notes' })
  @IsOptional()
  @IsString()
  notes?: string
}

export class QueryRouteDto {
  @ApiPropertyOptional({ description: 'Case-insensitive substring match for the route name' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string

  @ApiPropertyOptional({
    description: 'Comma-separated activity types to include (for example: Ride,Hike)',
    type: String,
    example: 'Ride,Hike',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string'
      ? value
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      : value,
  )
  @IsArray()
  @ArrayMaxSize(Object.values(ActivityType).length)
  @IsEnum(ActivityType, { each: true })
  activityTypes?: Array<ActivityType>

  @ApiPropertyOptional({ description: 'Case-insensitive substring match for a route rating tag' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  ratingTag?: string

  @ApiPropertyOptional({ description: 'Filter by status' })
  @IsOptional()
  @IsEnum(['planned', 'ridden', 'foundOnline'])
  status?: 'planned' | 'ridden' | 'foundOnline'

  @ApiPropertyOptional({ description: 'Filter by source' })
  @IsOptional()
  @IsEnum(['stravaRoute', 'stravaActivity', 'manualImport'])
  source?: 'stravaRoute' | 'stravaActivity' | 'manualImport'

  @ApiPropertyOptional({ description: 'Sort field', default: 'createdAt', enum: ROUTE_SORT_FIELDS })
  @IsOptional()
  @IsIn(ROUTE_SORT_FIELDS)
  sortBy?: RouteSortField

  @ApiPropertyOptional({ description: 'Sort order', default: 'DESC' })
  @IsOptional()
  @IsEnum(['ASC', 'DESC'])
  order?: 'ASC' | 'DESC'

  @ApiPropertyOptional({ description: 'Minimum distance in meters' })
  @IsOptional()
  @Transform(({ value }) => (value === '' || value == null ? undefined : Number(value)))
  @IsInt()
  @IsPositive()
  minDistance?: number

  @ApiPropertyOptional({ description: 'Maximum distance in meters' })
  @IsOptional()
  @Transform(({ value }) => (value === '' || value == null ? undefined : Number(value)))
  @IsInt()
  @IsPositive()
  maxDistance?: number

  @ApiPropertyOptional({ description: 'Minimum elevation gain in meters' })
  @IsOptional()
  @Transform(({ value }) => (value === '' || value == null ? undefined : Number(value)))
  @IsInt()
  @Min(0)
  minElevation?: number

  @ApiPropertyOptional({ description: 'Maximum elevation gain in meters' })
  @IsOptional()
  @Transform(({ value }) => (value === '' || value == null ? undefined : Number(value)))
  @IsInt()
  @Min(0)
  maxElevation?: number

  @ApiPropertyOptional({ description: 'Page number', default: 1 })
  @IsOptional()
  @Transform(({ value }) => {
    const n = parseInt(value, 10)
    return isNaN(n) ? 1 : n
  })
  @IsInt()
  @Min(1)
  page?: number

  @ApiPropertyOptional({ description: 'Page size', default: 50 })
  @IsOptional()
  @Transform(({ value }) => {
    let n = parseInt(value, 10)
    if (isNaN(n)) n = 50
    return n < 1 ? 1 : n > 200 ? 200 : n
  })
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number
}

export class ListRoutesDto extends QueryRouteDto {
  @ApiPropertyOptional({ description: 'Center latitude for nearby search', minimum: -90, maximum: 90 })
  @IsOptional()
  @Transform(({ value }) => (value === '' || value == null ? undefined : Number(value)))
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number

  @ApiPropertyOptional({ description: 'Center longitude for nearby search', minimum: -180, maximum: 180 })
  @IsOptional()
  @Transform(({ value }) => (value === '' || value == null ? undefined : Number(value)))
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number

  @ApiPropertyOptional({ description: 'Radius in kilometers for nearby search', minimum: 0, exclusiveMinimum: true })
  @IsOptional()
  @Transform(({ value }) => (value === '' || value == null ? undefined : Number(value)))
  @IsNumber()
  @IsPositive()
  radius?: number
}

export class ImportGpxResponseDto {
  @ApiProperty({ description: 'Created route ID' })
  id: string

  @ApiProperty({ description: 'Route name' })
  name: string

  @ApiProperty({ description: 'Total distance in meters' })
  totalDistance: number

  @ApiProperty({ description: 'Elevation gain in meters' })
  elevationGain: number

  @ApiProperty({ description: 'Elevation loss in meters' })
  elevationLoss: number
}
