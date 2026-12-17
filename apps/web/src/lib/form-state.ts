import { ApiError } from '@/lib/api-client';

// Kết quả một server action, dùng chung cho mọi form với useActionState.
export type FormState = {
  ok: boolean;
  message: string | null; // câu tiếng Việt hiện trong <Alert>; null = chưa gửi
  fields: Record<string, string>; // lỗi theo từng ô, hiện dưới ô đó
};

export const INITIAL_FORM_STATE: FormState = { ok: false, message: null, fields: {} };

export function okState(message: string): FormState {
  return { ok: true, message, fields: {} };
}

/** Đổi lỗi thành trạng thái form. Lỗi lạ (bug) vẫn ném ra để error.tsx bắt. */
export function toFormState(err: unknown): FormState {
  if (err instanceof ApiError) {
    return { ok: false, message: err.message, fields: err.fields };
  }
  throw err;
}
