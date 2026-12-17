import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { z } from 'zod';
import { APP_ENV } from '#src/config/config.module';
import type { Env } from '#src/config/env';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import { Public } from '#src/common/public.decorator';
import { ActorDecorator } from '#src/common/actor.decorator';
import type { Actor } from '#src/access/permissions';
import { PrismaService } from '#src/prisma.service';
import { signToken, TOKEN_TTL_S } from '#src/auth/token';

const DevLoginSchema = z.object({ email: z.email() });

type LoginUser = {
  id: number;
  email: string;
  displayName: string;
  role: string;
  departmentId: number | null;
};

@Controller()
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_ENV) private readonly env: Env,
  ) {}

  /** Đăng nhập thử trên máy dev. Tắt bằng DEV_LOGIN=0 (khi đó route như không tồn tại). */
  @Public()
  @Post('auth/dev-login')
  @HttpCode(200)
  async devLogin(@Body() body: unknown): Promise<{ token: string; user: LoginUser }> {
    if (!this.env.DEV_LOGIN) {
      throw new AppError(ErrorCode.NOT_FOUND);
    }
    const { email } = DevLoginSchema.parse(body);
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, displayName: true, role: true, departmentId: true },
    });
    // Email lạ trả cùng một lỗi: không tiết lộ email nào có trong hệ thống.
    if (user === null) {
      throw new AppError(ErrorCode.UNAUTHENTICATED);
    }
    const exp = Math.floor(Date.now() / 1000) + TOKEN_TTL_S;
    return { token: signToken(user.id, this.env.AUTH_SECRET, exp), user };
  }

  @Get('me')
  async me(@ActorDecorator() actor: Actor): Promise<LoginUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: actor.id },
      select: { id: true, email: true, displayName: true, role: true, departmentId: true },
    });
    if (user === null) {
      throw new AppError(ErrorCode.UNAUTHENTICATED);
    }
    return user;
  }
}
