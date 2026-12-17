import { Injectable } from '@nestjs/common';
import type { Prisma } from '#src/generated/prisma/client';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { PrismaService } from '#src/prisma.service';
import {
  assignmentByCodeQuery,
  assignmentsOfCoursesQuery,
  courseByCodeTermQuery,
  departmentCoursesQuery,
  taughtCoursesQuery,
} from '#src/courses/course-queries';
import type { Actor } from '#src/access/permissions';
import { isTeacher } from '#src/access/permissions';
import { AuditService } from '#src/audit/audit.service';

export type CourseRow = {
  id: number;
  code: string;
  term: string;
  title: string;
  departmentId: number;
  teacherId: number;
};

export type AssignmentInput = {
  code: string;
  title: string;
  kind: 'INDIVIDUAL' | 'GROUP';
  dueAt: Date;
  rubric: unknown;
};

export type AssignmentRow = {
  id: number;
  code: string;
  title: string;
  kind: 'INDIVIDUAL' | 'GROUP';
  dueAt: Date;
};

export type MyCourse = {
  code: string;
  term: string;
  title: string;
  assignments: {
    id: number;
    code: string;
    title: string;
    kind: 'INDIVIDUAL' | 'GROUP';
    dueAt: string;
    toGrade: number;
  }[];
};

/** Học phần, bài tập và danh sách lớp của giảng viên (T4). */
@Injectable()
export class CoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async findCourse(code: string, term: string): Promise<CourseRow> {
    const rows = await this.prisma.course.findMany(courseByCodeTermQuery(code, term));
    const course = rows.at(0);
    if (course === undefined) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    return course;
  }

  async findAssignment(courseId: number, code: string): Promise<AssignmentRow> {
    const rows = await this.prisma.assignment.findMany(assignmentByCodeQuery(courseId, code));
    const assignment = rows.at(0);
    if (assignment === undefined) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    return assignment;
  }

  async createAssignment(
    actor: Actor,
    courseId: number,
    input: AssignmentInput,
  ): Promise<{ id: number; code: string }> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.assignment.create({
        data: {
          courseId,
          code: input.code,
          title: input.title,
          kind: input.kind,
          dueAt: input.dueAt,
          rubric: input.rubric as Prisma.InputJsonValue,
        },
        select: { id: true, code: true },
      });
      await this.audit.record(tx, {
        actorId: actor.id,
        action: 'assignment.created',
        entityType: 'assignment',
        entityId: created.id,
        departmentId: actor.departmentId,
        meta: { code: created.code, kind: input.kind },
      });
      return created;
    });
  }

  /** Lớp giảng viên dạy hoặc mọi lớp của khoa (trưởng khoa), kèm bài tập và số bài chờ chấm. */
  async taughtCoursesFor(actor: Actor): Promise<MyCourse[]> {
    if (!isTeacher(actor)) {
      throw new AppError('forbidden_role');
    }

    let courses: CourseRow[];
    if (actor.role === 'SENIOR_TEACHER') {
      courses =
        actor.departmentId === null
          ? []
          : await this.prisma.course.findMany(departmentCoursesQuery(actor.departmentId));
    } else {
      courses = await this.prisma.course.findMany(taughtCoursesQuery(actor.id));
    }
    if (courses.length === 0) {
      return [];
    }

    // Hai câu cố định: lớp + bài tập kèm số bài chờ chấm. Không truy vấn theo từng lớp.
    const assignments = await this.prisma.assignment.findMany(
      assignmentsOfCoursesQuery(courses.map((course) => course.id)),
    );
    const byCourse = new Map<number, MyCourse['assignments']>();
    for (const item of assignments) {
      const list = byCourse.get(item.courseId) ?? [];
      list.push({
        id: item.id,
        code: item.code,
        title: item.title,
        kind: item.kind,
        dueAt: item.dueAt.toISOString(),
        toGrade: item._count.submissions,
      });
      byCourse.set(item.courseId, list);
    }

    return courses.map((course) => ({
      code: course.code,
      term: course.term,
      title: course.title,
      assignments: byCourse.get(course.id) ?? [],
    }));
  }
}
