import { Controller, Get, Inject } from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'

import { PaperPortfolioHistoryResponseDto, PaperPortfolioResponseDto, PaperTradeResponseDto } from './paper-trading.dto'
import { PaperTradingService } from './paper-trading.service'

@ApiTags('paper trading')
@Controller('portfolio')
export class PaperTradingController {
  constructor(@Inject(PaperTradingService) private readonly paperTradingService: PaperTradingService) {}

  @Get('history')
  @ApiOperation({ operationId: 'getPaperPortfolioHistory' })
  @ApiOkResponse({ type: PaperPortfolioHistoryResponseDto })
  getHistory() {
    return this.paperTradingService.getHistory()
  }

  @Get()
  @ApiOperation({ operationId: 'getPaperPortfolio' })
  @ApiOkResponse({ type: PaperPortfolioResponseDto })
  getPortfolio() {
    return this.paperTradingService.getPortfolio()
  }

  @Get('trades')
  @ApiOperation({ operationId: 'getPaperTrades' })
  @ApiOkResponse({ type: [PaperTradeResponseDto] })
  getTrades() {
    return this.paperTradingService.getTrades()
  }
}
