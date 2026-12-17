import { Module } from '@nestjs/common';
import { AI_CLIENT } from '#src/assessments/ai-client';
import { AssessmentsController } from '#src/assessments/assessments.controller';
import { AssessmentsService } from '#src/assessments/assessments.service';
import { HttpAiClient } from '#src/assessments/http-ai-client';

@Module({
  controllers: [AssessmentsController],
  providers: [AssessmentsService, { provide: AI_CLIENT, useClass: HttpAiClient }],
  exports: [AssessmentsService],
})
export class AssessmentsModule {}
