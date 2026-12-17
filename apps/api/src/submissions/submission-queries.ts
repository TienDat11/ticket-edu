import type { KeysetCursor } from '#src/common/keyset';
import type { Prisma } from '#src/generated/prisma/client';

/**
 * Câu đọc danh sách bài nộp cho giảng viên (GET /assignments/:id/submissions), viết sẵn ở T1.
 * Nộp sớm trước, phân trang keyset theo (submittedAt, id). Index submissions_assignment_id_submitted_at_id_idx.
 */

export type SubmissionPageInput = { limit: number; cursor?: KeysetCursor }; // cursor.at = submittedAt

export function assignmentSubmissionsQuery(
  assignmentId: number,
  page: SubmissionPageInput,
): Prisma.SubmissionFindManyArgs {
  const conditions: Prisma.SubmissionWhereInput[] = [{ assignmentId }];
  if (page.cursor !== undefined) {
    const { at, id } = page.cursor;
    conditions.push({ OR: [{ submittedAt: { gt: at } }, { submittedAt: at, id: { gt: id } }] });
  }
  return {
    where: { AND: conditions },
    orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
    take: page.limit + 1,
  };
}

/** Cột một bài nộp (trang nộp bài của sinh viên và trang chấm của giảng viên dùng chung). */
export const SUBMISSION_COLUMNS = {
  id: true,
  assignmentId: true,
  studentId: true,
  groupId: true,
  text: true,
  textChars: true,
  contentHash: true,
  late: true,
  status: true,
  version: true,
  submittedAt: true,
} satisfies Prisma.SubmissionSelect;

export type SubmissionRow = {
  id: number;
  assignmentId: number;
  studentId: number | null;
  groupId: number | null;
  text: string;
  textChars: number;
  contentHash: string;
  late: boolean;
  status: 'SUBMITTED' | 'GRADED' | 'ARCHIVED';
  version: number;
  submittedAt: Date;
};

/** Bài nộp cá nhân của một sinh viên trong một bài tập. Index submissions_assignment_id_student_id_key. */
export function individualSubmissionQuery(
  assignmentId: number,
  studentId: number,
): Prisma.SubmissionFindFirstArgs {
  return {
    where: { assignmentId, studentId },
    select: SUBMISSION_COLUMNS,
    orderBy: { id: 'desc' },
  };
}

/** Bài nộp của một nhóm (mỗi nhóm một bài, groupId là duy nhất). Index submissions_group_id_key. */
export function groupSubmissionQuery(groupId: number): Prisma.SubmissionFindFirstArgs {
  return { where: { groupId }, select: SUBMISSION_COLUMNS };
}

/** Một bài nộp theo id. Khoá chính. */
export function submissionByIdQuery(id: number): Prisma.SubmissionFindUniqueArgs {
  return { where: { id }, select: SUBMISSION_COLUMNS };
}

/** Thành viên nhóm theo userId tăng dần: thứ tự này quyết định bí danh SV1..n khi chấm. */
export function groupMembersOrderedQuery(groupId: number): Prisma.GroupMemberFindManyArgs {
  return { where: { groupId }, select: { userId: true }, orderBy: { userId: 'asc' } };
}

/** Việc của nhóm để dựng báo cáo đóng góp. Index tasks_group_id_status_id_idx. */
export function tasksOfGroupQuery(groupId: number): Prisma.TaskFindManyArgs {
  return {
    where: { groupId },
    select: { id: true, assigneeId: true, status: true, size: true, sizeSetById: true },
    orderBy: { id: 'asc' },
  };
}

/** Minh chứng của nhóm kèm xác nhận chéo, để dựng báo cáo đóng góp. Index evidence_group_id_created_at_id_idx. */
const EVIDENCE_OF_GROUP_SELECT = {
  id: true,
  taskId: true,
  authorId: true,
  kind: true,
  textChars: true,
  createdAt: true,
  attendeeIds: true,
  acks: { select: { userId: true, verdict: true } },
} satisfies Prisma.EvidenceSelect;

export function evidenceOfGroupQuery(groupId: number): {
  where: { groupId: number };
  select: typeof EVIDENCE_OF_GROUP_SELECT;
  orderBy: Prisma.EvidenceOrderByWithRelationInput;
} {
  return {
    where: { groupId },
    select: EVIDENCE_OF_GROUP_SELECT,
    orderBy: { id: 'asc' },
  } satisfies Prisma.EvidenceFindManyArgs;
}

/** Đánh giá đồng đội của nhóm (Đợt 2 mới dùng; T7 truyền mảng rỗng). */
export function peerRatingsOfGroupQuery(groupId: number): Prisma.PeerRatingFindManyArgs {
  return {
    where: { groupId },
    select: { raterId: true, rateeId: true, score: true },
    orderBy: { rateeId: 'asc' },
  };
}

/** Tên sinh viên cho danh sách bài nộp của giảng viên (gom theo id, tránh N+1). Index users_pkey. */
export function usersByIdsForSubmissionsQuery(ids: number[]): Prisma.UserFindManyArgs {
  return {
    where: { id: { in: ids } },
    select: { id: true, displayName: true },
    orderBy: { id: 'asc' },
    take: 200,
  };
}

/** Tên nhóm cho danh sách bài nộp của giảng viên (gom theo id, tránh N+1). Index groups_pkey. */
export function groupsByIdsForSubmissionsQuery(ids: number[]): Prisma.GroupFindManyArgs {
  return {
    where: { id: { in: ids } },
    select: { id: true, name: true },
    orderBy: { id: 'asc' },
    take: 200,
  };
}
