import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { can } from '#src/access/permissions';
import type { Actor } from '#src/access/permissions';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { PrismaService } from '#src/prisma.service';
import { AuditService } from '#src/audit/audit.service';
import {
  enrollmentsOfCourseQuery,
  usersByEmailQuery,
  usersByIdQuery,
} from '#src/groups/group-queries';
import type { GroupRow } from '#src/groups/group-queries';

export const CreateGroupInput = z.object({
  name: z.string().min(1).max(80),
  topic: z.string().min(1).max(300),
  leaderEmail: z.email(),
  memberEmails: z.array(z.email()).min(1),
});
export type CreateGroupInput = z.infer<typeof CreateGroupInput>;

export type GroupView = {
  id: number;
  assignmentId: number;
  name: string;
  topic: string;
  status: string;
  version: number;
  leaderId: number | null;
  members: { userId: number; displayName: string; email: string }[];
};

/** Nhóm học phần (T4): tạo nhóm cho bài nhóm, xem nhóm theo quyền. */
@Injectable()
export class GroupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(
    actor: Actor,
    assignmentId: number,
    courseId: number,
    input: CreateGroupInput,
  ): Promise<{ id: number; version: number }> {
    const emails = [...new Set([input.leaderEmail, ...input.memberEmails])];

    // Hai câu đọc cố định: người dùng theo email + người đã đăng ký lớp.
    const users = await this.prisma.user.findMany(usersByEmailQuery(emails));
    if (users.length !== emails.length) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    const enrolled = await this.prisma.enrollment.findMany(enrollmentsOfCourseQuery(courseId));
    const enrolledIds = new Set(enrolled.map((row) => row.userId));
    if (users.some((user) => !enrolledIds.has(user.id))) {
      throw new AppError(ErrorCode.MEMBER_NOT_ENROLLED);
    }

    const leader = users.find((user) => user.email === input.leaderEmail);
    if (leader === undefined) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }

    return this.prisma.$transaction(async (tx) => {
      const group = await tx.group.create({
        data: {
          assignmentId,
          name: input.name,
          topic: input.topic,
          leaderId: leader.id,
          members: { create: users.map((user) => ({ userId: user.id })) },
        },
        select: { id: true, version: true },
      });
      await this.audit.record(tx, {
        actorId: actor.id,
        action: 'group.created',
        entityType: 'group',
        entityId: group.id,
        departmentId: actor.departmentId,
        meta: { name: input.name, memberCount: users.length },
      });
      return group;
    });
  }

  async view(actor: Actor, groupId: number): Promise<GroupView> {
    const group: GroupRow | null = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: {
        id: true,
        assignmentId: true,
        name: true,
        topic: true,
        status: true,
        version: true,
        leaderId: true,
        assignment: { select: { course: { select: { departmentId: true, teacherId: true } } } },
        members: { select: { userId: true } },
      },
    });
    if (group === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }

    const course = group.assignment.course;
    const memberIds = group.members.map((member) => member.userId);
    const decision = can(actor, 'contribution.view', {
      departmentId: course.departmentId,
      courseTeacherId: course.teacherId,
      groupMemberIds: memberIds,
    });
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }

    const users = await this.prisma.user.findMany(usersByIdQuery(memberIds));
    const byId = new Map(users.map((user) => [user.id, user]));

    return {
      id: group.id,
      assignmentId: group.assignmentId,
      name: group.name,
      topic: group.topic,
      status: group.status,
      version: group.version,
      leaderId: group.leaderId,
      members: memberIds.map((userId) => {
        const user = byId.get(userId);
        return {
          userId,
          displayName: user?.displayName ?? '',
          email: user?.email ?? '',
        };
      }),
    };
  }
}
