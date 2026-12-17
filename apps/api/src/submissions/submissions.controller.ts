import { Body, Controller, Get, Headers, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import type { Actor } from '#src/access/permissions';
import { ActorDecorator } from '#src/common/actor.decorator';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { ListQuerySchema, decodeCursor, type Page } from '#src/common/keyset';
import { requireIfMatch } from '#src/tasks/if-match';
import { SubmissionsService, type SubmissionOut } from '#src/submissions/submissions.service';
import {
  AssignmentsService,
  type AssignmentDetail,
  type MyAssignmentItem,
} from '#src/assignments/assignments.service';
import { ContributionService, type ContributionView } from '#src/submissions/contribution.service';

const SubmitBody = z.object({ text: z.string().min(200).max(100_000) });

function idParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new AppError(ErrorCode.NOT_FOUND);
  }
  return id;
}

/** If-Match chưa gửi = null (lần nộp đầu), sai dạng vẫn là 400. */
function optionalIfMatch(raw: string | undefined): number | null {
  return raw === undefined || raw.trim() === '' ? null : requireIfMatch(raw);
}

@Controller('me')
export class MyAssignmentsController {
  constructor(private readonly assignments: AssignmentsService) {}

  /** Bài tập của các lớp đã đăng ký, hạn gần trước, kèm trạng thái bài nộp của mình/nhóm. */
  @Get('assignments')
  async mine(
    @ActorDecorator() actor: Actor,
    @Query() query: unknown,
  ): Promise<Page<MyAssignmentItem>> {
    const { limit, cursor } = ListQuerySchema.parse(query);
    return this.assignments.mine(actor, {
      limit,
      cursor: cursor === undefined ? undefined : decodeCursor(cursor),
    });
  }
}

@Controller('assignments')
export class AssignmentsController {
  constructor(
    private readonly assignments: AssignmentsService,
    private readonly submissions: SubmissionsService,
  ) {}

  /** Đề bài kèm rubric: trang /bai-tap/[id] của sinh viên đọc route này. */
  @Get(':id')
  async detail(
    @ActorDecorator() actor: Actor,
    @Param('id') rawId: string,
  ): Promise<AssignmentDetail> {
    return this.assignments.detail(actor, idParam(rawId));
  }

  /** Bài nộp của mình (hoặc của nhóm mình); chưa nộp thì 404. */
  @Get(':id/submissions/me')
  async mine(@ActorDecorator() actor: Actor, @Param('id') rawId: string): Promise<SubmissionOut> {
    return this.submissions.mine(actor, idParam(rawId));
  }

  /** Nộp bài: lần đầu 201; nộp lại (nội dung đổi) trả 200. */
  @Post(':id/submissions')
  async submit(
    @ActorDecorator() actor: Actor,
    @Param('id') rawId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SubmissionOut> {
    const { text } = SubmitBody.parse(body);
    const result = await this.submissions.submit(
      actor,
      idParam(rawId),
      text,
      optionalIfMatch(ifMatch),
    );
    // Tạo mới 201; nộp lại 200 — hai trường hợp chỉ khác mã trạng thái.
    res.status(result.created ? 201 : 200);
    return result.submission;
  }

  /** Giảng viên lớp hoặc trưởng khoa: bài nộp của một bài tập, nộp sớm trước. */
  @Get(':id/submissions')
  async list(
    @ActorDecorator() actor: Actor,
    @Param('id') rawId: string,
    @Query() query: unknown,
  ): Promise<
    Page<
      SubmissionOut & {
        studentId: number | null;
        groupId: number | null;
        authorName: string | null;
      }
    >
  > {
    const { limit, cursor } = ListQuerySchema.parse(query);
    return this.submissions.listOfAssignment(actor, idParam(rawId), {
      limit,
      cursor: cursor === undefined ? undefined : decodeCursor(cursor),
    });
  }
}

@Controller('groups')
export class ContributionController {
  constructor(private readonly contribution: ContributionService) {}

  /** Báo cáo đóng góp: giảng viên thấy cả nhóm, sinh viên chỉ thấy dòng của mình. */
  @Get(':id/contribution')
  async view(
    @ActorDecorator() actor: Actor,
    @Param('id') rawId: string,
  ): Promise<ContributionView> {
    return this.contribution.forGroup(actor, idParam(rawId));
  }
}
