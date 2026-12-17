import type { Prisma } from '#src/generated/prisma/client';

/**
 * GET /audit (T4), viết sẵn ở T1: mới trước theo id (bảng chỉ thêm nên id tăng theo thời gian).
 * Trưởng khoa (có departmentId) → audit_log_department_id_id_idx; quản trị (không lọc) → audit_log_pkey.
 * Con trỏ là id của dòng cuối trang trước (decodeIdCursor / pageById ở common/keyset.ts).
 */
export type AuditPageInput = { departmentId?: number; limit: number; beforeId?: bigint };

export function auditPageQuery(input: AuditPageInput): Prisma.AuditLogFindManyArgs {
  const conditions: Prisma.AuditLogWhereInput[] = [];
  if (input.departmentId !== undefined) {
    conditions.push({ departmentId: input.departmentId });
  }
  if (input.beforeId !== undefined) {
    conditions.push({ id: { lt: input.beforeId } });
  }
  return { where: { AND: conditions }, orderBy: { id: 'desc' }, take: input.limit + 1 };
}

/** Tên người thao tác cho một trang nhật ký (gom theo id). Index users_pkey. */
export function auditActorsByIdsQuery(ids: number[]): Prisma.UserFindManyArgs {
  return {
    where: { id: { in: ids } },
    select: { id: true, displayName: true },
    orderBy: { id: 'asc' },
    take: 200,
  };
}
