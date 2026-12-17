import { Injectable } from '@nestjs/common';
import type { Actor } from '#src/access/permissions';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { PrismaService } from '#src/prisma.service';
import type { KeysetCursor, Page } from '#src/common/keyset';
import { pageOf } from '#src/common/keyset';
import {
  myAssignmentsQuery,
  myCourseIdsQuery,
  myGroupsQuery,
  mySubmissionsQuery,
} from '#src/assignments/assignment-queries';
import {
  assignmentContextQuery,
  enrollmentOfQuery,
  myGroupOfAssignmentQuery,
  type AssignmentContext,
} from '#src/assignments/assignment-service-queries';
import { canViewAssignment } from '#src/submissions/assignment-access';

export type MyAssignmentItem = {
  id: number;
  code: string;
  title: string;
  kind: 'INDIVIDUAL' | 'GROUP';
  dueAt: string;
  course: { code: string; term: string; title: string };
  myGroupId: number | null;
  mySubmission: { id: number; version: number; late: boolean; status: string } | null;
};

export type AssignmentDetail = {
  id: number;
  code: string;
  title: string;
  kind: 'INDIVIDUAL' | 'GROUP';
  dueAt: string;
  rubric: unknown;
  course: { code: string; term: string; title: string };
  myGroupId: number | null;
  iAmLeader: boolean;
};

/**
 * Trang "Bài của tôi" (T7). Bốn câu SQL cố định của assignment-queries.ts, ghép trong bộ nhớ:
 * không truy vấn theo từng bài, nên một sinh viên học 6 lớp vẫn chỉ tốn 4 câu.
 */
@Injectable()
export class AssignmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async mine(
    actor: Actor,
    page: { limit: number; cursor?: KeysetCursor },
  ): Promise<Page<MyAssignmentItem>> {
    const courses = await this.prisma.enrollment.findMany(myCourseIdsQuery(actor.id));
    const courseIds = courses.map((row) => row.courseId);
    if (courseIds.length === 0) {
      return { items: [], nextCursor: null };
    }

    const groups = await this.prisma.group.findMany(myGroupsQuery(actor.id));
    const groupByAssignment = new Map<number, number>();
    for (const group of groups) {
      const prev = groupByAssignment.get(group.assignmentId);
      if (prev === undefined || group.id > prev) {
        groupByAssignment.set(group.assignmentId, group.id);
      }
    }
    const groupIds = [...groupByAssignment.values()];
    const assignments = await this.prisma.assignment.findMany(myAssignmentsQuery(courseIds, page));
    const pageIds = assignments.slice(0, page.limit).map((row) => row.id);
    const submissions =
      pageIds.length === 0
        ? []
        : await this.prisma.submission.findMany(mySubmissionsQuery(actor.id, pageIds, groupIds));
    const submissionByAssignment = new Map<number, (typeof submissions)[number]>();
    for (const row of submissions) {
      submissionByAssignment.set(row.assignmentId, row);
    }

    const paged = pageOf(assignments, page.limit, (row) => ({ at: row.dueAt, id: row.id }));
    return {
      items: paged.items.map((row) => {
        const submission = submissionByAssignment.get(row.id);
        return {
          id: row.id,
          code: row.code,
          title: row.title,
          kind: row.kind,
          dueAt: row.dueAt.toISOString(),
          course: { code: row.course.code, term: row.course.term, title: row.course.title },
          myGroupId: groupByAssignment.get(row.id) ?? null,
          mySubmission:
            submission === undefined
              ? null
              : {
                  id: submission.id,
                  version: submission.version,
                  late: submission.late,
                  status: submission.status,
                },
        };
      }),
      nextCursor: paged.nextCursor,
    };
  }

  async context(id: number): Promise<AssignmentContext> {
    const row = await this.prisma.assignment.findUnique(assignmentContextQuery(id));
    if (row === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    return row;
  }

  /** Chi tiết đề bài: sinh viên trong lớp, giảng viên dạy lớp, trưởng khoa cùng khoa. */
  async detail(actor: Actor, id: number): Promise<AssignmentDetail> {
    const assignment = await this.context(id);
    const enrolled =
      (await this.prisma.enrollment.findUnique(
        enrollmentOfQuery(assignment.courseId, actor.id),
      )) !== null;
    const decision = canViewAssignment(actor, {
      departmentId: assignment.course.departmentId,
      courseTeacherId: assignment.course.teacherId,
      enrolled,
    });
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    const group = await this.prisma.group.findFirst(myGroupOfAssignmentQuery(id, actor.id));
    return {
      id: assignment.id,
      code: assignment.code,
      title: assignment.title,
      kind: assignment.kind,
      dueAt: assignment.dueAt.toISOString(),
      rubric: assignment.rubric,
      course: {
        code: assignment.course.code,
        term: assignment.course.term,
        title: assignment.course.title,
      },
      myGroupId: group?.id ?? null,
      iAmLeader: group?.leaderId === actor.id,
    };
  }
}
