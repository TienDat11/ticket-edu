'use server';

import { revalidatePath } from 'next/cache';
import { INITIAL_FORM_STATE, okState, toFormState, type FormState } from '@/lib/form-state';
import { authedFetch } from '@/lib/session';

function readTextField(formData: FormData, key: string): string {
  const val = formData.get(key);
  return typeof val === 'string' ? val.trim() : '';
}

function buildDecidePayload(
  formData: FormData,
): { ok: true; payload: Record<string, unknown> } | { ok: false; state: FormState } {
  const decision = readTextField(formData, 'decision');
  const rawPoints = readTextField(formData, 'finalPoints');
  const teacherNote = readTextField(formData, 'teacherNote');
  const payload: Record<string, unknown> = { decision };

  if (decision !== 'ACCEPTED') {
    const parsed = Number(rawPoints.replace(',', '.'));
    if (rawPoints === '' || Number.isNaN(parsed)) {
      return {
        ok: false,
        state: {
          ...INITIAL_FORM_STATE,
          fields: { finalPoints: 'Vui lòng nhập điểm hợp lệ.' },
        },
      };
    }
    payload.finalPoints = parsed;
  }
  if (teacherNote !== '') {
    payload.teacherNote = teacherNote;
  }
  return { ok: true, payload };
}

export async function decideAssessmentItemAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const assessmentId = Number(formData.get('assessmentId'));
  const itemId = Number(formData.get('itemId'));
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return { ...INITIAL_FORM_STATE, message: 'Mục chấm không hợp lệ.' };
  }

  const built = buildDecidePayload(formData);
  if (!built.ok) {
    return built.state;
  }

  try {
    await authedFetch(`/assessment-items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(built.payload),
    });
  } catch (err) {
    return toFormState(err);
  }

  if (Number.isInteger(assessmentId) && assessmentId > 0) {
    revalidatePath(`/giang-vien/cham/${assessmentId}`);
  }
  revalidatePath('/giang-vien/hang-cho');
  return okState('Đã lưu quyết định chấm.');
}

export async function finalizeAssessmentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const assessmentId = Number(formData.get('assessmentId'));
  const assignmentId = Number(formData.get('assignmentId'));

  if (!Number.isInteger(assessmentId) || assessmentId <= 0) {
    return { ...INITIAL_FORM_STATE, message: 'Mã bản chấm không hợp lệ.' };
  }

  try {
    await authedFetch(`/assessments/${assessmentId}/finalize`, {
      method: 'POST',
    });
  } catch (err) {
    return toFormState(err);
  }

  revalidatePath(`/giang-vien/cham/${assessmentId}`);
  revalidatePath('/giang-vien/hang-cho');
  revalidatePath('/giang-vien');
  if (Number.isInteger(assignmentId) && assignmentId > 0) {
    revalidatePath(`/giang-vien/bai-tap/${assignmentId}`);
  }
  return okState('Đã chốt điểm.');
}
