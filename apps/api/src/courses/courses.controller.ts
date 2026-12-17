import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { can } from '#src/access/permissions';
import type { Actor } from '#src/access/permissions';
import { ActorDecorator } from '#src/common/actor.decorator';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { CoursesService } from '#src/courses/courses.service';
import { GroupService } from '#src/groups/group.service';

const RubricCriterion = z.object({
  key: z.string().min(1).max(40),
  title: z.string().min(1).max(200),
  description: z.string().max(1000),
  max_points: z.number().positive().max(100),
  scope: z.enum(['individual', 'group']),
});

const CreateAssignment = z.object({
  code: z.string().min(1).max(20),
  title: z.string().min(1).max(200),
  kind: z.enum(['INDIVIDUAL', 'GROUP']),
  dueAt: z.coerce.date(),
  rubric: z.array(RubricCriterion).default([]),
});

const CreateGroup = z.object({
  name: z.string().min(1).max(80),
  topic: z.string().min(1).max(300),
  leaderEmail: z.email(),
  memberEmails: z.array(z.email()).min(1),
});

function idParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new AppError(ErrorCode.NOT_FOUND);
  }
  return id;
}

@Controller('courses')
export class CoursesController {
  constructor(
    private readonly courses: CoursesService,
    private readonly groups: GroupService,
  ) {}

  /** Tạo bài tập cho học phần. Chỉ người quản lý lớp. */
  @Post(':code/:term/assignments')
  async createAssignment(
    @ActorDecorator() actor: Actor,
    @Param('code') code: string,
    @Param('term') term: string,
    @Body() body: unknown,
  ): Promise<{ id: number; code: string }> {
    const input = CreateAssignment.parse(body);
    const course = await this.courses.findCourse(code, term);
    const decision = can(actor, 'course.manage', {
      departmentId: course.departmentId,
      courseTeacherId: course.teacherId,
    });
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    return this.courses.createAssignment(actor, course.id, input);
  }

  /** Tạo nhóm cho bài tập nhóm; mọi thành viên phải đã đăng ký lớp. */
  @Post(':code/:term/assignments/:acode/groups')
  async createGroup(
    @ActorDecorator() actor: Actor,
    @Param('code') code: string,
    @Param('term') term: string,
    @Param('acode') acode: string,
    @Body() body: unknown,
  ): Promise<{ id: number; version: number }> {
    const input = CreateGroup.parse(body);
    const course = await this.courses.findCourse(code, term);
    const decision = can(actor, 'course.manage', {
      departmentId: course.departmentId,
      courseTeacherId: course.teacherId,
    });
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }
    const assignment = await this.courses.findAssignment(course.id, acode);
    if (assignment.kind !== 'GROUP') {
      throw new AppError(ErrorCode.NOT_GROUP_ASSIGNMENT);
    }
    return this.groups.create(actor, assignment.id, course.id, input);
  }
}

/** Nhóm: thành viên, giảng viên lớp, trưởng khoa cùng khoa. */
@Controller('groups')
export class GroupsController {
  constructor(private readonly groups: GroupService) {}

  @Get(':id')
  async view(@ActorDecorator() actor: Actor, @Param('id') rawId: string): Promise<unknown> {
    return this.groups.view(actor, idParam(rawId));
  }
}
