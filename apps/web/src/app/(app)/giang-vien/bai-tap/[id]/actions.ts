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

export type ArchivePreviewData = {
  text: string;
  previewSha256: string;
  replaced: number;
};

export type ArchivePreviewState = {
  ok: boolean;
  message: string | null;
  preview: ArchivePreviewData | null;
};

export type ArchivePublishState = {
  ok: boolean;
  stale: boolean;
  message: string | null;
};

const UNAVAILABLE_MESSAGE = 'Chưa chạy được chấm nháp, bạn vẫn chấm tay được';
const STALE_PREVIEW_MESSAGE = 'Bài đã đổi từ lúc bạn xem, xem lại bản ẩn danh';

function readStr(formData: FormData, key: string): string {
  const raw = formData.get(key);
  return typeof raw === 'string' ? raw : '';
}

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

export async function previewArchiveAction(
  _prev: ArchivePreviewState,
  formData: FormData,
): Promise<ArchivePreviewState> {
  const submissionId = Number(readStr(formData, 'submissionId'));
  if (!Number.isInteger(submissionId) || submissionId <= 0) {
    return { ok: false, message: 'Mã bài nộp không hợp lệ.', preview: null };
  }

  try {
    const preview = await authedFetch<ArchivePreviewData>(
      `/submissions/${submissionId}/archive/preview`,
      { method: 'POST' },
    );
    return { ok: true, message: null, preview };
  } catch (err) {
    if (err instanceof ApiError) {
      return { ok: false, message: err.message, preview: null };
    }
    throw err;
  }
}

export async function publishArchiveAction(
  _prev: ArchivePublishState,
  formData: FormData,
): Promise<ArchivePublishState> {
  const assignmentId = Number(readStr(formData, 'assignmentId'));
  const submissionId = Number(readStr(formData, 'submissionId'));
  const previewSha256 = readStr(formData, 'previewSha256');
  const gradeBand = readStr(formData, 'gradeBand');

  try {
    await authedFetch(`/submissions/${submissionId}/archive/publish`, {
      method: 'POST',
      body: JSON.stringify({ previewSha256, gradeBand }),
    });
    if (Number.isInteger(assignmentId) && assignmentId > 0) {
      revalidatePath(`/giang-vien/bai-tap/${assignmentId}`);
    }
    return { ok: true, stale: false, message: 'Đã công bố bài vào kho học liệu ẩn danh.' };
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 409 && err.code === 'preview_stale') {
        return { ok: false, stale: true, message: STALE_PREVIEW_MESSAGE };
      }
      return { ok: false, stale: false, message: err.message };
    }
    throw err;
  }
}
