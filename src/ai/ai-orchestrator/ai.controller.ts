import { Controller, Get, Query } from '@nestjs/common';
import { AiOrchestratorService } from './ai-orchestrator.service';

@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiOrchestratorService) {}

  @Get('ask')
  async askAgent(@Query('prompt') prompt: string) {
    if (!prompt) return { error: "Falta el parámetro 'prompt'" };

    const response = await this.aiService.processQuery(prompt);
    return { response };
  }
}
