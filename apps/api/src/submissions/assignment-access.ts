import type { Actor, Decision } from '#src/access/permissions';

/**
 * Ai được xem một bài tập. Tách khỏi `can()` vì "xem đề bài" không phải hành động ghi:
 * sinh viên chỉ cần có tên trong lớp, giảng viên phải dạy lớp, trưởng khoa phải cùng khoa.
 * Lý do từ chối vẫn là các mã của `DenyReason` để client xử lý giống mọi chỗ khác.
 */

export type AssignmentAccessCtx = {
  departmentId: number;
  courseTeacherId: number;
  /** Sinh viên đang hỏi có trong lớp chưa (bỏ qua với giảng viên). */
  enrolled: boolean;
};

export function canViewAssignment(actor: Actor, ctx: AssignmentAccessCtx): Decision {
  if (actor.role === 'STUDENT') {
    return ctx.enrolled ? { ok: true } : { ok: false, reason: 'not_enrolled' };
  }
  if (actor.role === 'SENIOR_TEACHER') {
    return actor.departmentId !== null && actor.departmentId === ctx.departmentId
      ? { ok: true }
      : { ok: false, reason: 'not_in_department' };
  }
  if (actor.role === 'TEACHER') {
    return ctx.courseTeacherId === actor.id
      ? { ok: true }
      : { ok: false, reason: 'not_course_teacher' };
  }
  return { ok: false, reason: 'forbidden_role' };
}
