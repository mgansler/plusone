import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsDate,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator'

import { CareType, TrailCondition } from '@plusone/trailcare-persistence'

import { UNDO_WINDOW_MS } from '../care-entry.mapper'

import { CareEntryDto } from './care-entry.dto'

export const TRAIL_REPORT_WORK_TYPES = [
  CareType.SWEPT,
  CareType.CUT_BACK,
  CareType.REPAIR,
  CareType.INSPECTION,
] as const

export class TrailReportDto {
  @ApiProperty()
  id: number

  @ApiProperty()
  trailId: number

  @ApiProperty({ enum: TrailCondition, enumName: 'TrailCondition' })
  condition: TrailCondition

  @ApiProperty()
  performedAt: Date

  @ApiPropertyOptional()
  comment?: string

  @ApiPropertyOptional()
  performedBy?: string

  @ApiProperty()
  createdAt: Date

  @ApiProperty({ type: [CareEntryDto] })
  workEntries: Array<CareEntryDto>

  @ApiPropertyOptional({ description: 'Set when the current session may still undo this report' })
  undoableUntil?: Date
}

export class CreateTrailReportDto {
  @ApiProperty({ enum: TrailCondition, enumName: 'TrailCondition' })
  @IsEnum(TrailCondition)
  condition: TrailCondition

  @ApiPropertyOptional({ enum: TRAIL_REPORT_WORK_TYPES, isArray: true, maxItems: TRAIL_REPORT_WORK_TYPES.length })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TRAIL_REPORT_WORK_TYPES.length)
  @ArrayUnique()
  @IsIn(TRAIL_REPORT_WORK_TYPES, { each: true })
  workTypes?: Array<(typeof TRAIL_REPORT_WORK_TYPES)[number]>

  @ApiPropertyOptional({ description: 'Defaults to now' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  performedAt?: Date

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  performedBy?: string
}

export class UpdateTrailReportDto {
  @ApiPropertyOptional({ enum: TrailCondition, enumName: 'TrailCondition' })
  @IsOptional()
  @IsEnum(TrailCondition)
  condition?: TrailCondition

  @ApiPropertyOptional({ enum: TRAIL_REPORT_WORK_TYPES, isArray: true, maxItems: TRAIL_REPORT_WORK_TYPES.length })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TRAIL_REPORT_WORK_TYPES.length)
  @ArrayUnique()
  @IsIn(TRAIL_REPORT_WORK_TYPES, { each: true })
  workTypes?: Array<(typeof TRAIL_REPORT_WORK_TYPES)[number]>

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  performedAt?: Date

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  performedBy?: string
}

export function toTrailReportDto(
  report: {
    id: number
    trailId: number
    condition: TrailCondition
    performedAt: Date
    comment: string | null
    performedBy: string | null
    createdBySessionId: string | null
    createdAt: Date
    workEntries: Array<{
      id: number
      trailId: number
      type: CareType
      performedAt: Date
      comment: string | null
      performedBy: string | null
      createdBySessionId: string | null
      createdAt: Date
    }>
  },
  sessionId: string,
  now = Date.now(),
): TrailReportDto {
  const undoUntil = report.createdAt.getTime() + UNDO_WINDOW_MS
  return {
    id: report.id,
    trailId: report.trailId,
    condition: report.condition,
    performedAt: report.performedAt,
    comment: report.comment ?? undefined,
    performedBy: report.performedBy ?? undefined,
    createdAt: report.createdAt,
    workEntries: report.workEntries.map((entry) => ({
      id: entry.id,
      trailId: entry.trailId,
      type: entry.type,
      performedAt: entry.performedAt,
      comment: entry.comment ?? undefined,
      performedBy: entry.performedBy ?? undefined,
      createdAt: entry.createdAt,
    })),
    undoableUntil: report.createdBySessionId === sessionId && undoUntil > now ? new Date(undoUntil) : undefined,
  }
}
