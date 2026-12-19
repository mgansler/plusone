import { ApiExtraModels, ApiProperty } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator'

class SyncMeterRecordDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  id!: string

  @ApiProperty({ minLength: 1 })
  @IsString()
  @MinLength(1)
  label!: string

  @ApiProperty({ enum: ['electricity', 'gas'] })
  @IsIn(['electricity', 'gas'])
  energyType!: 'electricity' | 'gas'

  @ApiProperty({ enum: ['kWh', 'm³'] })
  @IsIn(['kWh', 'm³'])
  unit!: 'kWh' | 'm³'

  @ApiProperty({ type: String, format: 'date-time' })
  @IsDateString()
  createdAt!: string

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  @IsOptional()
  @IsDateString()
  archivedAt!: string | null

  @ApiProperty({ type: String, format: 'date-time' })
  @IsDateString()
  updatedAt!: string
}

class SyncReadingRecordDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  id!: string

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  meterId!: string

  @ApiProperty({ type: String, format: 'date' })
  @IsDateString({ strict: true })
  readingDate!: string

  @ApiProperty({ minimum: 0, multipleOf: 0.001 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  readingValue!: number

  @ApiProperty({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  note!: string | null

  @ApiProperty({ type: String, format: 'date-time' })
  @IsDateString()
  updatedAt!: string
}

class SyncGasBillingPeriodRecordDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  id!: string

  @ApiProperty({ type: String, format: 'date' })
  @IsDateString({ strict: true })
  periodStart!: string

  @ApiProperty({ type: String, format: 'date' })
  @IsDateString({ strict: true })
  periodEnd!: string

  @ApiProperty({ minimum: 0, multipleOf: 0.001 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  consumptionKwh!: number

  @ApiProperty({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  note!: string | null

  @ApiProperty({ type: String, format: 'date-time' })
  @IsDateString()
  updatedAt!: string
}

export class EnergyReadingOrderBoundaryDto {
  @ApiProperty({ type: String, format: 'date' })
  readingDate!: string

  @ApiProperty()
  readingValue!: number
}

export class EnergyReadingOrderConflictDetailsDto {
  @ApiProperty({ enum: ['ENERGY_READING_ORDER_CONFLICT'] })
  code!: 'ENERGY_READING_ORDER_CONFLICT'

  @ApiProperty({ format: 'uuid' })
  recordId!: string

  @ApiProperty({ type: EnergyReadingOrderBoundaryDto, nullable: true })
  previousReading!: EnergyReadingOrderBoundaryDto | null

  @ApiProperty({ type: EnergyReadingOrderBoundaryDto, nullable: true })
  nextReading!: EnergyReadingOrderBoundaryDto | null

  @ApiProperty()
  message!: string
}

export class EnergyMeterDto {
  @ApiProperty({ format: 'uuid' })
  id!: string

  @ApiProperty()
  label!: string

  @ApiProperty({ enum: ['electricity', 'gas'] })
  energyType!: 'electricity' | 'gas'

  @ApiProperty({ enum: ['kWh', 'm³'] })
  unit!: 'kWh' | 'm³'

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  archivedAt!: string | null

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: string

  @ApiProperty({ minimum: 1 })
  version!: number
}

export class EnergyReadingDto {
  @ApiProperty({ format: 'uuid' })
  id!: string

  @ApiProperty({ format: 'uuid' })
  meterId!: string

  @ApiProperty({ type: String, format: 'date' })
  readingDate!: string

  @ApiProperty({ minimum: 0, multipleOf: 0.001 })
  readingValue!: number

  @ApiProperty({ type: String, nullable: true })
  note!: string | null

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: string

  @ApiProperty({ minimum: 1 })
  version!: number
}

export class GasBillingPeriodDto {
  @ApiProperty({ format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'date' })
  periodStart!: string

  @ApiProperty({ type: String, format: 'date' })
  periodEnd!: string

  @ApiProperty({ minimum: 0, multipleOf: 0.001 })
  consumptionKwh!: number

  @ApiProperty({ type: String, nullable: true })
  note!: string | null

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: string

  @ApiProperty({ minimum: 1 })
  version!: number
}

export type EnergySyncRecord = EnergyMeterDto | EnergyReadingDto | GasBillingPeriodDto

export type EnergySyncChange<TRecord> = {
  record: TRecord
  baseVersion: number | null
  changeId: string
}

class SyncVersionDto {
  @ApiProperty({ type: Number, minimum: 1, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  baseVersion!: number | null

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  changeId!: string
}

export class SyncMeterChangeDto extends SyncVersionDto {
  @ApiProperty({ type: SyncMeterRecordDto })
  @ValidateNested()
  @Type(() => SyncMeterRecordDto)
  record!: SyncMeterRecordDto
}

export class SyncReadingChangeDto extends SyncVersionDto {
  @ApiProperty({ type: SyncReadingRecordDto })
  @ValidateNested()
  @Type(() => SyncReadingRecordDto)
  record!: SyncReadingRecordDto
}

export class SyncGasBillingPeriodChangeDto extends SyncVersionDto {
  @ApiProperty({ type: SyncGasBillingPeriodRecordDto })
  @ValidateNested()
  @Type(() => SyncGasBillingPeriodRecordDto)
  record!: SyncGasBillingPeriodRecordDto
}

export class EnergySyncRequestDto {
  @ApiProperty({ type: [SyncMeterChangeDto], maxItems: 1000 })
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => SyncMeterChangeDto)
  meters!: Array<SyncMeterChangeDto>

  @ApiProperty({ type: [SyncReadingChangeDto], maxItems: 1000 })
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => SyncReadingChangeDto)
  readings!: Array<SyncReadingChangeDto>

  @ApiProperty({ type: [SyncGasBillingPeriodChangeDto], maxItems: 1000 })
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => SyncGasBillingPeriodChangeDto)
  gasBillingPeriods!: Array<SyncGasBillingPeriodChangeDto>
}

export class EnergySyncSnapshotDto {
  @ApiProperty({ type: [EnergyMeterDto] })
  meters!: Array<EnergyMeterDto>

  @ApiProperty({ type: [EnergyReadingDto] })
  readings!: Array<EnergyReadingDto>

  @ApiProperty({ type: [GasBillingPeriodDto] })
  gasBillingPeriods!: Array<GasBillingPeriodDto>
}

export class EnergySyncAcceptedDto {
  @ApiProperty({ type: [String] })
  meters!: Array<string>

  @ApiProperty({ type: [String] })
  readings!: Array<string>

  @ApiProperty({ type: [String] })
  gasBillingPeriods!: Array<string>
}

@ApiExtraModels(EnergyMeterDto, EnergyReadingDto, GasBillingPeriodDto)
export class EnergySyncConflictDto {
  @ApiProperty({ enum: ['meter', 'reading', 'gasBillingPeriod'] })
  entityType!: 'meter' | 'reading' | 'gasBillingPeriod'

  @ApiProperty({ format: 'uuid' })
  recordId!: string

  @ApiProperty({
    oneOf: [EnergyMeterDto, EnergyReadingDto, GasBillingPeriodDto].map((model) => ({
      $ref: `#/components/schemas/${model.name}`,
    })),
    nullable: true,
  })
  serverRecord!: EnergySyncRecord | null
}

export class EnergySyncResponseDto {
  @ApiProperty({ type: EnergySyncSnapshotDto })
  snapshot!: EnergySyncSnapshotDto

  @ApiProperty({ type: EnergySyncAcceptedDto })
  accepted!: EnergySyncAcceptedDto

  @ApiProperty({ type: [EnergySyncConflictDto] })
  conflicts!: Array<EnergySyncConflictDto>
}
