import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Prisma } from '#src/generated/prisma/client';
import { can, searchScope, type Actor, type Ctx } from '#src/access/permissions';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { AuditService } from '#src/audit/audit.service';
import { PrismaService } from '#src/prisma.service';
import { anonymize, type Person } from '#src/archive/anonymize';
import { ArchiveSearchClient, type ArchiveHit } from '#src/archive/archive-search.client';
import {
  activeArchiveEntryQuery,
  archiveEntryByIdQuery,
  archiveGroupQuery,
  archiveListQuery,
  archiveSubmissionQuery,
  latestArchiveEntryQuery,
  usersByIdsQuery,
  type ArchiveGroup,
  type ArchiveSubmission,
} from '#src/archive/archive-queries';

/** Bài nộp + nhóm của nó (null với bài cá nhân). */
export type ArchiveContext = { submission: ArchiveSubmission; group: ArchiveGroup | null };

export type ConsentStatusOut = {
  myConsent: boolean | null;
  consentedCount: number;
  requiredCount: number;
  allConsented: boolean;
  archiveEntryId: number | null;
  unpublishedAt: Date | null;
};

export type ConsentOut = {
  submissionId: number;
  userId: number;
  consent: boolean;
  allConsented: boolean;
};

export type PreviewOut = { text: string; previewSha256: string; replaced: number };

export type PublishOut = { submissionId: number; status: 'ARCHIVED'; entryId: number };

export type SearchOut = { hits: ArchiveHit[]; indexSha256: string };

export type ArchiveListItem = {
  id: number;
  title: string;
  courseCode: string;
  term: string;
  gradeBand: string | null;
  publishedAt: string;
};

function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** Danh sách tác giả (id người) tăng dần: sinh viên cá nhân hoặc mọi thành viên nhóm. */
function authorsOf(context: ArchiveContext): number[] {
  if (context.group !== null) {
    return context.group.members.map((member) => member.userId).sort((a, b) => a - b);
  }
  return context.submission.studentId === null ? [] : [context.submission.studentId];
}

/** Context can() cho route xem trạng thái đồng ý (dùng luật submission.view). */
function viewCtx(context: ArchiveContext): Ctx {
  return {
    departmentId: context.submission.assignment.course.departmentId,
    courseTeacherId: context.submission.assignment.course.teacherId,
    assignmentKind: context.submission.assignment.kind,
    ownerId: context.submission.studentId,
    groupMemberIds: context.group === null ? [] : context.group.members.map((m) => m.userId),
    groupStatus: context.group?.status,
  };
}

/** Context can() cho preview/publish: cần biết đã chấm và đủ đồng ý hay chưa. */
function publishCtx(context: ArchiveContext, allConsented: boolean): Ctx {
  return {
    departmentId: context.submission.assignment.course.departmentId,
    courseTeacherId: context.submission.assignment.course.teacherId,
    graded: context.submission.status === 'GRADED' || context.submission.status === 'ARCHIVED',
    allConsented,
  };
}

@Injectable()
export class ArchiveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly client: ArchiveSearchClient,
  ) {}

  private async load(submissionId: number): Promise<ArchiveContext> {
    const submission = await this.prisma.submission.findUnique(
      archiveSubmissionQuery(submissionId),
    );
    if (submission === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    const group =
      submission.groupId === null
        ? null
        : await this.prisma.group.findUnique(archiveGroupQuery(submission.groupId));
    return { submission, group };
  }

  private consentedIds(context: ArchiveContext): Set<number> {
    return new Set(
      context.submission.consents.filter((row) => row.consent).map((row) => row.userId),
    );
  }

  /** Mọi tác giả đã đồng ý chưa (một người chưa đồng ý hoặc thiếu phiếu là chưa đủ). */
  private async allConsentedOf(submissionId: number): Promise<boolean> {
    const context = await this.load(submissionId);
    const authors = authorsOf(context);
    if (authors.length === 0) {
      return false;
    }
    const consented = this.consentedIds(context);
    return authors.every((id) => consented.has(id));
  }

  /** Danh sách tác giả kèm bí danh SV1..SVn theo id tăng dần, để ẩn danh văn bản. */
  private async peopleOf(context: ArchiveContext): Promise<Person[]> {
    const authors = authorsOf(context);
    const users = await this.prisma.user.findMany(usersByIdsQuery(authors));
    const byId = new Map(users.map((user) => [user.id, user]));
    return authors.map((id, index) => ({
      name: byId.get(id)?.displayName ?? `Tác giả ${index + 1}`,
      alias: `SV${index + 1}`,
    }));
  }

  private async anonymizedPreview(
    context: ArchiveContext,
  ): Promise<{ text: string; replaced: number }> {
    const result = anonymize(context.submission.text, await this.peopleOf(context));
    return { text: result.text, replaced: result.replaced };
  }

  /** Trạng thái đồng ý của một bài nộp, cho trang sinh viên/giảng viên (T17). */
  async consentStatus(submissionId: number, actor: Actor): Promise<ConsentStatusOut> {
    const context = await this.load(submissionId);
    const decision = can(actor, 'submission.view', viewCtx(context));
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }

    const authors = authorsOf(context);
    const consented = this.consentedIds(context);
    const mine = context.submission.consents.find((row) => row.userId === actor.id);
    const entry = await this.prisma.archiveEntry.findFirst(latestArchiveEntryQuery(submissionId));

    return {
      myConsent: mine === undefined ? null : mine.consent,
      consentedCount: authors.filter((id) => consented.has(id)).length,
      requiredCount: authors.length,
      allConsented: authors.length > 0 && authors.every((id) => consented.has(id)),
      archiveEntryId: entry === null ? null : entry.id,
      unpublishedAt: entry === null ? null : entry.unpublishedAt,
    };
  }

  /** Một tác giả đồng ý/rút đồng ý; rút khi bài đã ở kho thì gỡ ngay khỏi kho. */
  async setConsent(submissionId: number, actor: Actor, consent: boolean): Promise<ConsentOut> {
    const context = await this.load(submissionId);
    if (!authorsOf(context).includes(actor.id)) {
      throw new AppError('not_submission_owner');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.archiveConsent.upsert({
        where: { submissionId_userId: { submissionId, userId: actor.id } },
        create: { submissionId, userId: actor.id, consent },
        update: { consent },
      });
      if (!consent) {
        await this.withdrawFromArchive(tx, context);
      }
      await this.audit.record(tx, {
        actorId: actor.id,
        action: 'archive.consent_changed',
        entityType: 'submission',
        entityId: submissionId,
        departmentId: context.submission.assignment.course.departmentId,
        meta: { consent },
      });
    });

    return {
      submissionId,
      userId: actor.id,
      consent,
      allConsented: await this.allConsentedOf(submissionId),
    };
  }

  /** Gỡ bài khỏi kho + trả bài/nhóm về GRADED khi một tác giả rút đồng ý. */
  private async withdrawFromArchive(
    tx: Prisma.TransactionClient,
    context: ArchiveContext,
  ): Promise<void> {
    const submission = context.submission;
    const entry = await tx.archiveEntry.findFirst(activeArchiveEntryQuery(submission.id));
    if (entry === null) {
      return;
    }
    await tx.archiveEntry.update({
      where: { id: entry.id },
      data: { unpublishedAt: new Date() },
    });
    if (submission.status === 'ARCHIVED') {
      await tx.submission.update({
        where: { id: submission.id },
        data: { status: 'GRADED' },
      });
    }
    if (submission.groupId !== null) {
      await tx.group.update({
        where: { id: submission.groupId },
        data: { status: 'GRADED' },
      });
    }
  }

  /** Bản ẩn danh + dấu vân tay, KHÔNG ghi gì: giảng viên xem trước khi chốt công bố. */
  async preview(submissionId: number, actor: Actor): Promise<PreviewOut> {
    const context = await this.load(submissionId);
    const authors = authorsOf(context);
    const consented = this.consentedIds(context);
    const allConsented = authors.length > 0 && authors.every((id) => consented.has(id));
    const decision = can(actor, 'archive.publish', publishCtx(context, allConsented));
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }

    const anonymized = await this.anonymizedPreview(context);
    return {
      text: anonymized.text,
      previewSha256: sha256Hex(anonymized.text),
      replaced: anonymized.replaced,
    };
  }

  /** Chốt công bố: sha phải khớp bản ẩn danh hiện tại, nếu không là 409 preview_stale. */
  async publish(
    submissionId: number,
    actor: Actor,
    previewSha256: string,
    gradeBand: 'GIOI' | 'KHA' | 'TB',
  ): Promise<PublishOut> {
    const context = await this.load(submissionId);
    const authors = authorsOf(context);
    const consented = this.consentedIds(context);
    const allConsented = authors.length > 0 && authors.every((id) => consented.has(id));
    const decision = can(actor, 'archive.publish', publishCtx(context, allConsented));
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }

    const anonymized = await this.anonymizedPreview(context);
    if (sha256Hex(anonymized.text) !== previewSha256) {
      throw new AppError(ErrorCode.PREVIEW_STALE);
    }

    const course = context.submission.assignment.course;
    const title =
      context.group === null ? context.submission.assignment.title : context.group.topic;
    const data = {
      submissionId,
      departmentId: course.departmentId,
      courseCode: course.code,
      term: course.term,
      title,
      text: anonymized.text,
      gradeBand,
      publishedById: actor.id,
      publishedAt: new Date(),
      unpublishedAt: null,
    };

    const entryId = await this.prisma.$transaction(async (tx) => {
      const entry = await tx.archiveEntry.upsert({
        where: { submissionId },
        create: data,
        update: data,
      });
      await tx.submission.update({
        where: { id: submissionId },
        data: { status: 'ARCHIVED' },
      });
      if (context.group !== null) {
        await tx.group.update({
          where: { id: context.group.id },
          data: { status: 'ARCHIVED' },
        });
      }
      await this.audit.record(tx, {
        actorId: actor.id,
        action: 'archive.published',
        entityType: 'archive_entry',
        entityId: entry.id,
        departmentId: course.departmentId,
        meta: { gradeBand, submissionId },
      });
      return entry.id;
    });

    return { submissionId, status: 'ARCHIVED', entryId };
  }

  /** Gỡ bài khỏi kho theo id dòng kho; quản trị hoặc trưởng khoa đúng khoa được phép. */
  async unpublish(id: number, actor: Actor): Promise<{ id: number; unpublishedAt: string }> {
    const entry = await this.prisma.archiveEntry.findUnique(archiveEntryByIdQuery(id));
    if (entry === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    const decision = can(actor, 'archive.unpublish', { departmentId: entry.departmentId });
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }

    const unpublishedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.archiveEntry.update({ where: { id }, data: { unpublishedAt } });
      await this.audit.record(tx, {
        actorId: actor.id,
        action: 'archive.unpublished',
        entityType: 'archive_entry',
        entityId: id,
        departmentId: entry.departmentId,
        meta: {},
      });
    });

    return { id, unpublishedAt: unpublishedAt.toISOString() };
  }

  /** Tìm kho qua dịch vụ AI; phạm vi luôn là khoa của chính người tìm. Mọi lần tìm có audit. */
  async search(actor: Actor, query: string, k: number): Promise<SearchOut> {
    const decision = can(actor, 'archive.search');
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }

    const result = await this.client.search(query, searchScope(actor), k);
    await this.prisma.$transaction((tx) =>
      this.audit.record(tx, {
        actorId: actor.id,
        action: 'archive.searched',
        entityType: 'archive',
        departmentId: actor.departmentId,
        meta: { k, hitIds: result.hits.map((hit) => hit.archive_id) },
      }),
    );

    return { hits: result.hits, indexSha256: result.index_sha256 };
  }

  /** Liệt kê kho: giảng viên thấy khoa mình, quản trị thấy tất cả. */
  async list(actor: Actor, limit: number): Promise<ArchiveListItem[]> {
    const decision = can(actor, 'archive.search');
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    const departmentId = actor.role === 'ADMIN' ? undefined : (actor.departmentId ?? undefined);

    const rows = await this.prisma.archiveEntry.findMany(archiveListQuery(departmentId, limit));
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      courseCode: row.courseCode,
      term: row.term,
      gradeBand: row.gradeBand,
      publishedAt: row.publishedAt.toISOString(),
    }));
  }
}
