import { Injectable } from '@nestjs/common';
import { Prisma } from '#src/generated/prisma/client';
import { can } from '#src/access/permissions';
import type { Actor, Ctx } from '#src/access/permissions';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { PrismaService } from '#src/prisma.service';
import { AuditService } from '#src/audit/audit.service';
import { evidenceHash } from '#src/evidence/content-hash';
import {
  assignmentContextQuery,
  enrollmentOfQuery,
  myGroupOfAssignmentQuery,
  type AssignmentContext,
} from '#src/assignments/assignment-service-queries';
import {
  assignmentSubmissionsQuery,
  groupMembersOrderedQuery,
  groupsByIdsForSubmissionsQuery,
  usersByIdsForSubmissionsQuery,
  groupSubmissionQuery,
  individualSubmissionQuery,
  submissionByIdQuery,
  SUBMISSION_COLUMNS,
  type SubmissionRow,
} from '#src/submissions/submission-queries';
import type { KeysetCursor, Page } from '#src/common/keyset';
import { pageOf } from '#src/common/keyset';

export type MyGroup = { id: number; leaderId: number | null; status: string; version: number };

export type SubmissionOut = {
  id: number;
  version: number;
  late: boolean;
  status: 'SUBMITTED' | 'GRADED' | 'ARCHIVED';
  text: string;
  submittedAt: string;
};

export type SubmissionWriteResult = { submission: SubmissionOut; created: boolean };

/**
 * Ngữ cảnh can() của một bài tập. `group` chỉ khác null khi người hỏi ĐANG ở trong nhóm của bài
 * nhóm (câu myGroupOfAssignmentQuery lọc theo membership), nên khi đó chính người hỏi là thành viên.
 */
export function assignmentCtx(
  assignment: AssignmentContext,
  actorId: number,
  enrolled: boolean,
  group: MyGroup | null,
): Ctx {
  return {
    departmentId: assignment.course.departmentId,
    courseTeacherId: assignment.course.teacherId,
    enrolled,
    assignmentKind: assignment.kind,
    groupMemberIds: group === null ? [] : [actorId],
    groupLeaderId: group?.leaderId ?? null,
    groupStatus: group?.status as Ctx['groupStatus'],
  };
}

function toOut(row: SubmissionRow): SubmissionOut {
  return {
    id: row.id,
    version: row.version,
    late: row.late,
    status: row.status,
    text: row.text,
    submittedAt: row.submittedAt.toISOString(),
  };
}

function isUniqueConstraintError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

/**
 * Nộp bài (T7). Một chỗ duy nhất biết luật "chưa có thì tạo, có rồi thì If-Match":
 * nộp lần hai bắt buộc kèm phiên bản, nên hai lần nộp song song không ghi đè nhau.
 */
@Injectable()
export class SubmissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async assignment(id: number): Promise<AssignmentContext> {
    const row = await this.prisma.assignment.findUnique(assignmentContextQuery(id));
    if (row === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    return row;
  }

  async isEnrolled(courseId: number, userId: number): Promise<boolean> {
    const row = await this.prisma.enrollment.findUnique(enrollmentOfQuery(courseId, userId));
    return row !== null;
  }

  async groupOf(assignmentId: number, userId: number): Promise<MyGroup | null> {
    return this.prisma.group.findFirst(myGroupOfAssignmentQuery(assignmentId, userId));
  }

  /** Bài nộp hiện có của người này (bài cá nhân) hoặc của nhóm (bài nhóm). */
  existing(
    assignment: AssignmentContext,
    actorId: number,
    group: MyGroup | null,
  ): Promise<SubmissionRow | null> {
    if (assignment.kind === 'GROUP') {
      return group === null
        ? Promise.resolve(null)
        : this.prisma.submission.findFirst(groupSubmissionQuery(group.id));
    }
    return this.prisma.submission.findFirst(individualSubmissionQuery(assignment.id, actorId));
  }

  async mine(actor: Actor, assignmentId: number): Promise<SubmissionOut> {
    if (actor.role === 'STUDENT') {
      const [assignment, directRow] = await Promise.all([
        this.assignment(assignmentId),
        this.prisma.submission.findFirst(individualSubmissionQuery(assignmentId, actor.id)),
      ]);
      if (assignment.kind === 'INDIVIDUAL') {
        const decision = can(actor, 'submission.view', {
          ...assignmentCtx(assignment, actor.id, false, null),
          ownerId: actor.id,
        });
        if (!decision.ok) {
          throw new AppError(decision.reason);
        }
        if (directRow === null) {
          throw new AppError(ErrorCode.NOT_FOUND);
        }
        return toOut(directRow);
      }
    }
    const assignment = await this.assignment(assignmentId);
    const [group, enrolled] = await Promise.all([
      assignment.kind === 'GROUP' ? this.groupOf(assignmentId, actor.id) : Promise.resolve(null),
      this.isEnrolled(assignment.courseId, actor.id),
    ]);
    const decision = can(actor, 'submission.view', {
      ...assignmentCtx(assignment, actor.id, enrolled, group),
      ownerId: actor.id,
    });
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    const row = await this.existing(assignment, actor.id, group);
    if (row === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    return toOut(row);
  }

  /** Sinh viên nộp bài; lần đầu tạo mới, các lần sau cần If-Match. */
  async submit(
    actor: Actor,
    assignmentId: number,
    text: string,
    ifMatch: number | null,
  ): Promise<SubmissionWriteResult> {
    const assignment = await this.assignment(assignmentId);
    const [group, enrolled, individualRow] = await Promise.all([
      assignment.kind === 'GROUP' ? this.groupOf(assignmentId, actor.id) : Promise.resolve(null),
      this.isEnrolled(assignment.courseId, actor.id),
      assignment.kind === 'INDIVIDUAL'
        ? this.prisma.submission.findFirst(individualSubmissionQuery(assignment.id, actor.id))
        : Promise.resolve(null),
    ]);
    if (assignment.kind === 'GROUP' && group === null) {
      throw new AppError('not_group_member');
    }
    const decision = can(
      actor,
      'submission.create',
      assignmentCtx(assignment, actor.id, enrolled, group),
    );
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }

    const existing =
      assignment.kind === 'INDIVIDUAL'
        ? individualRow
        : await this.existing(assignment, actor.id, group);
    if (existing === null) {
      return this.create(actor, assignment, group, text, ifMatch);
    }
    return this.resubmit(actor, assignment, existing, text, ifMatch);
  }

  private async create(
    actor: Actor,
    assignment: AssignmentContext,
    group: MyGroup | null,
    text: string,
    ifMatch: number | null,
  ): Promise<SubmissionWriteResult> {
    if (ifMatch !== null) {
      // Chưa có bài mà gửi If-Match: client đang giữ trạng thái đã cũ.
      throw new AppError(ErrorCode.VERSION_CONFLICT, { currentVersion: null });
    }
    const late = Date.now() > assignment.dueAt.getTime();
    try {
      const created = await this.prisma.$transaction(
        async (tx) => {
          const row = await tx.submission.create({
            data: {
              assignmentId: assignment.id,
              studentId: assignment.kind === 'GROUP' ? null : actor.id,
              groupId: assignment.kind === 'GROUP' ? group?.id : null,
              text,
              textChars: text.length,
              contentHash: evidenceHash('NOTE', text),
              late,
            },
            select: SUBMISSION_COLUMNS,
          });
          if (group !== null) {
            // Nộp bài nhóm là khoá nhóm: từ đây minh chứng và việc không sửa được (luật của T2).
            await tx.group.updateMany({
              where: { id: group.id, status: 'ACTIVE' },
              data: { status: 'SUBMITTED', version: { increment: 1 } },
            });
          }
          await this.audit.record(tx, {
            actorId: actor.id,
            action: 'submission.created',
            entityType: 'submission',
            entityId: row.id,
            departmentId: assignment.course.departmentId,
            meta: { version: row.version, late: row.late, textChars: row.textChars },
          });
          return row;
        },
        { maxWait: 10_000, timeout: 10_000 },
      );
      return { submission: toOut(created), created: true };
    } catch (err: unknown) {
      if (isUniqueConstraintError(err)) {
        const current = await this.existing(assignment, actor.id, group);
        throw new AppError(ErrorCode.VERSION_CONFLICT, {
          currentVersion: current?.version ?? 1,
        });
      }
      throw err;
    }
  }

  private async resubmit(
    actor: Actor,
    assignment: AssignmentContext,
    existing: SubmissionRow,
    text: string,
    ifMatch: number | null,
  ): Promise<SubmissionWriteResult> {
    if (existing.status === 'GRADED') {
      throw new AppError(ErrorCode.ALREADY_GRADED);
    }
    if (ifMatch === null) {
      throw new AppError(ErrorCode.PRECONDITION_REQUIRED);
    }
    const contentHash = evidenceHash('NOTE', text);
    // Nội dung không đổi: trả bản đang lưu, không tăng version, không ghi audit.
    if (existing.contentHash === contentHash) {
      return { submission: toOut(existing), created: false };
    }

    const written = await this.prisma.$transaction(
      async (tx) => {
        // Khoá lạc quan: WHERE có version. 0 dòng = người khác vừa nộp trước.
        const result = await tx.submission.updateMany({
          where: { id: existing.id, version: ifMatch },
          data: {
            text,
            textChars: text.length,
            contentHash,
            late: Date.now() > assignment.dueAt.getTime(),
            submittedAt: new Date(),
            version: { increment: 1 },
          },
        });
        if (result.count === 0) {
          const current = await tx.submission.findUnique({
            where: { id: existing.id },
            select: { version: true },
          });
          throw new AppError(ErrorCode.VERSION_CONFLICT, {
            currentVersion: current?.version ?? null,
          });
        }
        const row = await tx.submission.findUniqueOrThrow(submissionByIdQuery(existing.id));
        await this.audit.record(tx, {
          actorId: actor.id,
          action: 'submission.updated',
          entityType: 'submission',
          entityId: row.id,
          departmentId: assignment.course.departmentId,
          meta: { version: row.version, late: row.late, textChars: row.textChars },
        });
        return row;
      },
      { maxWait: 10_000, timeout: 10_000 },
    );
    return { submission: toOut(written), created: false };
  }

  /** Giảng viên lớp hoặc trưởng khoa cùng khoa: danh sách bài nộp của một bài tập. */
  async listOfAssignment(
    actor: Actor,
    assignmentId: number,
    page: { limit: number; cursor?: KeysetCursor },
  ): Promise<
    Page<
      SubmissionOut & {
        studentId: number | null;
        groupId: number | null;
        authorName: string | null;
      }
    >
  > {
    const assignment = await this.assignment(assignmentId);
    const decision = can(actor, 'submission.view', {
      departmentId: assignment.course.departmentId,
      courseTeacherId: assignment.course.teacherId,
      assignmentKind: assignment.kind,
    });
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    const rows = await this.prisma.submission.findMany(
      assignmentSubmissionsQuery(assignmentId, page),
    );
    const paged = pageOf(rows, page.limit, (row) => ({ at: row.submittedAt, id: row.id }));
    const studentIds = [
      ...new Set(paged.items.map((r) => r.studentId).filter((id): id is number => id !== null)),
    ];
    const groupIds = [
      ...new Set(paged.items.map((r) => r.groupId).filter((id): id is number => id !== null)),
    ];
    const [students, groups] = await Promise.all([
      studentIds.length === 0
        ? Promise.resolve([])
        : this.prisma.user.findMany(usersByIdsForSubmissionsQuery(studentIds)),
      groupIds.length === 0
        ? Promise.resolve([])
        : this.prisma.group.findMany(groupsByIdsForSubmissionsQuery(groupIds)),
    ]);
    const studentName = new Map(students.map((u) => [u.id, u.displayName]));
    const groupName = new Map(groups.map((g) => [g.id, g.name]));
    return {
      items: paged.items.map((row) => ({
        id: row.id,
        version: row.version,
        late: row.late,
        status: row.status,
        text: row.text,
        submittedAt: row.submittedAt.toISOString(),
        studentId: row.studentId,
        groupId: row.groupId,
        authorName: this.resolveAuthorName(row, studentName, groupName),
      })),
      nextCursor: paged.nextCursor,
    };
  }

  private resolveAuthorName(
    row: { studentId: number | null; groupId: number | null },
    studentName: Map<number, string>,
    groupName: Map<number, string>,
  ): string | null {
    if (row.studentId !== null) {
      return studentName.get(row.studentId) ?? null;
    }
    if (row.groupId !== null) {
      return groupName.get(row.groupId) ?? null;
    }
    return null;
  }

  /** Thành viên nhóm theo userId tăng dần (bí danh SV1..n khi chấm ở T10). */
  async orderedMemberIds(groupId: number): Promise<number[]> {
    const rows = await this.prisma.groupMember.findMany(groupMembersOrderedQuery(groupId));
    return rows.map((row) => row.userId);
  }
}
