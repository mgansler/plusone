import { Controller, Inject, Post } from '@nestjs/common'
import { ApiAcceptedResponse, ApiOperation, ApiTags } from '@nestjs/swagger'

import { IngestionService } from './ingestion.service'

@ApiTags('ingestion')
@Controller('ingestion')
export class IngestionController {
  constructor(@Inject(IngestionService) private readonly ingestionService: IngestionService) {}

  @Post('run')
  @ApiOperation({ operationId: 'runIngestion' })
  @ApiAcceptedResponse({ description: 'RSS sources were checked; duplicate articles are ignored.' })
  run() {
    return this.ingestionService.run()
  }
}
