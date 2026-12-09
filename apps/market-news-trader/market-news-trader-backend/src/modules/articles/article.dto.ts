import { ApiProperty } from '@nestjs/swagger'

export class ArticleSignalResponseDto {
  @ApiProperty()
  symbol: string

  @ApiProperty({ type: String, nullable: true })
  companyName: string | null

  @ApiProperty({ enum: ['BULLISH', 'BEARISH', 'NEUTRAL'] })
  sentiment: string

  @ApiProperty({ minimum: 0, maximum: 1 })
  confidence: number

  @ApiProperty()
  rationale: string

  @ApiProperty({ enum: ['BUY', 'SELL'], nullable: true })
  recommendation: string | null
}

export class ArticleAnalysisResponseDto {
  @ApiProperty({ enum: ['PENDING', 'COMPLETED', 'FAILED'] })
  status: string

  @ApiProperty({ type: String, nullable: true })
  event: string | null

  @ApiProperty({ type: String, nullable: true })
  summary: string | null

  @ApiProperty({ type: String, nullable: true })
  error: string | null

  @ApiProperty({ type: [ArticleSignalResponseDto] })
  signals: Array<ArticleSignalResponseDto>
}

export class ArticleResponseDto {
  @ApiProperty()
  id: string

  @ApiProperty()
  title: string

  @ApiProperty({ type: String, nullable: true })
  description: string | null

  @ApiProperty({ format: 'uri' })
  url: string

  @ApiProperty({ type: Date, nullable: true })
  publishedAt: Date | null

  @ApiProperty()
  fetchedAt: Date

  @ApiProperty()
  sourceName: string

  @ApiProperty({ type: ArticleAnalysisResponseDto, nullable: true })
  analysis: ArticleAnalysisResponseDto | null
}
