import type { Prisma } from '#src/generated/prisma/client';
import type { TaskStatusValue } from '#src/tasks/transitions';

/** Một nhóm 3–8 người hiếm khi quá vài chục task; trần này chặn một nhóm làm chậm cả máy chủ. */
export const TASKS_PER_GROUP_MAX = 200;

/** GET /groups/:id/tasks (T5), viết sẵn ở T1: theo trạng thái rồi id. Index tasks_group_id_status_id_idx. */
export function groupTasksQuery(groupId: number): Prisma.TaskFindManyArgs {
  return {
    where: { groupId },
    orderBy: [{ status: 'asc' }, { id: 'asc' }],
    take: TASKS_PER_GROUP_MAX,
  };
}

/** Cột trả về của một việc (trang nhóm T15 đọc đúng bộ này). */
export const TASK_COLUMNS = {
  id: true,
  groupId: true,
  title: true,
  description: true,
  assigneeId: true,
  status: true,
  size: true,
  sizeSetById: true,
  dueAt: true,
  version: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.TaskSelect;

/** Cùng câu đọc danh sách nhưng chỉ lấy cột cần; ca EXPLAIN dùng groupTasksQuery gốc. */
export function groupTasksListQuery(groupId: number): Prisma.TaskFindManyArgs {
  return { ...groupTasksQuery(groupId), select: TASK_COLUMNS };
}

/** Ngữ cảnh nhóm để áp can() và kiểm người nhận việc là thành viên. Khoá chính. */
export const GROUP_CONTEXT_SELECT = {
  id: true,
  leaderId: true,
  status: true,
  version: true,
  assignment: { select: { course: { select: { departmentId: true, teacherId: true } } } },
  members: { select: { userId: true } },
} satisfies Prisma.GroupSelect;

export type GroupContext = {
  id: number;
  leaderId: number | null;
  status: 'ACTIVE' | 'SUBMITTED' | 'GRADED' | 'ARCHIVED';
  version: number;
  assignment: { course: { departmentId: number; teacherId: number } };
  members: { userId: number }[];
};

/** Nhóm theo id. Khoá chính nên không cần ca EXPLAIN riêng. */
export function groupContextQuery(groupId: number): {
  where: { id: number };
  select: typeof GROUP_CONTEXT_SELECT;
} {
  return {
    where: { id: groupId },
    select: GROUP_CONTEXT_SELECT,
  } satisfies Prisma.GroupFindUniqueArgs;
}

export type TaskRow = {
  id: number;
  groupId: number;
  title: string;
  description: string;
  assigneeId: number | null;
  status: TaskStatusValue;
  size: number;
  sizeSetById: number | null;
  dueAt: Date | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
};

/** Một việc theo id (kiểm nhóm và trạng thái trước khi sửa). Khoá chính. */
export function taskByIdQuery(id: number): Prisma.TaskFindUniqueArgs {
  return { where: { id }, select: TASK_COLUMNS };
}
