import type { Prisma } from '#src/generated/prisma/client';

/**
 * Các câu đọc của kho bài (T11). Service/controller chỉ gọi builder ở đây,
 * không tự viết where/orderBy tại chỗ (luật lint NO_INLINE_LIST_QUERY).
 */

/** Bài nộp kèm học phần/lớp và toàn bộ lá phiếu đồng ý. */
export const ARCHIVE_SUBMISSION_INCLUDE = {
  assignment: { include: { course: true } },
  consents: true,
} satisfies Prisma.SubmissionInclude;

export type ArchiveSubmission = Prisma.SubmissionGetPayload<{
  include: typeof ARCHIVE_SUBMISSION_INCLUDE;
}>;

/** Một bài nộp theo id, kèm học phần/lớp và lá phiếu đồng ý. */
export function archiveSubmissionQuery(id: number): {
  where: { id: number };
  include: typeof ARCHIVE_SUBMISSION_INCLUDE;
} {
  return {
    where: { id },
    include: ARCHIVE_SUBMISSION_INCLUDE,
  } satisfies Prisma.SubmissionFindUniqueArgs;
}

/** Nhóm của bài nộp kèm danh sách thành viên (Submission không có quan hệ group ngược). */
export const ARCHIVE_GROUP_INCLUDE = { members: true } satisfies Prisma.GroupInclude;

export type ArchiveGroup = Prisma.GroupGetPayload<{ include: typeof ARCHIVE_GROUP_INCLUDE }>;

/** Một nhóm theo id, kèm thành viên. */
export function archiveGroupQuery(id: number): {
  where: { id: number };
  include: typeof ARCHIVE_GROUP_INCLUDE;
} {
  return {
    where: { id },
    include: ARCHIVE_GROUP_INCLUDE,
  } satisfies Prisma.GroupFindUniqueArgs;
}

/** Thông tin các tác giả theo danh sách id (User không có quan hệ ngược từ GroupMember). */
export function usersByIdsQuery(ids: number[]): Prisma.UserFindManyArgs {
  return { where: { id: { in: ids } } };
}

/** Bài đang nằm trong kho (chưa gỡ) của một bài nộp. */
export function activeArchiveEntryQuery(submissionId: number): Prisma.ArchiveEntryFindFirstArgs {
  return { where: { submissionId, unpublishedAt: null } };
}

/** Dòng kho mới nhất của một bài nộp (kể cả đã gỡ) — dùng cho trang trạng thái đồng ý. */
export function latestArchiveEntryQuery(submissionId: number): Prisma.ArchiveEntryFindFirstArgs {
  return { where: { submissionId }, orderBy: { id: 'desc' } };
}

export function archiveEntryByIdQuery(id: number): Prisma.ArchiveEntryFindUniqueArgs {
  return { where: { id } };
}

/** Danh sách kho cho trang liệt kê: chỉ bài đang ở kho, mới công bố trước. */
export function archiveListQuery(
  departmentId: number | undefined,
  limit: number,
): Prisma.ArchiveEntryFindManyArgs {
  return {
    where: {
      unpublishedAt: null,
      ...(departmentId === undefined ? {} : { departmentId }),
    },
    orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
    take: limit,
  };
}
