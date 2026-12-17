'use server';

import { revalidatePath } from 'next/cache';
import { ApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { authedFetch } from '@/lib/session';

export type SubmitFormState = {
  ok: boolean;
  conflict: boolean;
  message: string | null;
  fields: Record<string, string>;
  version: number | null;
};

type SubmissionOut = {
  id: number;
  version: number;
  late: boolean;
  status: 'SUBMITTED' | 'GRADED' | 'ARCHIVED';
  text: string;
  submittedAt: string;
};

const CONFLICT_MESSAGE = 'Bài đã được sửa ở nơi khác. Tải lại để xem bản mới nhất.';

function readStr(formData: FormData, key: string): string {
  const raw = formData.get(key);
  return typeof raw === 'string' ? raw : '';
}

export async function submitAssignmentAction(
  _prev: SubmitFormState,
  formData: FormData,
): Promise<SubmitFormState> {
  const assignmentId = Number(readStr(formData, 'assignmentId'));
  const text = readStr(formData, 'text');
  const versionRaw = readStr(formData, 'version').trim();
  const headers: Record<string, string> = {};
  if (versionRaw !== '') {
    headers['if-match'] = versionRaw;
  }

  try {
    const res = await authedFetch<SubmissionOut>(`/assignments/${assignmentId}/submissions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ text }),
    });
    revalidatePath('/');
    revalidatePath(`/bai-tap/${assignmentId}`);
    return {
      ok: true,
      conflict: false,
      message: `Đã nộp lúc ${formatDateTime(res.submittedAt)}`,
      fields: {},
      version: res.version,
    };
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 409 && err.code === 'version_conflict') {
        return {
          ok: false,
          conflict: true,
          message: CONFLICT_MESSAGE,
          fields: {},
          version: null,
        };
      }
      if (err.status === 400) {
        return {
          ok: false,
          conflict: false,
          message: Object.keys(err.fields).length > 0 ? null : err.message,
          fields: err.fields,
          version: null,
        };
      }
      return {
        ok: false,
        conflict: false,
        message: err.message,
        fields: err.fields,
        version: null,
      };
    }
    throw err;
  }
}
