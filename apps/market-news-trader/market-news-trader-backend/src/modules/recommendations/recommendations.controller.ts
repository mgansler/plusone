import { Controller, Get, Inject, Post } from '@nestjs/common'
import { ApiAcceptedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'

import {
  EventGroupResponseDto,
  HistoricalSignalRecheckResponseDto,
  RecommendationResponseDto,
} from './recommendation.dto'
import { RecommendationsService } from './recommendations.service'

@ApiTags('recommendations')
@Controller('recommendations')
export class RecommendationsController {
  constructor(@Inject(RecommendationsService) private readonly recommendations: RecommendationsService) {}

  @Get()
  @ApiOperation({ operationId: 'getRecommendations' })
  @ApiOkResponse({ type: [RecommendationResponseDto] })
  findAll() {
    return this.recommendations.findAll()
  }

  @Get('events')
  @ApiOperation({ operationId: 'getEventGroups' })
  @ApiOkResponse({ type: [EventGroupResponseDto] })
  findOpenEventGroups() {
    return this.recommendations.findOpenEventGroups()
  }

  @Post('process-pending')
  @ApiOperation({ operationId: 'processPendingPaperTrades' })
  @ApiAcceptedResponse({ description: 'Unfilled recommendations were rechecked for paper execution.' })
  processPending() {
    return this.recommendations.processPendingTrades()
  }

  @Post('recheck-historical-signals')
  @ApiOperation({ operationId: 'recheckHistoricalSignals' })
  @ApiAcceptedResponse({
    type: HistoricalSignalRecheckResponseDto,
    description: 'Completed historical analyses were checked against the current watchlist.',
  })
  recheckHistoricalSignals() {
    return this.recommendations.recheckHistoricalSignals()
  }
}
