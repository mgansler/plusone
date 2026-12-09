import { ApiProperty } from '@nestjs/swagger'

export class PaperPositionResponseDto {
  @ApiProperty()
  symbol: string

  @ApiProperty()
  quantity: number

  @ApiProperty()
  averagePrice: number

  @ApiProperty({ type: Number, nullable: true })
  currentPrice: number | null

  @ApiProperty()
  marketValue: number

  @ApiProperty()
  realizedGain: number

  @ApiProperty()
  realizedGainPercent: number

  @ApiProperty({ type: Number, nullable: true })
  unrealizedGain: number | null

  @ApiProperty({ type: Number, nullable: true })
  unrealizedGainPercent: number | null

  @ApiProperty({ type: Number, nullable: true })
  totalGain: number | null

  @ApiProperty({ type: Number, nullable: true })
  totalGainPercent: number | null

  @ApiProperty({ type: Date, nullable: true })
  quoteObservedAt: Date | null
}

export class PaperPortfolioResponseDto {
  @ApiProperty()
  id: string

  @ApiProperty({ enum: ['USD'] })
  currency: string

  @ApiProperty()
  initialBalance: number

  @ApiProperty()
  cash: number

  @ApiProperty()
  totalValue: number

  @ApiProperty()
  profitLoss: number

  @ApiProperty()
  profitLossPercent: number

  @ApiProperty()
  hasCurrentQuotes: boolean

  @ApiProperty({ type: [PaperPositionResponseDto] })
  positions: Array<PaperPositionResponseDto>
}

export class PaperPositionHistoryPointDto {
  @ApiProperty()
  symbol: string

  @ApiProperty()
  quantity: number

  @ApiProperty()
  marketValue: number

  @ApiProperty()
  profitLoss: number

  @ApiProperty()
  profitLossPercent: number
}

export class PaperPortfolioHistoryPointDto {
  @ApiProperty({ type: Date })
  capturedAt: Date

  @ApiProperty()
  cash: number

  @ApiProperty()
  totalValue: number

  @ApiProperty()
  profitLoss: number

  @ApiProperty()
  profitLossPercent: number

  @ApiProperty({ type: [PaperPositionHistoryPointDto] })
  positions: Array<PaperPositionHistoryPointDto>
}

export class PaperPortfolioHistoryResponseDto {
  @ApiProperty({ enum: ['USD'] })
  currency: string

  @ApiProperty({ type: [PaperPortfolioHistoryPointDto] })
  snapshots: Array<PaperPortfolioHistoryPointDto>
}

export class PaperTradeResponseDto {
  @ApiProperty()
  id: string

  @ApiProperty()
  symbol: string

  @ApiProperty({ enum: ['BUY', 'SELL'] })
  side: string

  @ApiProperty()
  quantity: number

  @ApiProperty()
  unitPrice: number

  @ApiProperty()
  total: number

  @ApiProperty({ enum: ['USD'] })
  currency: string

  @ApiProperty()
  tradedAt: Date
}
