import { Injectable } from '@nestjs/common';
import type { Prisma } from '#src/generated/prisma/client';
import { PrismaService } from '#src/prisma.service';
import {
  auditActorsByIdsQuery,
  auditPageQuery,
  type AuditPageInput,
} from '#src/audit/audit-queries';

export type AuditRecord = {
  actorId: number;
  action: string;
  entityType: string;
  entityId?: number;
  departmentId?: number | null;
  meta?: Record<string, unknown>;
};

export type AuditRow = {
  id: bigint;
  actorId: number | null;
  action: string;
  entityType: string;
  entityId: number | null;
  departmentId: number | null;
  meta: Prisma.JsonValue;
  createdAt: Date;
};

/**
 * Ghi nhật ký trong CÙNG transaction với thay đổi nghiệp vụ: rollback thì không có dòng audit mồ côi.
 * Bảng audit_log chỉ thêm (trigger 0002_audit_guard chặn UPDATE/DELETE).
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(tx: Prisma.TransactionClient, rec: AuditRecord): Promise<void> {
    await tx.auditLog.create({
      data: {
        actorId: rec.actorId,
        action: rec.action,
        entityType: rec.entityType,
        entityId: rec.entityId,
        departmentId: rec.departmentId ?? null,
        meta: (rec.meta ?? {}) as Prisma.InputJsonValue,
      },
    });
  }

  /** Câu đọc nằm ở audit-queries.ts; service không tự viết where/orderBy. */
  async page(input: AuditPageInput): Promise<AuditRow[]> {
    return this.prisma.auditLog.findMany(auditPageQuery(input));
  }

  async actorNames(ids: number[]): Promise<Map<number, string>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await this.prisma.user.findMany(auditActorsByIdsQuery(ids));
    return new Map(rows.map((row) => [row.id, row.displayName]));
  }
}
