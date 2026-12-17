import { Inject, Injectable } from '@nestjs/common';
import { can, isTeacher } from '#src/access/permissions';
import type { Actor, Decision } from '#src/access/permissions';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { PrismaService } from '#src/prisma.service';
import { AuditService } from '#src/audit/audit.service';
import {
  groupMembersOrderedQuery,
  peerRatingsOfGroupQuery,
} from '#src/submissions/submission-queries';
import { AI_CLIENT, type AiClient } from '#src/assessments/ai-client';
import {
  assessmentByIdQuery,
  assessmentForFinalizeQuery,
  assignmentsByIdsQuery,
  finalAssessmentForGradeQuery,
  groupDetailQuery,
  itemForDecideQuery,
  latestAssessmentQuery,
  reviewQueueQuery,
  submissionContextQuery,
  userByIdQuery,
  usersByIdsQuery,
  type DecideRow,
  type ReviewQueueRow,
  type SubmissionContext,
} from '#src/assessments/assessment-queries';
import {
  buildDraftRequest,
  type DraftContext,
  type MemberRow,
} from '#src/assessments/draft-request';
import {
  groupDraftData,
  manualOutcome,
  resolveFinalPoints,
  type DecideInput,
  type DraftOutcome,
} from '#src/assessments/draft-items';
import {
  mapDraftItems,
  num,
  sumPoints,
  toGradeItem,
  toItemView,
  toReviewItem,
  visibleTo,
  type AssessmentView,
  type DraftSummary,
  type FinalizedAssessment,
  type GradeView,
  type ItemDecided,
  type LatestAssessment,
  type ReviewItem,
} from '#src/assessments/assessment-view';
import {
  persistDecision,
  persistDraft,
  persistFinalize,
} from '#src/assessments/assessment-persistence';
import { parseRubric, type Rubric } from '#src/assessments/rubric';

@Injectable()
export class AssessmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(AI_CLIENT) private readonly aiClient: AiClient,
  ) {}

  async draft(actor: Actor, submissionId: number, manual: boolean): Promise<DraftSummary> {
    const ctx = await this.submissionContext(submissionId);
    const decision = can(actor, 'assessment.run', {
      departmentId: ctx.assignment.course.departmentId,
      courseTeacherId: ctx.assignment.course.teacherId,
    });
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    if (ctx.status === 'GRADED' || ctx.status === 'ARCHIVED') {
      throw new AppError(ErrorCode.ALREADY_GRADED);
    }
    const rubric = parseRubric(ctx.assignment.rubric);
    if (rubric.length === 0) {
      throw new AppError(ErrorCode.VALIDATION_ERROR, {
        fields: { rubric: 'Bài tập chưa có rubric để chấm.' },
      });
    }
    const members = await this.peopleOf(ctx);
    const outcome = manual
      ? manualOutcome(members, rubric)
      : await this.aiOutcome(ctx, members, rubric);
    return persistDraft(this.prisma, this.audit, actor, ctx, outcome);
  }

  async detail(actor: Actor, assessmentId: number): Promise<AssessmentView> {
    const row = await this.prisma.assessment.findUnique(assessmentByIdQuery(assessmentId));
    if (row === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    const ctx = row.submission;
    const decision = can(actor, 'assessment.view', {
      departmentId: ctx.assignment.course.departmentId,
      courseTeacherId: ctx.assignment.course.teacherId,
    });
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    const members = await this.peopleOf(ctx);
    const rubric = parseRubric(ctx.assignment.rubric);
    return {
      id: row.id,
      status: row.status,
      provider: row.provider,
      model: row.model,
      createdAt: row.createdAt.toISOString(),
      finalizedAt: row.finalizedAt === null ? null : row.finalizedAt.toISOString(),
      submission: { id: ctx.id, status: ctx.status, assignmentId: ctx.assignment.id },
      items: row.items.map((item) => toItemView(item, rubric, members)),
    };
  }

  async latestOfSubmission(actor: Actor, submissionId: number): Promise<LatestAssessment> {
    const ctx = await this.submissionContext(submissionId);
    const decision = can(actor, 'assessment.view', {
      departmentId: ctx.assignment.course.departmentId,
      courseTeacherId: ctx.assignment.course.teacherId,
    });
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    const row = await this.prisma.assessment.findFirst(latestAssessmentQuery(submissionId));
    if (row === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    return { id: row.id, status: row.status, provider: row.provider };
  }

  async reviewQueue(actor: Actor): Promise<ReviewItem[]> {
    if (!isTeacher(actor)) {
      throw new AppError('forbidden_role');
    }
    const rows: ReviewQueueRow[] = await this.prisma.assessmentItem.findMany(
      reviewQueueQuery(actor.id),
    );
    const [titles, names] = await Promise.all([this.criterionTitles(rows), this.memberNames(rows)]);
    return rows.map((row) => toReviewItem(row, titles, names));
  }

  async decideItem(actor: Actor, itemId: number, input: DecideInput): Promise<ItemDecided> {
    const row: DecideRow | null = await this.prisma.assessmentItem.findUnique(
      itemForDecideQuery(itemId),
    );
    if (row === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    const { course } = row.assessment.submission.assignment;
    const decision = can(actor, 'grade.finalize', {
      departmentId: course.departmentId,
      courseTeacherId: course.teacherId,
    });
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    if (row.assessment.status === 'FINAL') {
      throw new AppError(ErrorCode.ALREADY_GRADED);
    }
    const rubric = parseRubric(row.assessment.submission.assignment.rubric);
    const finalPoints = resolveFinalPoints(
      input,
      num(row.suggestedPoints),
      rubric,
      row.criterionKey,
    );
    return persistDecision(this.prisma, this.audit, actor, row, { ...input, finalPoints });
  }

  async finalize(actor: Actor, assessmentId: number): Promise<FinalizedAssessment> {
    const row = await this.prisma.assessment.findUnique(assessmentForFinalizeQuery(assessmentId));
    if (row === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    const decision = can(actor, 'grade.finalize', {
      departmentId: row.submission.assignment.course.departmentId,
      courseTeacherId: row.submission.assignment.course.teacherId,
    });
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    const pending = row.items.filter((item) => item.decision === 'PENDING').length;
    if (pending > 0) {
      throw new AppError(ErrorCode.ITEMS_PENDING, { pending });
    }
    return persistFinalize(this.prisma, this.audit, actor, row);
  }

  async grade(actor: Actor, submissionId: number): Promise<GradeView> {
    const ctx = await this.submissionContext(submissionId);
    const decision = await this.canViewSubmission(actor, ctx);
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    if (ctx.status !== 'GRADED' && ctx.status !== 'ARCHIVED') {
      throw new AppError(ErrorCode.GRADE_NOT_READY);
    }
    const assessment = await this.prisma.assessment.findFirst(
      finalAssessmentForGradeQuery(submissionId),
    );
    if (assessment === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    const rubric = parseRubric(assessment.submission.assignment.rubric);
    const isStudent = actor.role === 'STUDENT';
    const items = assessment.items
      .filter((item) => visibleTo(item.memberId, actor.id, isStudent))
      .map((item) => toGradeItem(item, rubric));
    return { submissionId, assessmentId: assessment.id, totalPoints: sumPoints(items), items };
  }

  private async submissionContext(id: number): Promise<SubmissionContext> {
    const row = await this.prisma.submission.findUnique(submissionContextQuery(id));
    if (row === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    return row;
  }

  private async peopleOf(ctx: SubmissionContext): Promise<MemberRow[]> {
    return ctx.assignment.kind === 'INDIVIDUAL'
      ? this.peopleOfStudent(ctx.studentId)
      : this.peopleOfGroup(ctx.groupId);
  }

  private async peopleOfStudent(studentId: number | null): Promise<MemberRow[]> {
    if (studentId === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    const student = await this.prisma.user.findUnique(userByIdQuery(studentId));
    if (student === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    return [{ userId: student.id, displayName: student.displayName }];
  }

  private async peopleOfGroup(groupId: number | null): Promise<MemberRow[]> {
    if (groupId === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    const group = await this.prisma.group.findUnique(groupDetailQuery(groupId));
    if (group === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    return this.displayNameRows(group.members.map((member) => member.userId));
  }

  private async displayNameRows(userIds: number[]): Promise<MemberRow[]> {
    if (userIds.length === 0) {
      return [];
    }
    const rows = await this.prisma.user.findMany(usersByIdsQuery(userIds));
    return rows.map((row) => ({ userId: row.id, displayName: row.displayName }));
  }

  private async aiOutcome(
    ctx: SubmissionContext,
    members: MemberRow[],
    rubric: Rubric,
  ): Promise<DraftOutcome> {
    const group =
      ctx.groupId === null
        ? null
        : await this.prisma.group.findUnique(groupDetailQuery(ctx.groupId));
    if (ctx.groupId !== null && group === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    const peerRatings =
      group === null
        ? []
        : await this.prisma.peerRating.findMany(peerRatingsOfGroupQuery(group.id));
    const draftCtx: DraftContext = {
      submissionId: ctx.id,
      rubric,
      members,
      submissionText: ctx.text,
      group: group === null ? null : groupDraftData(group, ctx.assignment.dueAt, peerRatings),
    };
    const res = await this.aiClient.draft(buildDraftRequest(draftCtx));
    return mapDraftItems(res, rubric, members);
  }

  private async canViewSubmission(actor: Actor, ctx: SubmissionContext): Promise<Decision> {
    const { course } = ctx.assignment;
    const base = {
      departmentId: course.departmentId,
      courseTeacherId: course.teacherId,
      assignmentKind: ctx.assignment.kind,
    };
    if (actor.role === 'STUDENT' && ctx.assignment.kind === 'GROUP' && ctx.groupId !== null) {
      const rows = await this.prisma.groupMember.findMany(groupMembersOrderedQuery(ctx.groupId));
      return can(actor, 'submission.view', {
        ...base,
        groupMemberIds: rows.map((row) => row.userId),
      });
    }
    return can(actor, 'submission.view', { ...base, ownerId: ctx.studentId });
  }

  private async criterionTitles(rows: readonly ReviewQueueRow[]): Promise<Map<string, string>> {
    const ids = [...new Set(rows.map((row) => row.assessment.submission.assignment.id))];
    const assignments = await this.prisma.assignment.findMany(assignmentsByIdsQuery(ids));
    const titles = new Map<string, string>();
    for (const assignment of assignments) {
      for (const criterion of parseRubric(assignment.rubric)) {
        const { key } = criterion;
        titles.set(`${assignment.id}:${key}`, criterion.title);
      }
    }
    return titles;
  }

  private async memberNames(rows: readonly ReviewQueueRow[]): Promise<Map<number, string>> {
    const ids = [
      ...new Set(rows.map((row) => row.memberId).filter((id): id is number => id !== null)),
    ];
    if (ids.length === 0) {
      return new Map();
    }
    const names = await this.displayNameRows(ids);
    return new Map(names.map((row) => [row.userId, row.displayName]));
  }
}
