import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put } from '@nestjs/common'
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger'

import { AdminOnly, CurrentSession } from './auth/auth.decorators'
import { SESSION_COOKIE } from './auth/session-cookie'
import { ActiveSession } from './auth/session.service'
import { CreateTrailReportDto, TrailReportDto, UpdateTrailReportDto } from './dto/trail-report.dto'
import { TrailReportService } from './trail-report.service'

@ApiTags('trail-reports')
@ApiCookieAuth(SESSION_COOKIE)
@Controller()
export class TrailReportController {
  constructor(private readonly trailReportService: TrailReportService) {}

  @Get('trails/:trailId/reports')
  @ApiOperation({ operationId: 'getTrailReports', description: 'Condition reports for a trail, newest first' })
  @ApiOkResponse({ type: [TrailReportDto] })
  getTrailReports(@Param('trailId', ParseIntPipe) trailId: number, @CurrentSession() session: ActiveSession) {
    return this.trailReportService.listReports(trailId, session)
  }

  @Post('trails/:trailId/reports')
  @ApiOperation({
    operationId: 'createTrailReport',
    description: 'Record a trail condition and optional work together',
  })
  @ApiCreatedResponse({ type: TrailReportDto })
  createTrailReport(
    @Param('trailId', ParseIntPipe) trailId: number,
    @Body() body: CreateTrailReportDto,
    @CurrentSession() session: ActiveSession,
  ) {
    return this.trailReportService.createReport(trailId, body, session)
  }

  @AdminOnly()
  @Put('trails/:trailId/reports/:reportId')
  @ApiOperation({ operationId: 'updateTrailReport', description: 'Updates a condition report and its bundled work' })
  @ApiOkResponse({ type: TrailReportDto })
  updateTrailReport(
    @Param('trailId', ParseIntPipe) trailId: number,
    @Param('reportId', ParseIntPipe) reportId: number,
    @Body() body: UpdateTrailReportDto,
  ) {
    return this.trailReportService.updateReport(trailId, reportId, body)
  }

  @Delete('trails/:trailId/reports/:reportId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteTrailReport', description: 'Undo a report and its bundled work together' })
  @ApiNoContentResponse()
  deleteTrailReport(
    @Param('trailId', ParseIntPipe) trailId: number,
    @Param('reportId', ParseIntPipe) reportId: number,
    @CurrentSession() session: ActiveSession,
  ) {
    return this.trailReportService.deleteReport(trailId, reportId, session)
  }
}
