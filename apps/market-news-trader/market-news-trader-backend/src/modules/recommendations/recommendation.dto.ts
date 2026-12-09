import { ApiProperty } from '@nestjs/swagger'

import { PaperTradeResponseDto } from '../paper-trading/paper-trading.dto'

export class RecommendationResponseDto {
  @ApiProperty()
  id: string

  @ApiProperty()
  symbol: string

  @ApiProperty({ type: String, nullable: true })
  companyName: string | null

  @ApiProperty({ enum: ['BUY', 'SELL'] })
  action: string

  @ApiProperty({ minimum: 0, maximum: 1 })
  confidence: number

  @ApiProperty()
  reason: string

  @ApiProperty()
  articleTitle: string

  @ApiProperty({ format: 'uri' })
  articleUrl: string

  @ApiProperty({ type: String, nullable: true })
  event: string | null

  @ApiProperty({ minimum: 0 })
  sourceCount: number

  @ApiProperty({ type: () => EventSourceDto, isArray: true })
  sources: Array<EventSourceDto>

  @ApiProperty()
  createdAt: Date

  @ApiProperty({ type: PaperTradeResponseDto, nullable: true })
  paperTrade: PaperTradeResponseDto | null
}

export class EventSourceDto {
  @ApiProperty()
  title: string

  @ApiProperty({ format: 'uri' })
  url: string

  @ApiProperty()
  sourceName: string

  @ApiProperty({ enum: ['BULLISH', 'BEARISH', 'NEUTRAL'] })
  sentiment: string

  @ApiProperty({ minimum: 0, maximum: 1 })
  confidence: number
}

export class EventGroupResponseDto {
  @ApiProperty()
  id: string

  @ApiProperty()
  symbol: string

  @ApiProperty()
  event: string

  @ApiProperty({ enum: ['PENDING', 'CONFLICTED'] })
  status: string

  @ApiProperty({ minimum: 0 })
  sourceCount: number

  @ApiProperty({ type: () => EventSourceDto, isArray: true })
  sources: Array<EventSourceDto>

  @ApiProperty({ format: 'date-time' })
  expiresAt: Date
}

export class HistoricalSignalRecheckResponseDto {
  @ApiProperty({ minimum: 0 })
  analysesChecked: number

  @ApiProperty({ minimum: 0 })
  signalsChecked: number

  @ApiProperty({ minimum: 0 })
  eligibleSignals: number

  @ApiProperty({ minimum: 0 })
  failedAnalyses: number
}
