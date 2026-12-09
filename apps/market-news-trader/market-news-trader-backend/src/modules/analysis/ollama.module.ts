import { Module } from '@nestjs/common'

import { ANALYSIS_MODEL, EVENT_MATCHER } from './analysis-result.schema'
import { OllamaClient } from './ollama.client'

@Module({
  providers: [
    OllamaClient,
    { provide: ANALYSIS_MODEL, useExisting: OllamaClient },
    { provide: EVENT_MATCHER, useExisting: OllamaClient },
  ],
  exports: [ANALYSIS_MODEL, EVENT_MATCHER],
})
export class OllamaModule {}
