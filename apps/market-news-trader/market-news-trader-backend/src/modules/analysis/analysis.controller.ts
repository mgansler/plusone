import { Controller, Inject, Param, Post } from '@nestjs/common'
import { ApiAcceptedResponse, ApiOperation, ApiTags } from '@nestjs/swagger'

import { AnalysisService } from './analysis.service'

@ApiTags('analysis')
@Controller('analysis')
export class AnalysisController {
  constructor(@Inject(AnalysisService) private readonly analysisService: AnalysisService) {}

  @Post('run')
  @ApiOperation({ operationId: 'analyzePendingArticles' })
  @ApiAcceptedResponse({ description: 'Pending and previously failed articles were analyzed.' })
  processPending() {
    return this.analysisService.processPendingArticles()
  }

  @Post(':articleId')
  @ApiOperation({ operationId: 'analyzeArticle' })
  @ApiAcceptedResponse({ description: 'The article was sent to the configured local Ollama model.' })
  analyzeArticle(@Param('articleId') articleId: string) {
    return this.analysisService.analyzeArticle(articleId)
  }
}
