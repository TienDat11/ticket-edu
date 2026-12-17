import { z } from 'zod';
import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import type { Criterion } from '#src/assessments/ai-client';

/** Rubric lưu trong assignments.rubric; đã được kiểm khi tạo bài tập, đọc ra phải parses được. */
const CriterionSchema = z.object({
  key: z.string().min(1).max(40),
  title: z.string().min(1).max(200),
  description: z.string().max(2000),
  max_points: z.number().positive().max(100),
  scope: z.enum(['group', 'individual']),
});

export const RubricSchema = z.array(CriterionSchema);
export type Rubric = Criterion[];

/** Đọc rubric từ DB; dữ liệu lỗi thì đây là lỗi máy chủ, không phải lỗi phía người dùng. */
export function parseRubric(raw: unknown): Rubric {
  const parsed = RubricSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(ErrorCode.INTERNAL_ERROR);
  }
  return parsed.data;
}

/** Điểm tối đa của một tiêu chí theo khoá; dùng khi giảng viên sửa mục. */
export function maxPointsOf(rubric: Rubric, criterionKey: string): number | null {
  const criterion = rubric.find((row) => {
    const { key } = row;
    return key === criterionKey;
  });
  return criterion === undefined ? null : criterion.max_points;
}
