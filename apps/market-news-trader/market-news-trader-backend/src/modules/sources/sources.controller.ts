import { Body, Controller, Delete, Get, Inject, Param, Patch, Post } from '@nestjs/common'
import { ApiBody, ApiConflictResponse, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'

import { CreateSourceDto, SourceResponseDto, UpdateSourceDto } from './source.dto'
import { SourcesService } from './sources.service'

@ApiTags('sources')
@Controller('sources')
export class SourcesController {
  constructor(@Inject(SourcesService) private readonly sourcesService: SourcesService) {}

  @Get()
  @ApiOperation({ operationId: 'getSources' })
  @ApiOkResponse({ type: [SourceResponseDto] })
  findAll() {
    return this.sourcesService.findAll()
  }

  @Post()
  @ApiOperation({ operationId: 'createSource' })
  @ApiBody({ type: CreateSourceDto })
  @ApiCreatedResponse({ type: SourceResponseDto })
  create(@Body() dto: CreateSourceDto) {
    return this.sourcesService.create(dto)
  }

  @Patch(':id')
  @ApiOperation({ operationId: 'updateSource' })
  @ApiBody({ type: UpdateSourceDto })
  @ApiOkResponse({ type: SourceResponseDto })
  update(@Param('id') id: string, @Body() dto: UpdateSourceDto) {
    return this.sourcesService.update(id, dto)
  }

  @Delete(':id')
  @ApiOperation({ operationId: 'deleteSource' })
  @ApiOkResponse({ description: 'The source has been deleted.' })
  @ApiConflictResponse({ description: 'A source with stored articles cannot be deleted.' })
  remove(@Param('id') id: string) {
    return this.sourcesService.remove(id)
  }
}
