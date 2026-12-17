import { Injectable } from '@nestjs/common';
import { can } from '#src/access/permissions';
import type { Actor, Ctx } from '#src/access/permissions';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { PrismaService } from '#src/prisma.service';
import { contributionReport, type ContributionReport } from '#src/contribution/contribution';
import { groupContextQuery, type GroupContext } from '#src/tasks/task-queries';
import {
  evidenceOfGroupQuery,
  groupSubmissionQuery,
  peerRatingsOfGroupQuery,
  tasksOfGroupQuery,
} from '#src/submissions/submission-queries';

export type ContributionView =
  | ({ scope: 'all' } & ContributionReport)
  | { scope: 'me'; me: ContributionReport['members'][number]; groupFlags: string[] };

function contextOf(group: GroupContext): Ctx {
  return {
    departmentId: group.assignment.course.departmentId,
    courseTeacherId: group.assignment.course.teacherId,
    groupMemberIds: group.members.map((member) => member.userId),
    groupLeaderId: group.leaderId,
    groupStatus: group.status,
  };
}

/**
 * Báo cáo đóng góp của một nhóm (T7). Giảng viên và trưởng khoa thấy mọi thành viên; sinh viên
 * chỉ thấy dòng của mình — không thể dùng route này để đọc đóng góp của bạn cùng nhóm.
 */
@Injectable()
export class ContributionService {
  constructor(private readonly prisma: PrismaService) {}

  async forGroup(actor: Actor, groupId: number): Promise<ContributionView> {
    const group = await this.prisma.group.findUnique(groupContextQuery(groupId));
    if (group === null) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    const decision = can(actor, 'contribution.view', contextOf(group));
    if (!decision.ok) {
      throw new AppError(decision.reason);
    }

    const memberIds = group.members.map((member) => member.userId);
    const [tasks, evidence, peerRatings, submission] = await Promise.all([
      this.prisma.task.findMany(tasksOfGroupQuery(groupId)),
      this.prisma.evidence.findMany(evidenceOfGroupQuery(groupId)),
      this.prisma.peerRating.findMany(peerRatingsOfGroupQuery(groupId)),
      this.prisma.submission.findFirst(groupSubmissionQuery(groupId)),
    ]);
    // Hạn chót của báo cáo: lúc nhóm nộp bài; chưa nộp thì tính tới bây giờ.
    const deadline = submission?.submittedAt ?? new Date();

    const report = contributionReport({
      members: memberIds,
      tasks: tasks.map((task) => ({
        id: task.id,
        assigneeId: task.assigneeId,
        status: task.status,
        size: task.size as 1 | 2 | 3,
        sizeSetBy: task.sizeSetById,
      })),
      evidence: evidence.map((row) => ({
        id: row.id,
        taskId: row.taskId,
        authorId: row.authorId,
        kind: row.kind,
        textChars: row.textChars,
        createdAt: row.createdAt,
        attendeeIds: row.attendeeIds,
        acks: row.acks.map((ack) => ({ userId: ack.userId, verdict: ack.verdict })),
      })),
      peerRatings: peerRatings.map((rating) => ({
        raterId: rating.raterId,
        rateeId: rating.rateeId,
        score: rating.score,
      })),
      deadline,
    });

    if (actor.role !== 'STUDENT') {
      return { scope: 'all', ...report };
    }
    const mine = report.members.find((member) => member.userId === actor.id);
    if (mine === undefined) {
      throw new AppError('not_group_member');
    }
    return { scope: 'me', me: mine, groupFlags: report.groupFlags };
  }
}
