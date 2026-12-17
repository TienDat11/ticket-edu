'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ApiError } from '@/lib/api-client';
import { authedFetch } from '@/lib/session';

export type DraftActionState = {
  ok: boolean;
  message: string | null;
  aiUnavailable: boolean;
};

const UNAVAILABLE_MESSAGE = 'Chưa chạy được chấm nháp, bạn vẫn chấm tay được';

export async function startAssessmentAction(
  _prev: DraftActionState,
  formData: FormData,
): Promise<DraftActionState> {
  const submissionId = Number(formData.get('submissionId'));
  const assignmentId = Number(formData.get('assignmentId'));
  const manual = formData.get('manual') === '1';

  if (!Number.isInteger(submissionId) || submissionId <= 0) {
    return { ok: false, message: 'Mã bài nộp không hợp lệ.', aiUnavailable: false };
  }

  let createdId: number | null = null;
  try {
    const query = manual ? '?manual=1' : '';
    const created = await authedFetch<{ id: number }>(
      `/submissions/${submissionId}/assessments${query}`,
      { method: 'POST' },
    );
    createdId = created.id;
  } catch (err) {
    if (err instanceof ApiError && err.status === 503) {
      return { ok: false, message: UNAVAILABLE_MESSAGE, aiUnavailable: true };
    }
    if (err instanceof ApiError) {
      return { ok: false, message: err.message, aiUnavailable: false };
    }
    throw err;
  }

  if (Number.isInteger(assignmentId) && assignmentId > 0) {
    revalidatePath(`/giang-vien/bai-tap/${assignmentId}`);
  }
  redirect(`/giang-vien/cham/${createdId}`);
}
