import type { Prisma } from '#src/generated/prisma/client';

/** Hình dạng một nhóm mà GroupService.view đọc (kèm lớp của bài tập để áp can()). */
export type GroupRow = {
  id: number;
  assignmentId: number;
  name: string;
  topic: string;
  status: 'ACTIVE' | 'SUBMITTED' | 'GRADED' | 'ARCHIVED';
  version: number;
  leaderId: number | null;
  assignment: { course: { departmentId: number; teacherId: number } };
  members: { userId: number }[];
};

/**
 * Câu đọc/ghi của module nhóm (T4). Service chỉ gọi builder ở đây.
 * Ghi chú cạnh mỗi hàm là index nó phải dùng.
 */

/** Những người đã đăng ký một lớp. Index enrollments_course_id_user_id_idx (khoá chính). */
export function enrollmentsOfCourseQuery(courseId: number): Prisma.EnrollmentFindManyArgs {
  return { where: { courseId }, select: { userId: true } };
}

/** Người dùng theo danh sách email (tạo nhóm). Index users_email_key. */
export function usersByEmailQuery(emails: string[]): Prisma.UserFindManyArgs {
  return {
    where: { email: { in: emails } },
    select: { id: true, email: true, displayName: true, role: true },
  };
}

/** Người dùng theo id (hiển thị thành viên nhóm). Index users_pkey. */
export function usersByIdQuery(ids: number[]): Prisma.UserFindManyArgs {
  return { where: { id: { in: ids } }, select: { id: true, displayName: true, email: true } };
}
