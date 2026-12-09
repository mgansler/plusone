import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsBoolean, IsOptional, IsString, Matches, MaxLength } from 'class-validator'
import { Transform } from 'class-transformer'

export class CreateWatchlistItemDto {
  @ApiProperty({ description: 'US-listed ticker symbol, for example AAPL.' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @Matches(/^[A-Z][A-Z0-9.-]{0,9}$/)
  symbol: string

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  companyName?: string
}

export class UpdateWatchlistItemDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  companyName?: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean
}

export class WatchlistItemResponseDto {
  @ApiProperty()
  id: string

  @ApiProperty()
  symbol: string

  @ApiProperty({ type: String, nullable: true })
  companyName: string | null

  @ApiProperty()
  enabled: boolean

  @ApiProperty()
  createdAt: Date
}
