import { Body, Controller, Inject, Post, UseGuards, ValidationPipe } from '@nestjs/common'
import { ApiConflictResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'

import { EnergySyncAccessGuard } from './energy-sync-access.guard'
import { EnergyReadingOrderConflictDetailsDto, EnergySyncRequestDto, EnergySyncResponseDto } from './energy-sync.dto'
import { EnergySyncService } from './energy-sync.service'

@Controller('sync')
@UseGuards(EnergySyncAccessGuard)
@ApiTags('sync')
export class EnergySyncController {
  constructor(@Inject(EnergySyncService) private readonly energySyncService: EnergySyncService) {}

  @Post()
  @ApiOperation({ operationId: 'syncEnergyApi' })
  @ApiOkResponse({ type: EnergySyncResponseDto })
  @ApiConflictResponse({ type: EnergyReadingOrderConflictDetailsDto })
  synchronize(
    @Body(new ValidationPipe({ transform: true, whitelist: true, expectedType: EnergySyncRequestDto }))
    request: EnergySyncRequestDto,
  ) {
    return this.energySyncService.sync(request)
  }
}
