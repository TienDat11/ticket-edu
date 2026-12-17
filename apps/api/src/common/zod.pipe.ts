import type { PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

/**
 * Đọc body/query bằng schema zod: sai dạng → ZodError, ErrorsFilter đổi thành 400 validation_error
 * với `details.fields` theo từng ô. Dùng cho route thay vì tự gọi `.parse()` trong controller.
 */
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    return this.schema.parse(value);
  }
}

/** Dạng viết tắt cho ngữ cảnh chỉ cần một biến thể: `@Body(ZodPipe(SomeSchema))`. */
export function zodPipe<T>(schema: ZodType<T>): ZodPipe<T> {
  return new ZodPipe(schema);
}
