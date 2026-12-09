import { Body, Controller, Delete, Get, Inject, Param, Patch, Post } from '@nestjs/common'
import { ApiBody, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'

import { CreateWatchlistItemDto, UpdateWatchlistItemDto, WatchlistItemResponseDto } from './watchlist.dto'
import { WatchlistService } from './watchlist.service'

@ApiTags('watchlist')
@Controller('watchlist')
export class WatchlistController {
  constructor(@Inject(WatchlistService) private readonly watchlistService: WatchlistService) {}

  @Get()
  @ApiOperation({ operationId: 'getWatchlist' })
  @ApiOkResponse({ type: [WatchlistItemResponseDto] })
  findAll() {
    return this.watchlistService.findAll()
  }

  @Post()
  @ApiOperation({ operationId: 'addWatchlistItem' })
  @ApiBody({ type: CreateWatchlistItemDto })
  @ApiCreatedResponse({ type: WatchlistItemResponseDto })
  create(@Body() dto: CreateWatchlistItemDto) {
    return this.watchlistService.create(dto)
  }

  @Patch(':id')
  @ApiOperation({ operationId: 'updateWatchlistItem' })
  @ApiBody({ type: UpdateWatchlistItemDto })
  @ApiOkResponse({ type: WatchlistItemResponseDto })
  update(@Param('id') id: string, @Body() dto: UpdateWatchlistItemDto) {
    return this.watchlistService.update(id, dto)
  }

  @Delete(':id')
  @ApiOperation({ operationId: 'removeWatchlistItem' })
  @ApiOkResponse({ description: 'The watchlist item has been deleted.' })
  remove(@Param('id') id: string) {
    return this.watchlistService.remove(id)
  }
}
