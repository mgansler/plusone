import { Controller, Get } from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger'

export class EnergyHealthStatusDto {
  @ApiProperty({ enum: ['ok'] })
  status!: 'ok'
}

@Controller('health')
@ApiTags('health')
export class HealthController {
  @Get()
  @ApiOperation({ operationId: 'getEnergyHealthStatus' })
  @ApiOkResponse({ type: EnergyHealthStatusDto })
  getHealthStatus() {
    return { status: 'ok' as const }
  }
}
