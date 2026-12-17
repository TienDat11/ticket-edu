import type { Prisma } from '#src/generated/prisma/client';
import {
  myAssignmentsQuery,
  myCourseIdsQuery,
  myGroupsQuery,
  mySubmissionsQuery,
  type AssignmentPageInput,
} from '#src/assignments/assignment-queries';

/**
 * Câu đọc của module bài tập (T7). Bốn câu của GET /me/assignments nằm ở
 * assignments/assignment-queries.ts (viết sẵn ở T1); ở đây là các câu đọc MỘT dòng.
 * Đọc một dòng thì dùng findUnique/findFirst nên không cần ca EXPLAIN riêng.
 */

export { myAssignmentsQuery, myCourseIdsQuery, myGroupsQuery, mySubmissionsQuery };
export type { AssignmentPageInput };

/** Ngữ cảnh can() của một bài tập: khoa, giảng viên lớp, và sinh viên đã đăng ký chưa. */
export const ASSIGNMENT_CONTEXT_SELECT = {
  id: true,
  code: true,
  title: true,
  kind: true,
  dueAt: true,
  rubric: true,
  courseId: true,
  course: { select: { code: true, term: true, title: true, departmentId: true, teacherId: true } },
} satisfies Prisma.AssignmentSelect;

export type AssignmentContext = {
  id: number;
  code: string;
  title: string;
  kind: 'INDIVIDUAL' | 'GROUP';
  dueAt: Date;
  rubric: Prisma.JsonValue;
  courseId: number;
  course: {
    code: string;
    term: string;
    title: string;
    departmentId: number;
    teacherId: number;
  };
};

/** Một bài tập theo id. Khoá chính. */
export function assignmentContextQuery(id: number): {
  where: { id: number };
  select: typeof ASSIGNMENT_CONTEXT_SELECT;
} {
  return {
    where: { id },
    select: ASSIGNMENT_CONTEXT_SELECT,
  } satisfies Prisma.AssignmentFindUniqueArgs;
}

/** Sinh viên có trong lớp chưa. Khoá chính ghép enrollments_pkey. */
export function enrollmentOfQuery(
  courseId: number,
  userId: number,
): Prisma.EnrollmentFindUniqueArgs {
  return { where: { courseId_userId: { courseId, userId } }, select: { userId: true } };
}

/** Nhóm của sinh viên trong một bài nhóm (mỗi sinh viên một nhóm một bài). Index group_members_user_id_idx. */
export function myGroupOfAssignmentQuery(
  assignmentId: number,
  userId: number,
): Prisma.GroupFindFirstArgs {
  return {
    where: { assignmentId, members: { some: { userId } } },
    orderBy: { id: 'desc' },
    select: { id: true, leaderId: true, status: true, version: true },
  };
}
