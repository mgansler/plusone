import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsEnum, IsOptional, IsString } from 'class-validator'

import { ActivityType } from '@plusone/gpx-toolbox-persistence'

export class ImportResultDto {
  @ApiProperty({ description: 'Number of routes/activities imported' })
  imported: number

  @ApiProperty({ description: 'Number matched to existing routes' })
  matched: number

  @ApiProperty({ description: 'Number of new routes created' })
  newRoutes: number
}

/** The multipart form of an activity upload */
export class ImportActivityUploadDto {
  @ApiProperty({ description: 'A GPX or compressed FIT activity file', type: 'string', format: 'binary' })
  file: Buffer

  @ApiPropertyOptional({ description: 'Activity title (defaults to the uploaded track name)' })
  @IsOptional()
  @IsString()
  title?: string

  @ApiPropertyOptional({ description: 'Activity type', enum: ActivityType, enumName: 'ActivityType' })
  @IsOptional()
  @IsEnum(ActivityType)
  activityType?: ActivityType

  @ApiPropertyOptional({ description: 'Strava activity ID from the export CSV' })
  @IsOptional()
  @IsString()
  stravaActivityId?: string
}
