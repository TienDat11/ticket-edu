import type { Prisma } from '#src/generated/prisma/client';

/**
 * Câu đọc của module học phần (T4). Mọi findMany nằm ở đây, service chỉ gọi builder.
 * Ghi chú cạnh mỗi hàm là index nó phải dùng.
 */

/** Cột dùng chung cho danh sách lớp (đủ để áp can() mà không phải đọc lại). */
const COURSE_COLUMNS = {
  id: true,
  code: true,
  term: true,
  title: true,
  departmentId: true,
  teacherId: true,
} satisfies Prisma.CourseSelect;

/** Lớp giảng viên dạy. Index courses_teacher_id_idx. */
export function taughtCoursesQuery(teacherId: number): Prisma.CourseFindManyArgs {
  return {
    where: { teacherId },
    select: COURSE_COLUMNS,
    orderBy: [{ code: 'asc' }, { term: 'asc' }],
  };
}

/** Mọi lớp của một khoa (trưởng khoa). Index courses_department_id_idx. */
export function departmentCoursesQuery(departmentId: number): Prisma.CourseFindManyArgs {
  return {
    where: { departmentId },
    select: COURSE_COLUMNS,
    orderBy: [{ code: 'asc' }, { term: 'asc' }],
  };
}

/** Bài tập của một tập lớp, kèm số bài nộp đang chờ chấm. Index assignments_course_id_code_key. */
const ASSIGNMENTS_OF_COURSES_SELECT = {
  id: true,
  courseId: true,
  code: true,
  title: true,
  kind: true,
  dueAt: true,
  _count: { select: { submissions: { where: { status: 'SUBMITTED' } } } },
} satisfies Prisma.AssignmentSelect;

export function assignmentsOfCoursesQuery(courseIds: number[]): {
  where: Prisma.AssignmentWhereInput;
  select: typeof ASSIGNMENTS_OF_COURSES_SELECT;
  orderBy: Prisma.AssignmentOrderByWithRelationInput[];
} {
  return {
    where: { courseId: { in: courseIds } },
    select: ASSIGNMENTS_OF_COURSES_SELECT,
    orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
  } satisfies Prisma.AssignmentFindManyArgs;
}

/** Một lớp theo (code, term). Index courses_code_term_key — dùng take 1 nên trả findMany. */
export function courseByCodeTermQuery(code: string, term: string): Prisma.CourseFindManyArgs {
  return { where: { code, term }, select: COURSE_COLUMNS, take: 1 };
}

/** Một bài tập theo (courseId, code). Index assignments_course_id_code_key. */
export function assignmentByCodeQuery(
  courseId: number,
  code: string,
): Prisma.AssignmentFindManyArgs {
  return {
    where: { courseId, code },
    select: { id: true, code: true, title: true, kind: true, dueAt: true },
    take: 1,
  };
}
