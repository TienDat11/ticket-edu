import { Body, Controller, Get, Headers, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import type { Actor } from '#src/access/permissions';
import { ActorDecorator } from '#src/common/actor.decorator';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { requireIfMatch } from '#src/tasks/if-match';
import { TasksService, type TaskOut } from '#src/tasks/tasks.service';
import { TASK_STATUSES, type TaskStatusValue } from '#src/tasks/transitions';

const TaskSize = z.union([z.literal(1), z.literal(2), z.literal(3)]);

const CreateTask = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(4000).optional(),
  assigneeId: z.number().int().positive().optional(),
  size: TaskSize.optional(),
  dueAt: z.coerce.date().optional(),
});

const UpdateTask = z
  .object({
    status: z.enum(TASK_STATUSES as [TaskStatusValue, ...TaskStatusValue[]]).optional(),
    assigneeId: z.number().int().positive().nullable().optional(),
    size: TaskSize.optional(),
  })
  .refine(
    (value) =>
      value.status !== undefined || value.assigneeId !== undefined || value.size !== undefined,
    { error: 'Cần gửi ít nhất một trường để sửa.' },
  );

function groupIdParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new AppError(ErrorCode.NOT_FOUND);
  }
  return id;
}

@Controller('groups')
export class GroupTasksController {
  constructor(private readonly tasks: TasksService) {}

  /** Thành viên nhóm, giảng viên lớp, trưởng khoa cùng khoa xem được bảng việc. */
  @Get(':id/tasks')
  async list(@ActorDecorator() actor: Actor, @Param('id') rawId: string): Promise<TaskOut[]> {
    return this.tasks.list(actor, groupIdParam(rawId));
  }

  /** Nhóm trưởng (hoặc giảng viên lớp) tạo việc. */
  @Post(':id/tasks')
  async create(
    @ActorDecorator() actor: Actor,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<TaskOut> {
    return this.tasks.create(actor, groupIdParam(rawId), CreateTask.parse(body));
  }
}

@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  /** Sửa việc: bắt buộc If-Match; thiếu 428, cũ 409 kèm currentVersion. */
  @Patch(':id')
  async update(
    @ActorDecorator() actor: Actor,
    @Param('id') rawId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() body: unknown,
  ): Promise<TaskOut> {
    const input = UpdateTask.parse(body);
    const version = requireIfMatch(ifMatch);
    return this.tasks.update(actor, groupIdParam(rawId), input, version);
  }
}
