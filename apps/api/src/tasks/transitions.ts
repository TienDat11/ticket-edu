import type { ErrorCodeValue } from '#src/common/error-codes';

/**
 * Luật chuyển trạng thái của một việc trong nhóm. Hàm thuần, không Nest, không DB:
 * service đọc trạng thái hiện tại rồi hỏi hàm này; web (T15) chép đúng bảng này sang
 * `apps/web/src/lib/constants.ts` để chỉ hiện những bước hợp lệ.
 */

export type TaskStatusValue = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';

export const TASK_STATUSES: readonly TaskStatusValue[] = [
  'TODO',
  'IN_PROGRESS',
  'IN_REVIEW',
  'DONE',
];

/** Bước đi được từ mỗi trạng thái. Đổi bảng này là đổi luật của cả hệ thống. */
export const TASK_TRANSITIONS: Readonly<Record<TaskStatusValue, readonly TaskStatusValue[]>> = {
  TODO: ['IN_PROGRESS'],
  IN_PROGRESS: ['IN_REVIEW', 'TODO'],
  IN_REVIEW: ['DONE', 'IN_PROGRESS'],
  DONE: ['IN_REVIEW'],
};

/**
 * `null` = được phép chuyển. Khác `null` = mã lỗi nghiệp vụ để service ném AppError.
 * Bắt đầu làm việc mà chưa có người nhận thì chặn trước cả khi xét bảng.
 */
export function checkTaskTransition(
  from: TaskStatusValue,
  to: TaskStatusValue,
  hasAssignee: boolean,
): ErrorCodeValue | null {
  if (from === to) {
    return 'invalid_transition';
  }
  if (!TASK_TRANSITIONS[from].includes(to)) {
    return 'invalid_transition';
  }
  if (to === 'IN_PROGRESS' && !hasAssignee) {
    return 'assignee_required';
  }
  return null;
}

/** Các bước hợp lệ từ một trạng thái, để giao diện chỉ hiện lựa chọn đúng. */
export function allowedTransitions(from: TaskStatusValue): readonly TaskStatusValue[] {
  return TASK_TRANSITIONS[from];
}
