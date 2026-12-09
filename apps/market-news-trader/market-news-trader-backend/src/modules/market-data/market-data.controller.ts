import { Controller, Get, Inject, Param } from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'

import { MarketDataService } from './market-data.service'
import { MarketQuoteResponseDto } from './market-data.dto'

@ApiTags('market data')
@Controller('market-data')
export class MarketDataController {
  constructor(@Inject(MarketDataService) private readonly marketDataService: MarketDataService) {}

  @Get('quote/:symbol')
  @ApiOperation({ operationId: 'getMarketQuote' })
  @ApiOkResponse({ type: MarketQuoteResponseDto })
  getQuote(@Param('symbol') symbol: string) {
    return this.marketDataService.getQuote(symbol)
  }
}
