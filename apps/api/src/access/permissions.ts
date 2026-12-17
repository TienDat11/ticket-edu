import type { DenyReason } from '#src/common/error-codes';

// Một chỗ duy nhất quyết định ai được làm gì. Hàm thuần: không Nest, không Prisma, không DB.
// Mỗi hành động là MỘT hàm nhỏ trong RULES; thứ tự kiểm trong hàm là thứ tự bảng luật của plan,
// và hàm trả lý do từ chối ĐẦU TIÊN gặp. Bảng tra thay cho switch dài để không vượt hạn complexity.

export const ROLES = ['STUDENT', 'TEACHER', 'SENIOR_TEACHER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const ACTIONS = [
  'course.create',
  'course.manage',
  'task.create',
  'task.update',
  'evidence.create',
  'evidence.ack',
  'peer.review',
  'contribution.view',
  'submission.create',
  'submission.view',
  'assessment.run',
  'assessment.view',
  'grade.finalize',
  'archive.publish',
  'archive.unpublish',
  'archive.search',
  'audit.view',
  'user.manage',
] as const;
export type Action = (typeof ACTIONS)[number];

export type Actor = { id: number; role: Role; departmentId: number | null };

export type Ctx = {
  departmentId?: number | null;
  courseTeacherId?: number;
  enrolled?: boolean;
  assignmentKind?: 'INDIVIDUAL' | 'GROUP';
  groupMemberIds?: number[];
  groupLeaderId?: number | null;
  ownerId?: number | null;
  groupStatus?: 'ACTIVE' | 'SUBMITTED' | 'GRADED' | 'ARCHIVED';
  graded?: boolean;
  allConsented?: boolean;
};

export type Decision = { ok: true } | { ok: false; reason: DenyReason };

const OK: Decision = { ok: true };

function no(reason: DenyReason): Decision {
  return { ok: false, reason };
}

function sameDepartment(actor: Actor, ctx: Ctx): boolean {
  return actor.departmentId !== null && ctx.departmentId === actor.departmentId;
}

function teachesCourse(actor: Actor, ctx: Ctx): boolean {
  return ctx.courseTeacherId !== undefined && ctx.courseTeacherId === actor.id;
}

function isMember(actor: Actor, ctx: Ctx): boolean {
  return ctx.groupMemberIds?.includes(actor.id) ?? false;
}

function isLeader(actor: Actor, ctx: Ctx): boolean {
  return ctx.groupLeaderId === actor.id;
}

// Nhóm đã nộp/chấm/lưu trữ thì khoá sửa việc và minh chứng.
function isLocked(ctx: Ctx): boolean {
  return (
    ctx.groupStatus === 'SUBMITTED' ||
    ctx.groupStatus === 'GRADED' ||
    ctx.groupStatus === 'ARCHIVED'
  );
}

function isTeacherRole(actor: Actor): boolean {
  return actor.role === 'TEACHER' || actor.role === 'SENIOR_TEACHER';
}

/** Giảng viên phải dạy đúng lớp; vai trò khác bị từ chối vì vai trò. */
function teacherOfCourse(actor: Actor, ctx: Ctx): Decision {
  if (!isTeacherRole(actor)) {
    return no('forbidden_role');
  }
  return teachesCourse(actor, ctx) ? OK : no('not_course_teacher');
}

function courseCreate(actor: Actor, ctx: Ctx): Decision {
  if (!isTeacherRole(actor)) {
    return no('forbidden_role');
  }
  return sameDepartment(actor, ctx) ? OK : no('not_in_department');
}

function courseManage(actor: Actor, ctx: Ctx): Decision {
  if (actor.role === 'SENIOR_TEACHER') {
    return sameDepartment(actor, ctx) ? OK : no('not_in_department');
  }
  if (actor.role === 'TEACHER') {
    return teachesCourse(actor, ctx) ? OK : no('not_course_teacher');
  }
  return no('forbidden_role');
}

function taskCreate(actor: Actor, ctx: Ctx): Decision {
  if (isTeacherRole(actor)) {
    if (!teachesCourse(actor, ctx)) {
      return no('not_course_teacher');
    }
    return isLocked(ctx) ? no('group_locked') : OK;
  }
  if (actor.role !== 'STUDENT') {
    return no('forbidden_role');
  }
  if (!isLeader(actor, ctx)) {
    return no('not_group_leader');
  }
  return isLocked(ctx) ? no('group_locked') : OK;
}

function taskUpdate(actor: Actor, ctx: Ctx): Decision {
  if (isTeacherRole(actor)) {
    if (!teachesCourse(actor, ctx)) {
      return no('not_course_teacher');
    }
    return isLocked(ctx) ? no('group_locked') : OK;
  }
  if (actor.role !== 'STUDENT') {
    return no('forbidden_role');
  }
  if (!isMember(actor, ctx)) {
    return no('not_group_member');
  }
  if (ctx.ownerId !== actor.id && !isLeader(actor, ctx)) {
    return no('not_task_owner');
  }
  return isLocked(ctx) ? no('group_locked') : OK;
}

function evidenceCreate(actor: Actor, ctx: Ctx): Decision {
  if (actor.role !== 'STUDENT') {
    return no('forbidden_role');
  }
  if (!isMember(actor, ctx)) {
    return no('not_group_member');
  }
  return isLocked(ctx) ? no('group_locked') : OK;
}

function evidenceAck(actor: Actor, ctx: Ctx): Decision {
  if (actor.role !== 'STUDENT') {
    return no('forbidden_role');
  }
  if (!isMember(actor, ctx)) {
    return no('not_group_member');
  }
  if (ctx.ownerId === actor.id) {
    return no('own_evidence');
  }
  return isLocked(ctx) ? no('group_locked') : OK;
}

function peerReview(actor: Actor, ctx: Ctx): Decision {
  if (actor.role !== 'STUDENT') {
    return no('forbidden_role');
  }
  if (!isMember(actor, ctx)) {
    return no('not_group_member');
  }
  if (
    ctx.ownerId !== undefined &&
    ctx.ownerId !== null &&
    !(ctx.groupMemberIds ?? []).includes(ctx.ownerId)
  ) {
    return no('not_group_member');
  }
  if (ctx.groupStatus === 'GRADED' || ctx.groupStatus === 'ARCHIVED') {
    return no('group_locked');
  }
  return OK;
}

function contributionView(actor: Actor, ctx: Ctx): Decision {
  if (actor.role === 'STUDENT') {
    return isMember(actor, ctx) ? OK : no('not_group_member');
  }
  if (actor.role === 'SENIOR_TEACHER') {
    return sameDepartment(actor, ctx) ? OK : no('not_in_department');
  }
  return teacherOfCourse(actor, ctx);
}

function submissionCreate(actor: Actor, ctx: Ctx): Decision {
  if (actor.role !== 'STUDENT') {
    return no('forbidden_role');
  }
  if (ctx.assignmentKind === 'GROUP') {
    if (!isMember(actor, ctx)) {
      return no('not_group_member');
    }
    if (!isLeader(actor, ctx)) {
      return no('not_group_leader');
    }
    return isLocked(ctx) ? no('group_locked') : OK;
  }
  if (ctx.assignmentKind === 'INDIVIDUAL') {
    return ctx.enrolled === true ? OK : no('not_enrolled');
  }
  // Thiếu assignmentKind thì không đoán: chặn như chưa đăng ký.
  return no('not_enrolled');
}

function submissionView(actor: Actor, ctx: Ctx): Decision {
  if (actor.role === 'STUDENT') {
    if (ctx.assignmentKind === 'GROUP') {
      return isMember(actor, ctx) ? OK : no('not_group_member');
    }
    return ctx.ownerId === actor.id ? OK : no('not_submission_owner');
  }
  if (actor.role === 'SENIOR_TEACHER') {
    return sameDepartment(actor, ctx) ? OK : no('not_in_department');
  }
  return teacherOfCourse(actor, ctx);
}

function assessmentView(actor: Actor, ctx: Ctx): Decision {
  if (actor.role === 'SENIOR_TEACHER') {
    return sameDepartment(actor, ctx) ? OK : no('not_in_department');
  }
  return teacherOfCourse(actor, ctx);
}

function archivePublish(actor: Actor, ctx: Ctx): Decision {
  if (!isTeacherRole(actor)) {
    return no('forbidden_role');
  }
  if (!teachesCourse(actor, ctx)) {
    return no('not_course_teacher');
  }
  if (ctx.graded !== true) {
    return no('not_graded');
  }
  return ctx.allConsented === true ? OK : no('consent_missing');
}

function archiveUnpublish(actor: Actor, ctx: Ctx): Decision {
  if (actor.role === 'ADMIN') {
    return OK;
  }
  if (actor.role === 'SENIOR_TEACHER') {
    return sameDepartment(actor, ctx) ? OK : no('not_in_department');
  }
  return no('forbidden_role');
}

function archiveSearch(actor: Actor): Decision {
  return isTeacherRole(actor) ? OK : no('forbidden_role');
}

function auditView(actor: Actor, ctx: Ctx): Decision {
  if (actor.role === 'ADMIN') {
    return OK;
  }
  if (actor.role === 'SENIOR_TEACHER') {
    return sameDepartment(actor, ctx) ? OK : no('not_in_department');
  }
  return no('forbidden_role');
}

function userManage(actor: Actor): Decision {
  return actor.role === 'ADMIN' ? OK : no('forbidden_role');
}

const RULES: Readonly<Record<Action, (actor: Actor, ctx: Ctx) => Decision>> = {
  'course.create': courseCreate,
  'course.manage': courseManage,
  'task.create': taskCreate,
  'task.update': taskUpdate,
  'evidence.create': evidenceCreate,
  'evidence.ack': evidenceAck,
  'peer.review': peerReview,
  'contribution.view': contributionView,
  'submission.create': submissionCreate,
  'submission.view': submissionView,
  'assessment.run': teacherOfCourse,
  'assessment.view': assessmentView,
  'grade.finalize': teacherOfCourse,
  'archive.publish': archivePublish,
  'archive.unpublish': archiveUnpublish,
  'archive.search': archiveSearch,
  'audit.view': auditView,
  'user.manage': userManage,
};

export function can(actor: Actor, action: Action, ctx: Ctx = {}): Decision {
  return RULES[action](actor, ctx);
}

// Kho bài chỉ tìm trong khoa của chính người tìm; vai trò khác không có phạm vi.
export function searchScope(actor: Actor): number[] {
  if (!isTeacherRole(actor)) {
    return [];
  }
  return actor.departmentId === null ? [] : [actor.departmentId];
}

/** Vai trò giảng viên (TEACHER hoặc SENIOR_TEACHER) — dùng ở tầng service khi cần lọc theo vai trò. */
export function isTeacher(actor: Actor): boolean {
  return isTeacherRole(actor);
}
