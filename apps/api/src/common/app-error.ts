import { ERRORS, type ErrorBody, type ErrorCodeValue } from '#src/common/error-codes';

/**
 * Lỗi nghiệp vụ ném từ service. Không phụ thuộc Nest: ErrorsFilter (T4) đổi nó thành HTTP.
 * Status và câu thông báo lấy từ bảng ERRORS, nên service chỉ cần nói "lỗi gì".
 */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCodeValue,
    readonly details?: Record<string, unknown>,
  ) {
    super(ERRORS[code].message);
  }

  get status(): number {
    return ERRORS[this.code].status;
  }

  toBody(): ErrorBody {
    return this.details === undefined
      ? { code: this.code, message: this.message }
      : { code: this.code, message: this.message, details: this.details };
  }
}
