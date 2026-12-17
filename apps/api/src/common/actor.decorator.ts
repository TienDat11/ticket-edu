import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Actor } from '#src/access/permissions';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';

// Guard toàn cục gắn Actor vào request; controller chỉ cần khai báo tham số @Actor().
export type ActorRequest = { actor?: Actor };

export const ActorDecorator = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): Actor => {
    const req = ctx.switchToHttp().getRequest<ActorRequest>();
    const actor = req.actor;
    if (actor === undefined) {
      // Guard đã chặn mọi route không công khai, nên tới đây actor luôn có;
      // vẫn kiểm tra để không phải khẳng định bằng assertion.
      throw new AppError(ErrorCode.UNAUTHENTICATED);
    }
    return actor;
  },
);
