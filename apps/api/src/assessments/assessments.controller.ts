import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import type { Actor } from '#src/access/permissions';
import { ActorDecorator } from '#src/common/actor.decorator';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { AssessmentsService } from '#src/assessments/assessments.service';
import type {
  AssessmentView,
  DraftSummary,
  FinalizedAssessment,
  GradeView,
  ItemDecided,
  LatestAssessment,
  ReviewItem,
} from '#src/assessments/assessment-view';

const DecideBody = z.object({
  decision: z.enum(['ACCEPTED', 'EDITED', 'MANUAL']),
  finalPoints: z.number().min(0).optional(),
  teacherNote: z.string().max(1000).optional(),
});

function idParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new AppError(ErrorCode.NOT_FOUND);
  }
  return id;
}

/** `?manual=1` hoặc `?manual=true`: chấm tay khi AI không phục vụ được. */
function isManual(raw: string | undefined): boolean {
  return raw === '1' || raw === 'true';
}

/**
 * T10: nháp AI / chấm tay, hàng chờ duyệt, quyết mục, chốt điểm và điểm cuối cho sinh viên.
 * Mọi route đều qua can() trong service; controller chỉ chuyển tham số.
 */
@Controller()
export class AssessmentsController {
  constructor(private readonly assessments: AssessmentsService) {}

  /** Chạy nháp chấm cho một bài nộp (AI hoặc manual=1). */
  @Post('submissions/:id/assessments')
  async draft(
    @ActorDecorator() actor: Actor,
    @Param('id') rawId: string,
    @Query('manual') manual: string | undefined,
  ): Promise<DraftSummary> {
    return this.assessments.draft(actor, idParam(rawId), isManual(manual));
  }

  /** Bản chấm đầy đủ cho giảng viên. */
  @Get('assessments/:id')
  async detail(
    @ActorDecorator() actor: Actor,
    @Param('id') rawId: string,
  ): Promise<AssessmentView> {
    return this.assessments.detail(actor, idParam(rawId));
  }

  /** Chốt điểm: hết mục PENDING mới được. */
  @HttpCode(200)
  @Post('assessments/:id/finalize')
  async finalize(
    @ActorDecorator() actor: Actor,
    @Param('id') rawId: string,
  ): Promise<FinalizedAssessment> {
    return this.assessments.finalize(actor, idParam(rawId));
  }

  /** Bản chấm mới nhất của một bài nộp, hoặc 404. */
  @Get('submissions/:id/assessment')
  async latest(
    @ActorDecorator() actor: Actor,
    @Param('id') rawId: string,
  ): Promise<LatestAssessment> {
    return this.assessments.latestOfSubmission(actor, idParam(rawId));
  }

  /** Hàng chờ duyệt của các lớp mình dạy. */
  @Get('review-queue')
  async reviewQueue(@ActorDecorator() actor: Actor): Promise<ReviewItem[]> {
    return this.assessments.reviewQueue(actor);
  }

  /** Giảng viên quyết một mục: chấp nhận điểm AI hoặc tự cho điểm. */
  @Patch('assessment-items/:id')
  async decide(
    @ActorDecorator() actor: Actor,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<ItemDecided> {
    const input = DecideBody.parse(body);
    return this.assessments.decideItem(actor, idParam(rawId), input);
  }

  /** Điểm cuối sau khi chốt; sinh viên chỉ thấy phần của mình. */
  @Get('submissions/:id/grade')
  async grade(@ActorDecorator() actor: Actor, @Param('id') rawId: string): Promise<GradeView> {
    return this.assessments.grade(actor, idParam(rawId));
  }
}
