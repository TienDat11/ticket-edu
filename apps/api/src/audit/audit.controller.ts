import { Controller, Get, Query } from '@nestjs/common';
import { can } from '#src/access/permissions';
import type { Actor } from '#src/access/permissions';
import { ActorDecorator } from '#src/common/actor.decorator';
import { AppError } from '#src/common/app-error';
import { decodeIdCursor, ListQuerySchema, pageById, type Page } from '#src/common/keyset';
import { AuditService } from '#src/audit/audit.service';

export type AuditRowOut = {
  id: string;
  actorId: number | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: number | null;
  departmentId: number | null;
  meta: unknown;
  createdAt: string;
};

/**
 * Nhật ký: quản trị thấy tất cả, trưởng khoa chỉ thấy khoa mình, vai trò khác 403.
 * Con trỏ là id dạng chuỗi thập phân (BigInt không có trong JSON).
 */
@Controller()
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get('audit')
  async list(@ActorDecorator() actor: Actor, @Query() query: unknown): Promise<Page<AuditRowOut>> {
    const { limit, cursor } = ListQuerySchema.parse(query);
    const decision = can(actor, 'audit.view', { departmentId: actor.departmentId });
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }

    // Quản trị không lọc; trưởng khoa luôn lọc theo khoa của mình (can() đã chắc khoa không null).
    const rows = await this.audit.page({
      departmentId: actor.role === 'ADMIN' ? undefined : (actor.departmentId ?? undefined),
      limit,
      beforeId: cursor === undefined ? undefined : decodeIdCursor(cursor),
    });
    const page = pageById(rows, limit);
    const actorIds = [
      ...new Set(page.items.map((r) => r.actorId).filter((id): id is number => id !== null)),
    ];
    const names = await this.audit.actorNames(actorIds);

    return {
      items: page.items.map((row) => ({
        id: row.id.toString(),
        actorId: row.actorId,
        actorName: row.actorId === null ? null : (names.get(row.actorId) ?? null),
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        departmentId: row.departmentId,
        meta: row.meta,
        createdAt: row.createdAt.toISOString(),
      })),
      nextCursor: page.nextCursor,
    };
  }
}
