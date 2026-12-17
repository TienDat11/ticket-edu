import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '#src/common/app-error';
import { ERRORS, ErrorCode, type ErrorBody, type ErrorCodeValue } from '#src/common/error-codes';

// Prisma P2025 = bản ghi không tồn tại. So theo mã để không import @prisma/client ở đây.
const PRISMA_NOT_FOUND_CODE = 'P2025';
const STATUS_TO_CODE: Readonly<Record<number, ErrorCodeValue>> = {
  [HttpStatus.BAD_REQUEST]: 'validation_error',
  [HttpStatus.UNAUTHORIZED]: 'unauthenticated',
  [HttpStatus.FORBIDDEN]: 'forbidden',
  [HttpStatus.NOT_FOUND]: 'not_found',
  [HttpStatus.CONFLICT]: 'conflict',
  [HttpStatus.TOO_MANY_REQUESTS]: 'rate_limited',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'service_unavailable',
};

function bodyOf(code: ErrorCodeValue, details?: Record<string, unknown>): ErrorBody {
  const message = ERRORS[code].message;
  return details === undefined ? { code, message } : { code, message, details };
}

function statusOf(code: ErrorCodeValue): number {
  return ERRORS[code].status;
}

function hasPrismaCode(err: unknown, code: string): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === code;
}

function zodFields(err: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || '_';
    fields[key] = issue.message;
  }
  return fields;
}

/**
 * Một dạng lỗi duy nhất cho mọi route. Đăng ký bằng APP_FILTER trong AppModule.
 * Không bao giờ trả stack trace hay tên bảng.
 */
@Catch()
export class ErrorsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ErrorsFilter.name);

  catch(err: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();

    if (err instanceof AppError) {
      res.status(err.status).json(err.toBody());
      return;
    }

    if (err instanceof ZodError) {
      res
        .status(HttpStatus.BAD_REQUEST)
        .json(bodyOf(ErrorCode.VALIDATION_ERROR, { fields: zodFields(err) }));
      return;
    }

    if (hasPrismaCode(err, PRISMA_NOT_FOUND_CODE)) {
      res.status(HttpStatus.NOT_FOUND).json(bodyOf(ErrorCode.NOT_FOUND));
      return;
    }

    if (err instanceof HttpException) {
      const status = err.getStatus();
      const code = STATUS_TO_CODE[status] ?? ErrorCode.INTERNAL_ERROR;
      res.status(statusOf(code)).json(bodyOf(code));
      return;
    }

    this.logger.error(err instanceof Error ? err.stack : String(err));
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json(bodyOf(ErrorCode.INTERNAL_ERROR));
  }
}
