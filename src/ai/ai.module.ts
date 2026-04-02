import { Module } from '@nestjs/common';
import { AiOrchestratorService } from './ai-orchestrator/ai-orchestrator.service';
import { AiController } from './ai-orchestrator/ai.controller';

@Module({
  providers: [AiOrchestratorService],
  controllers: [AiController],
})
export class AiModule {}
