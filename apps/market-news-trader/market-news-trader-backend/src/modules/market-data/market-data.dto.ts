import { ApiProperty } from '@nestjs/swagger'

export class MarketQuoteResponseDto {
  @ApiProperty()
  symbol: string

  @ApiProperty({ description: 'Quote price in USD.' })
  price: number

  @ApiProperty({ enum: ['USD'] })
  currency: string

  @ApiProperty({ description: 'Timestamp supplied by the market data provider.' })
  observedAt: Date
}
