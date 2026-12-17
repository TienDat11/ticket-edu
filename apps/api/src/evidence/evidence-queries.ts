import type { Prisma } from '#src/generated/prisma/client';

/** Trần số minh chứng trả về một lần; nhóm có nhiều hơn thì trang nhóm hiện "Xem thêm" ở Đợt 2. */
export const EVIDENCE_PER_GROUP_MAX = 200;

/** GET /groups/:id/evidence (T6), viết sẵn ở T1: mới trước. Index evidence_group_id_created_at_id_idx. */
export function groupEvidenceQuery(groupId: number): {
  where: { groupId: number };
  orderBy: Prisma.EvidenceOrderByWithRelationInput[];
  take: number;
} {
  return {
    where: { groupId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: EVIDENCE_PER_GROUP_MAX,
  } satisfies Prisma.EvidenceFindManyArgs;
}

/**
 * Cùng câu đọc trên nhưng chỉ lấy cột trang nhóm cần (kèm các lần xác nhận chéo).
 * Tách khỏi groupEvidenceQuery để ca EXPLAIN ở sql-plan.e2e-spec.ts giữ nguyên câu gốc.
 */
const GROUP_EVIDENCE_LIST_SELECT = {
  id: true,
  kind: true,
  body: true,
  textChars: true,
  taskId: true,
  authorId: true,
  attendeeIds: true,
  createdAt: true,
  acks: { select: { userId: true, verdict: true, note: true } },
} satisfies Prisma.EvidenceSelect;

export function groupEvidenceListQuery(groupId: number): {
  where: { groupId: number };
  orderBy: Prisma.EvidenceOrderByWithRelationInput[];
  take: number;
  select: typeof GROUP_EVIDENCE_LIST_SELECT;
} {
  return {
    ...groupEvidenceQuery(groupId),
    select: GROUP_EVIDENCE_LIST_SELECT,
  } satisfies Prisma.EvidenceFindManyArgs;
}

/** Một minh chứng theo id khi cần kiểm quyền trước khi xác nhận. Khoá chính. */
export function evidenceByIdQuery(id: number): Prisma.EvidenceFindManyArgs {
  return { where: { id }, select: { id: true, groupId: true, authorId: true }, take: 1 };
}

/** Minh chứng trùng (groupId + contentHash) để trả `details.existingId`. Index unique sẵn có. */
export function evidenceByHashQuery(
  groupId: number,
  contentHash: string,
): Prisma.EvidenceFindManyArgs {
  return { where: { groupId, contentHash }, select: { id: true, authorId: true }, take: 1 };
}

/** Việc trong nhóm, để kiểm taskId thuộc đúng nhóm trước khi gắn minh chứng. Index tasks_pkey. */
export function taskInGroupQuery(groupId: number, taskId: number): Prisma.TaskFindManyArgs {
  return { where: { id: taskId, groupId }, select: { id: true }, take: 1 };
}

/** Danh sách thành viên nhóm (kiểm attendeeIds của buổi họp). Index group_members_pkey. */
export function groupMemberIdsQuery(groupId: number): Prisma.GroupMemberFindManyArgs {
  return { where: { groupId }, select: { userId: true } };
}
