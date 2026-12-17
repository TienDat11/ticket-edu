import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import type { Actor } from '#src/access/permissions';
import { ActorDecorator } from '#src/common/actor.decorator';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { ListQuerySchema } from '#src/common/keyset';
import { zodPipe } from '#src/common/zod.pipe';
import {
  ArchiveService,
  type ArchiveListItem,
  type ConsentOut,
  type ConsentStatusOut,
  type PreviewOut,
  type PublishOut,
  type SearchOut,
} from '#src/archive/archive.service';

const ConsentBody = z.object({ consent: z.boolean() });

const PublishBody = z.object({
  previewSha256: z.string().regex(/^[0-9a-f]{64}$/u, 'Dấu vân tay bản xem trước không hợp lệ.'),
  gradeBand: z.enum(['GIOI', 'KHA', 'TB']),
});

const SearchBody = z.object({
  query: z.string().trim().min(1).max(500),
  k: z.number().int().min(1).max(20).default(5),
});

function idParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new AppError(ErrorCode.NOT_FOUND);
  }
  return id;
}

/**
 * Kho bài ẩn danh (T11): đồng ý của từng tác giả, xem trước + công bố có dấu vân tay,
 * gỡ khỏi kho và tìm kiếm theo phạm vi khoa. Mọi ghi đều kèm audit trong service.
 */
@Controller()
export class ArchiveController {
  constructor(private readonly archive: ArchiveService) {}

  @Get('submissions/:id/archive-consent')
  async consentStatus(
    @ActorDecorator() actor: Actor,
    @Param('id') raw: string,
  ): Promise<ConsentStatusOut> {
    return this.archive.consentStatus(idParam(raw), actor);
  }

  @Post('submissions/:id/archive-consent')
  @HttpCode(200)
  async setConsent(
    @ActorDecorator() actor: Actor,
    @Param('id') raw: string,
    @Body(zodPipe(ConsentBody)) body: z.infer<typeof ConsentBody>,
  ): Promise<ConsentOut> {
    return this.archive.setConsent(idParam(raw), actor, body.consent);
  }

  @Post('submissions/:id/archive/preview')
  @HttpCode(200)
  async preview(@ActorDecorator() actor: Actor, @Param('id') raw: string): Promise<PreviewOut> {
    return this.archive.preview(idParam(raw), actor);
  }

  @Post('submissions/:id/archive/publish')
  async publish(
    @ActorDecorator() actor: Actor,
    @Param('id') raw: string,
    @Body(zodPipe(PublishBody)) body: z.infer<typeof PublishBody>,
  ): Promise<PublishOut> {
    return this.archive.publish(idParam(raw), actor, body.previewSha256, body.gradeBand);
  }

  @Delete('archive/:id')
  async unpublish(
    @ActorDecorator() actor: Actor,
    @Param('id') raw: string,
  ): Promise<{ id: number; unpublishedAt: string }> {
    return this.archive.unpublish(idParam(raw), actor);
  }

  @Post('archive/search')
  @HttpCode(200)
  async search(
    @ActorDecorator() actor: Actor,
    @Body(zodPipe(SearchBody)) body: z.infer<typeof SearchBody>,
  ): Promise<SearchOut> {
    return this.archive.search(actor, body.query, body.k);
  }

  @Get('archive')
  async list(@ActorDecorator() actor: Actor, @Query() query: unknown): Promise<ArchiveListItem[]> {
    const { limit } = ListQuerySchema.parse(query);
    return this.archive.list(actor, limit);
  }
}
