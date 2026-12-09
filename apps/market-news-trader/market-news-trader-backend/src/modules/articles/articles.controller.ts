import { Controller, Get, Inject, Query } from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger'

import { ArticleResponseDto } from './article.dto'
import { ArticlesService } from './articles.service'

@ApiTags('articles')
@Controller('articles')
export class ArticlesController {
  constructor(@Inject(ArticlesService) private readonly articlesService: ArticlesService) {}

  @Get()
  @ApiOperation({ operationId: 'getArticles' })
  @ApiQuery({ name: 'limit', required: false, description: 'Maximum number of articles (1–200).' })
  @ApiOkResponse({ type: [ArticleResponseDto] })
  findLatest(@Query('limit') limit?: string) {
    return this.articlesService.findLatest(limit)
  }
}
