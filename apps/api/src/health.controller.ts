import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ErrorCode } from '#src/common/error-codes';
import { Public } from '#src/common/public.decorator';
import { PrismaService } from '#src/prisma.service';

@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Công khai (không cần token): dùng cho healthcheck của compose và e2e. */
  @Public()
  @Get('health')
  async health(): Promise<{ status: string }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'Không kết nối được cơ sở dữ liệu',
      });
    }
    return { status: 'ok' };
  }
}
