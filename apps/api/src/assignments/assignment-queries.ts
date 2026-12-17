import type { KeysetCursor } from '#src/common/keyset';
import type { Prisma } from '#src/generated/prisma/client';

/**
 * Câu đọc của GET /me/assignments, viết sẵn ở T1. Service (T7) chỉ gọi các hàm này rồi ghép kết quả
 * trong bộ nhớ: số câu SQL cố định (4 câu), không lặp truy vấn theo từng bài.
 * Ghi chú cạnh mỗi hàm là index nó phải dùng; test/e2e/sql-plan.e2e-spec.ts kiểm bằng EXPLAIN.
 */

export type AssignmentPageInput = { limit: number; cursor?: KeysetCursor }; // cursor.at = dueAt

const DUE_SOONEST_FIRST: Prisma.AssignmentOrderByWithRelationInput[] = [
  { dueAt: 'asc' },
  { id: 'asc' },
];

/** Sau con trỏ: (dueAt, id) lớn hơn dòng cuối trang trước. Không dùng OFFSET. */
function afterDueCursor(cursor: KeysetCursor): Prisma.AssignmentWhereInput {
  return {
    OR: [{ dueAt: { gt: cursor.at } }, { dueAt: cursor.at, id: { gt: cursor.id } }],
  };
}

/** Câu 1: lớp sinh viên đã đăng ký. Index enrollments_user_id_idx. */
export function myCourseIdsQuery(userId: number): Prisma.EnrollmentFindManyArgs {
  return { where: { userId }, select: { courseId: true } };
}

/** Câu 2: nhóm của sinh viên kèm bài tập của nhóm. Index group_members_user_id_idx. */
export function myGroupsQuery(userId: number): Prisma.GroupFindManyArgs {
  return { where: { members: { some: { userId } } }, select: { id: true, assignmentId: true } };
}

/**
 * Câu 3: một trang bài tập của các lớp đó, hạn gần trước. Lấy dư 1 dòng để pageOf biết còn trang sau.
 * Index assignments_course_id_code_key (mỗi lớp vài chục bài nên Postgres sắp phần lọc được rất rẻ).
 */
const MY_ASSIGNMENTS_SELECT = {
  id: true,
  code: true,
  title: true,
  kind: true,
  dueAt: true,
  courseId: true,
  // Mã và tên lớp để trang "Bài của tôi" hiện được mà không cần câu thứ năm.
  course: { select: { code: true, term: true, title: true } },
} satisfies Prisma.AssignmentSelect;

export function myAssignmentsQuery(
  courseIds: readonly number[],
  page: AssignmentPageInput,
): {
  where: { AND: Prisma.AssignmentWhereInput[] };
  orderBy: Prisma.AssignmentOrderByWithRelationInput[];
  take: number;
  select: typeof MY_ASSIGNMENTS_SELECT;
} {
  const conditions: Prisma.AssignmentWhereInput[] = [{ courseId: { in: [...courseIds] } }];
  if (page.cursor !== undefined) {
    conditions.push(afterDueCursor(page.cursor));
  }
  return {
    where: { AND: conditions },
    orderBy: DUE_SOONEST_FIRST,
    take: page.limit + 1,
    select: MY_ASSIGNMENTS_SELECT,
  } satisfies Prisma.AssignmentFindManyArgs;
}

/**
 * Câu 4: bài nộp của mình (bài cá nhân) hoặc của nhóm mình (bài nhóm) trong trang bài tập đó.
 * Index submissions_assignment_id_student_id_key và submissions_group_id_key.
 */
export function mySubmissionsQuery(
  userId: number,
  assignmentIds: readonly number[],
  groupIds: readonly number[],
): Prisma.SubmissionFindManyArgs {
  return {
    where: {
      assignmentId: { in: [...assignmentIds] },
      OR: [{ studentId: userId }, { groupId: { in: [...groupIds] } }],
    },
    select: { id: true, assignmentId: true, version: true, late: true, status: true },
  };
}
