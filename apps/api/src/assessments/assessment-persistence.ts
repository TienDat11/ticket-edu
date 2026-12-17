import type { Actor } from '#src/access/permissions';
import type { PrismaService } from '#src/prisma.service';
import type { AuditService } from '#src/audit/audit.service';
import type { DecideRow, SubmissionContext } from '#src/assessments/assessment-queries';
import type { DecideInput, DraftOutcome } from '#src/assessments/draft-items';
import {
  num,
  type DraftSummary,
  type FinalizedAssessment,
  type ItemDecided,
} from '#src/assessments/assessment-view';

export async function persistDraft(
  prisma: PrismaService,
  audit: AuditService,
  actor: Actor,
  ctx: SubmissionContext,
  outcome: DraftOutcome,
): Promise<DraftSummary> {
  const needsReviewCount = outcome.items.filter((item) => item.needsReview).length;
  return prisma.$transaction(async (tx) => {
    const created = await tx.assessment.create({
      data: {
        submissionId: ctx.id,
        provider: outcome.provider,
        model: outcome.model,
        createdById: actor.id,
        items: {
          create: outcome.items.map((item) => ({
            criterionKey: item.criterionKey,
            memberId: item.memberId,
            suggestedPoints: item.suggestedPoints,
            rationale: item.rationale,
            citations: item.citations,
            confidence: item.confidence,
            needsReview: item.needsReview,
            reasons: item.reasons,
          })),
        },
      },
      select: { id: true },
    });
    await audit.record(tx, {
      actorId: actor.id,
      action: 'assessment.drafted',
      entityType: 'assessment',
      entityId: created.id,
      departmentId: ctx.assignment.course.departmentId,
      meta: {
        submissionId: ctx.id,
        provider: outcome.provider,
        model: outcome.model,
        itemCount: outcome.items.length,
        needsReviewCount,
      },
    });
    return {
      id: created.id,
      status: 'DRAFT' as const,
      provider: outcome.provider,
      model: outcome.model,
      itemCount: outcome.items.length,
      needsReviewCount,
    };
  });
}

export async function persistDecision(
  prisma: PrismaService,
  audit: AuditService,
  actor: Actor,
  row: DecideRow,
  input: DecideInput & { finalPoints: number },
): Promise<ItemDecided> {
  const { course } = row.assessment.submission.assignment;
  const suggested = num(row.suggestedPoints);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.assessmentItem.update({
      where: { id: row.id },
      data: {
        decision: input.decision,
        finalPoints: input.finalPoints,
        teacherNote: input.teacherNote ?? null,
        decidedById: actor.id,
        decidedAt: new Date(),
      },
      select: { id: true, decision: true, finalPoints: true },
    });
    await audit.record(tx, {
      actorId: actor.id,
      action: 'assessment.item_decided',
      entityType: 'assessment_item',
      entityId: row.id,
      departmentId: course.departmentId,
      meta: {
        assessmentId: row.assessment.id,
        criterionKey: row.criterionKey,
        suggestedPoints: suggested,
        finalPoints: input.finalPoints,
        decision: input.decision,
      },
    });
    return {
      id: updated.id,
      decision: updated.decision,
      finalPoints: num(updated.finalPoints),
    };
  });
}

export async function persistFinalize(
  prisma: PrismaService,
  audit: AuditService,
  actor: Actor,
  row: {
    id: number;
    submission: {
      id: number;
      groupId: number | null;
      assignment: { course: { departmentId: number } };
    };
  },
): Promise<FinalizedAssessment> {
  const { submission } = row;
  const finalizedAt = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.assessment.update({
      where: { id: row.id },
      data: { status: 'FINAL', finalizedAt },
    });
    await tx.submission.update({ where: { id: submission.id }, data: { status: 'GRADED' } });
    if (submission.groupId !== null) {
      await tx.group.update({ where: { id: submission.groupId }, data: { status: 'GRADED' } });
    }
    await audit.record(tx, {
      actorId: actor.id,
      action: 'grade.finalized',
      entityType: 'assessment',
      entityId: row.id,
      departmentId: submission.assignment.course.departmentId,
      meta: { assessmentId: row.id, submissionId: submission.id },
    });
  });
  return { id: row.id, status: 'FINAL', finalizedAt: finalizedAt.toISOString() };
}
