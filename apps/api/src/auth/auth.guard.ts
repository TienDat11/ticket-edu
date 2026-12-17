import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { APP_ENV } from '#src/config/config.module';
import type { Env } from '#src/config/env';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { IS_PUBLIC_KEY } from '#src/common/public.decorator';
import type { ActorRequest } from '#src/common/actor.decorator';
import { PrismaService } from '#src/prisma.service';
import { verifyToken } from '#src/auth/token';
import type { Request } from 'express';

const BEARER_PREFIX = 'Bearer ';

/**
 * Guard toàn cục: đọc Authorization: Bearer, xác thực token rồi nạp Actor (kèm khoa) vào request.
 * Route có @Public() thì bỏ qua. Token hỏng/thiếu → 401 unauthenticated.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    @Inject(APP_ENV) private readonly env: Env,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const req = ctx.switchToHttp().getRequest<Request & ActorRequest>();
    const header = req.headers.authorization;
    if (!header?.startsWith(BEARER_PREFIX)) {
      throw new AppError(ErrorCode.UNAUTHENTICATED);
    }
    const token = header.slice(BEARER_PREFIX.length);
    const nowEpochSec = Math.floor(Date.now() / 1000);
    const result = verifyToken(token, this.env.AUTH_SECRET, nowEpochSec);
    if (!result.ok) {
      throw new AppError(ErrorCode.UNAUTHENTICATED);
    }

    const user = await this.prisma.user.findUnique({
      where: { id: result.userId },
      select: { id: true, role: true, departmentId: true },
    });
    if (user === null) {
      throw new AppError(ErrorCode.UNAUTHENTICATED);
    }
    req.actor = { id: user.id, role: user.role, departmentId: user.departmentId };
    return true;
  }
}
