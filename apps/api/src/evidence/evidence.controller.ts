import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import type { Actor } from '#src/access/permissions';
import { ActorDecorator } from '#src/common/actor.decorator';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { EvidenceService, type EvidenceOut } from '#src/evidence/evidence.service';

const EVIDENCE_KINDS = ['NOTE', 'LINK', 'FILE', 'MEETING'] as const;
const MAX_BODY_CHARS = 20_000;

const CreateEvidence = z.object({
  kind: z.enum(EVIDENCE_KINDS),
  body: z.string().min(1).max(MAX_BODY_CHARS),
  taskId: z.number().int().positive().optional(),
  attendeeIds: z.array(z.number().int().positive()).max(50).optional(),
});

const AckEvidence = z.object({
  verdict: z.enum(['CONFIRM', 'DISPUTE']),
  note: z.string().max(500).optional(),
});

function idParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new AppError(ErrorCode.NOT_FOUND);
  }
  return id;
}

/** Minh chứng gắn với nhóm: thành viên nộp, mọi người có quyền xem đọc danh sách. */
@Controller('groups')
export class GroupEvidenceController {
  constructor(private readonly evidence: EvidenceService) {}

  @Get(':id/evidence')
  async list(@ActorDecorator() actor: Actor, @Param('id') rawId: string): Promise<EvidenceOut[]> {
    return this.evidence.list(actor, idParam(rawId));
  }

  @Post(':id/evidence')
  async create(
    @ActorDecorator() actor: Actor,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<EvidenceOut> {
    return this.evidence.create(actor, idParam(rawId), CreateEvidence.parse(body));
  }
}

/** Xác nhận hoặc phản đối minh chứng của bạn cùng nhóm. */
@Controller('evidence')
export class EvidenceController {
  constructor(private readonly evidence: EvidenceService) {}

  @Post(':id/ack')
  async ack(
    @ActorDecorator() actor: Actor,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<EvidenceOut> {
    return this.evidence.ack(actor, idParam(rawId), AckEvidence.parse(body));
  }
}
