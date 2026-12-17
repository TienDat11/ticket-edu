import { Injectable } from '@nestjs/common';
import { can } from '#src/access/permissions';
import type { Actor, Ctx } from '#src/access/permissions';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { PrismaService } from '#src/prisma.service';
import { AuditService } from '#src/audit/audit.service';
import {
  groupContextQuery,
  groupTasksListQuery,
  taskByIdQuery,
  type GroupContext,
  type TaskRow,
} from '#src/tasks/task-queries';
import { checkTaskTransition, type TaskStatusValue } from '#src/tasks/transitions';

export type CreateTaskInput = {
  title: string;
  description?: string;
  assigneeId?: number;
  size?: 1 | 2 | 3;
  dueAt?: Date;
};

export type UpdateTaskInput = {
  status?: TaskStatusValue;
  assigneeId?: number | null;
  size?: 1 | 2 | 3;
};

export type TaskOut = {
  id: number;
  groupId: number;
  title: string;
  description: string;
  assigneeId: number | null;
  status: TaskStatusValue;
  size: number;
  sizeSetById: number | null;
  dueAt: string | null;
  version: number;
};

export function toTaskOut(row: TaskRow): TaskOut {
  return {
    id: row.id,
    groupId: row.groupId,
    title: row.title,
    description: row.description,
    assigneeId: row.assigneeId,
    status: row.status,
    size: row.size,
    sizeSetById: row.sizeSetById,
    dueAt: row.dueAt === null ? null : row.dueAt.toISOString(),
    version: row.version,
  };
}

/** Ngữ cảnh can() của một nhóm, kèm cờ khoá theo trạng thái nhóm. */
function contextOf(group: GroupContext): Ctx {
  return {
    departmentId: group.assignment.course.departmentId,
    courseTeacherId: group.assignment.course.teacherId,
    groupMemberIds: group.members.map((member) => member.userId),
    groupLeaderId: group.leaderId,
    groupStatus: group.status,
  };
}

function memberIds(group: GroupContext): Set<number> {
  return new Set(group.members.map((member) => member.userId));
}

function assertTransitionAllowed(
  task: TaskRow,
  input: UpdateTaskInput,
  nextAssignee: number | null,
): void {
  if (input.status === undefined || input.status === task.status) {
    return;
  }
  // Bảng luật thuần quyết định; service chỉ dịch kết quả thành lỗi HTTP.
  const violation = checkTaskTransition(task.status, input.status, nextAssignee !== null);
  if (violation === null) {
    return;
  }
  throw new AppError(
    violation,
    violation === ErrorCode.INVALID_TRANSITION ? { from: task.status, to: input.status } : {},
  );
}

function collectChanges(task: TaskRow, input: UpdateTaskInput): Record<string, unknown> {
  const changes: Record<string, unknown> = {};
  if (input.status !== undefined && input.status !== task.status) {
    changes.status = input.status;
  }
  if (input.assigneeId !== undefined && input.assigneeId !== task.assigneeId) {
    changes.assigneeId = input.assigneeId;
  }
  if (input.size !== undefined && input.size !== task.size) {
    changes.size = input.size;
  }
  return changes;
}

/** Việc trong nhóm: tạo, nhận, đổi trạng thái; hai người sửa cùng lúc không ghi đè nhau. */
@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async groupContext(groupId: number): Promise<GroupContext> {
    const group = await this.prisma.group.findUnique(groupContextQuery(groupId));
    if (group === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    return group;
  }

  private async taskRow(id: number): Promise<TaskRow> {
    const task = await this.prisma.task.findUnique(taskByIdQuery(id));
    if (task === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    return task;
  }

  async list(actor: Actor, groupId: number): Promise<TaskOut[]> {
    const group = await this.groupContext(groupId);
    const decision = can(actor, 'contribution.view', contextOf(group));
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    const rows = await this.prisma.task.findMany(groupTasksListQuery(groupId));
    return rows.map(toTaskOut);
  }

  async create(actor: Actor, groupId: number, input: CreateTaskInput): Promise<TaskOut> {
    const group = await this.groupContext(groupId);
    const decision = can(actor, 'task.create', contextOf(group));
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    if (input.assigneeId !== undefined && !memberIds(group).has(input.assigneeId)) {
      throw new AppError(ErrorCode.ASSIGNEE_NOT_MEMBER);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.task.create({
        data: {
          groupId,
          title: input.title,
          description: input.description ?? '',
          assigneeId: input.assigneeId,
          size: input.size ?? 1,
          // Ai đặt độ lớn thì ghi lại: báo cáo đóng góp dùng cờ self_sized.
          sizeSetById: input.size === undefined ? null : actor.id,
          dueAt: input.dueAt,
        },
      });
      await this.audit.record(tx, {
        actorId: actor.id,
        action: 'task.created',
        entityType: 'task',
        entityId: row.id,
        departmentId: group.assignment.course.departmentId,
        meta: { title: row.title, size: row.size, assigneeId: row.assigneeId },
      });
      return row;
    });
    return toTaskOut(created);
  }

  private assertUpdateAllowed(
    actor: Actor,
    task: TaskRow,
    group: GroupContext,
    input: UpdateTaskInput,
  ): void {
    const decision = can(actor, 'task.update', {
      ...contextOf(group),
      ownerId: task.assigneeId,
    });
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    if (input.assigneeId !== undefined && input.assigneeId !== null) {
      if (!memberIds(group).has(input.assigneeId)) {
        throw new AppError(ErrorCode.ASSIGNEE_NOT_MEMBER);
      }
    }
  }

  private async writeUpdate(
    actor: Actor,
    task: TaskRow,
    group: GroupContext,
    input: UpdateTaskInput,
    ifMatch: number,
  ): Promise<TaskRow> {
    const nextAssignee = input.assigneeId === undefined ? task.assigneeId : input.assigneeId;
    assertTransitionAllowed(task, input, nextAssignee);
    const changes = collectChanges(task, input);
    const nextStatus = input.status ?? task.status;
    return this.prisma.$transaction(async (tx) => {
      // Khoá lạc quan: WHERE có version. 0 dòng = người khác đã sửa trước.
      const written = await tx.task.updateMany({
        where: { id: task.id, version: ifMatch },
        data: {
          status: nextStatus,
          assigneeId: nextAssignee,
          size: input.size ?? task.size,
          sizeSetById: input.size === undefined ? task.sizeSetById : actor.id,
          version: { increment: 1 },
        },
      });
      if (written.count === 0) {
        const current = await tx.task.findUnique({
          where: { id: task.id },
          select: { version: true },
        });
        throw new AppError(ErrorCode.VERSION_CONFLICT, {
          currentVersion: current?.version ?? null,
        });
      }
      await this.audit.record(tx, {
        actorId: actor.id,
        action: 'task.updated',
        entityType: 'task',
        entityId: task.id,
        departmentId: group.assignment.course.departmentId,
        meta: { changes },
      });
      return tx.task.findUniqueOrThrow(taskByIdQuery(task.id));
    });
  }

  async update(
    actor: Actor,
    taskId: number,
    input: UpdateTaskInput,
    ifMatch: number,
  ): Promise<TaskOut> {
    const task = await this.taskRow(taskId);
    const group = await this.groupContext(task.groupId);
    this.assertUpdateAllowed(actor, task, group, input);
    const result = await this.writeUpdate(actor, task, group, input, ifMatch);
    return toTaskOut(result);
  }
}
