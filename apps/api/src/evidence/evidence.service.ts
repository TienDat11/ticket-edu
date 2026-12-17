import { Injectable } from '@nestjs/common';
import { can } from '#src/access/permissions';
import type { Actor, Ctx } from '#src/access/permissions';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { PrismaService } from '#src/prisma.service';
import { AuditService } from '#src/audit/audit.service';
import { evidenceHash, type EvidenceKindValue } from '#src/evidence/content-hash';
import {
  evidenceByHashQuery,
  evidenceByIdQuery,
  groupEvidenceListQuery,
  groupMemberIdsQuery,
  taskInGroupQuery,
} from '#src/evidence/evidence-queries';
import { groupContextQuery, type GroupContext } from '#src/tasks/task-queries';

export type CreateEvidenceInput = {
  kind: EvidenceKindValue;
  body: string;
  taskId?: number;
  attendeeIds?: number[];
};

export type AckInput = { verdict: 'CONFIRM' | 'DISPUTE'; note?: string };

export type EvidenceOut = {
  id: number;
  kind: EvidenceKindValue;
  body: string;
  textChars: number;
  taskId: number | null;
  authorId: number;
  attendeeIds: number[];
  createdAt: string;
  acks: { userId: number; verdict: 'CONFIRM' | 'DISPUTE'; note: string | null }[];
};

const MEETING_ONLY = 'attendeeIds chỉ dùng cho minh chứng MEETING.';

function contextOf(group: GroupContext): Ctx {
  return {
    departmentId: group.assignment.course.departmentId,
    courseTeacherId: group.assignment.course.teacherId,
    groupMemberIds: group.members.map((member) => member.userId),
    groupLeaderId: group.leaderId,
    groupStatus: group.status,
  };
}

/** Trùng nội dung trong cùng nhóm: 409 kèm ai đã ghi trước, và ghi audit để giảng viên thấy. */
@Injectable()
export class EvidenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async groupContext(groupId: number): Promise<GroupContext> {
    const group = await this.prisma.group.findUnique(groupContextQuery(groupId));
    if (group === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    return group;
  }

  async list(actor: Actor, groupId: number): Promise<EvidenceOut[]> {
    const group = await this.groupContext(groupId);
    const decision = can(actor, 'contribution.view', contextOf(group));
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    const rows = await this.prisma.evidence.findMany(groupEvidenceListQuery(groupId));
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      body: row.body,
      textChars: row.textChars,
      taskId: row.taskId,
      authorId: row.authorId,
      attendeeIds: row.attendeeIds,
      createdAt: row.createdAt.toISOString(),
      acks: row.acks.map((ack) => ({
        userId: ack.userId,
        verdict: ack.verdict,
        note: ack.note,
      })),
    }));
  }

  private async assertReferences(
    groupId: number,
    input: CreateEvidenceInput,
    memberIds: Set<number>,
  ): Promise<void> {
    if (input.taskId !== undefined) {
      const task = await this.prisma.task.findMany(taskInGroupQuery(groupId, input.taskId));
      if (task.length === 0) {
        throw new AppError(ErrorCode.TASK_NOT_IN_GROUP);
      }
    }
    if (input.attendeeIds !== undefined) {
      if (input.kind !== 'MEETING') {
        throw new AppError(ErrorCode.VALIDATION_ERROR, { fields: { attendeeIds: MEETING_ONLY } });
      }
      if (input.attendeeIds.some((id) => !memberIds.has(id))) {
        throw new AppError(ErrorCode.VALIDATION_ERROR, {
          fields: { attendeeIds: 'Người dự họp phải là thành viên nhóm.' },
        });
      }
    }
  }

  async create(actor: Actor, groupId: number, input: CreateEvidenceInput): Promise<EvidenceOut> {
    const group = await this.groupContext(groupId);
    const decision = can(actor, 'evidence.create', contextOf(group));
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }

    const members = await this.prisma.groupMember.findMany(groupMemberIdsQuery(groupId));
    const memberIds = new Set(members.map((row) => row.userId));
    await this.assertReferences(groupId, input, memberIds);

    const contentHash = evidenceHash(input.kind, input.body);

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const row = await tx.evidence.create({
          data: {
            groupId,
            kind: input.kind,
            body: input.body,
            textChars: input.body.normalize('NFC').length,
            contentHash,
            taskId: input.taskId,
            attendeeIds: input.attendeeIds ?? [],
            authorId: actor.id,
          },
          select: {
            id: true,
            kind: true,
            body: true,
            textChars: true,
            taskId: true,
            authorId: true,
            attendeeIds: true,
            createdAt: true,
          },
        });
        await this.audit.record(tx, {
          actorId: actor.id,
          action: 'evidence.created',
          entityType: 'evidence',
          entityId: row.id,
          departmentId: group.assignment.course.departmentId,
          meta: { kind: row.kind, textChars: row.textChars },
        });
        return row;
      });
      return { ...created, createdAt: created.createdAt.toISOString(), acks: [] };
    } catch (err) {
      // P2002 bắt NGOÀI transaction tạo: việc ghi audit trùng phải là transaction riêng,
      // nếu không nó bị rollback cùng lần tạo thất bại và giảng viên không thấy lần thử.
      if (!isUniqueViolation(err)) {
        throw err;
      }
      return this.recordDuplicate(actor, groupId, group, contentHash);
    }
  }

  private async recordDuplicate(
    actor: Actor,
    groupId: number,
    group: GroupContext,
    contentHash: string,
  ): Promise<never> {
    const existing = await this.prisma.evidence.findMany(evidenceByHashQuery(groupId, contentHash));
    const existingRow = existing.at(0);
    const existingId = existingRow?.id ?? null;
    const authorId = existingRow?.authorId ?? null;

    await this.prisma.$transaction(async (tx) => {
      await this.audit.record(tx, {
        actorId: actor.id,
        action: 'evidence.duplicate_attempt',
        entityType: 'evidence',
        entityId: existingId ?? undefined,
        departmentId: group.assignment.course.departmentId,
        meta: { existingId },
      });
    });
    throw new AppError(ErrorCode.DUPLICATE_EVIDENCE, { existingId, authorId });
  }

  async ack(actor: Actor, evidenceId: number, input: AckInput): Promise<EvidenceOut> {
    const rows = await this.prisma.evidence.findMany(evidenceByIdQuery(evidenceId));
    const evidence = rows.at(0);
    if (evidence === undefined) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    const group = await this.groupContext(evidence.groupId);
    const decision = can(actor, 'evidence.ack', {
      ...contextOf(group),
      ownerId: evidence.authorId,
    });
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.evidenceAck.upsert({
        where: { evidenceId_userId: { evidenceId, userId: actor.id } },
        create: { evidenceId, userId: actor.id, verdict: input.verdict, note: input.note },
        update: { verdict: input.verdict, note: input.note },
      });
      await this.audit.record(tx, {
        actorId: actor.id,
        action: 'evidence.acked',
        entityType: 'evidence',
        entityId: evidenceId,
        departmentId: group.assignment.course.departmentId,
        meta: { verdict: input.verdict },
      });
    });

    const updated = await this.prisma.evidence.findMany(groupEvidenceListQuery(evidence.groupId));
    const row = updated.find((item) => item.id === evidenceId);
    if (row === undefined) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    return {
      id: row.id,
      kind: row.kind,
      body: row.body,
      textChars: row.textChars,
      taskId: row.taskId,
      authorId: row.authorId,
      attendeeIds: row.attendeeIds,
      createdAt: row.createdAt.toISOString(),
      acks: row.acks.map((ack) => ({
        userId: ack.userId,
        verdict: ack.verdict,
        note: ack.note,
      })),
    };
  }

  /** Thành viên nhóm (dùng cho route kiểm attendeeIds). Khoá chính ghép. */
  async memberIdsOf(groupId: number): Promise<number[]> {
    const rows = await this.prisma.groupMember.findMany(groupMemberIdsQuery(groupId));
    return rows.map((row) => row.userId);
  }
}

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 'P2002';
}
