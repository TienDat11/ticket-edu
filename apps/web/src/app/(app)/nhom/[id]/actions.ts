'use server';

import { revalidatePath } from 'next/cache';
import { ApiError } from '@/lib/api-client';
import { authedFetch } from '@/lib/session';
import {
  memberNameOf,
  type EvidenceItem,
  type GroupView,
  type TaskItem,
} from '@/app/(app)/nhom/[id]/types';

export type ActionState = {
  ok: boolean;
  message: string | null;
  fields: Record<string, string>;
};

export type EvidenceActionState = {
  ok: boolean;
  message: string | null;
  fields: Record<string, string>;
  duplicateExistingId: number | null;
  duplicateFallback: { authorName: string; createdAt: string } | null;
};

const TASK_CONFLICT_MSG = 'Việc này vừa được cập nhật ở nơi khác. Đã tải lại bản mới nhất.';

function readStr(formData: FormData, key: string): string {
  const raw = formData.get(key);
  return typeof raw === 'string' ? raw : '';
}

function toActionError(err: unknown): ActionState {
  if (err instanceof ApiError) {
    return {
      ok: false,
      message: Object.keys(err.fields).length > 0 ? null : err.message,
      fields: err.fields,
    };
  }
  throw err;
}

export async function createTaskAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const groupId = Number(readStr(formData, 'groupId'));
  const title = readStr(formData, 'title').trim();
  const assigneeRaw = readStr(formData, 'assigneeId').trim();
  const sizeRaw = Number(readStr(formData, 'size') || '1');

  if (title === '') {
    return { ok: false, message: null, fields: { title: 'Vui lòng nhập tên việc.' } };
  }

  const payload: Record<string, unknown> = {
    title,
    size: sizeRaw === 2 || sizeRaw === 3 ? sizeRaw : 1,
  };
  if (assigneeRaw !== '') {
    payload.assigneeId = Number(assigneeRaw);
  }

  try {
    await authedFetch<TaskItem>(`/groups/${groupId}/tasks`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    revalidatePath(`/nhom/${groupId}`);
    return { ok: true, message: 'Đã thêm việc mới.', fields: {} };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateTaskAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const groupId = Number(readStr(formData, 'groupId'));
  const taskId = Number(readStr(formData, 'taskId'));
  const version = readStr(formData, 'version').trim();
  const nextStatus = readStr(formData, 'status').trim();
  const hasAssigneeField = formData.has('assigneeId');
  const assigneeRaw = readStr(formData, 'assigneeId').trim();

  const payload: Record<string, unknown> = {};
  if (nextStatus !== '') {
    payload.status = nextStatus;
  }
  if (hasAssigneeField) {
    payload.assigneeId = assigneeRaw === '' ? null : Number(assigneeRaw);
  }

  try {
    await authedFetch<TaskItem>(`/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'if-match': version },
      body: JSON.stringify(payload),
    });
    revalidatePath(`/nhom/${groupId}`);
    return { ok: true, message: null, fields: {} };
  } catch (err) {
    if (err instanceof ApiError && err.status === 409 && err.code === 'version_conflict') {
      revalidatePath(`/nhom/${groupId}`);
      return { ok: false, message: TASK_CONFLICT_MSG, fields: {} };
    }
    return toActionError(err);
  }
}

async function loadDuplicateFallback(
  groupId: number,
  existingId: number | null,
): Promise<{ authorName: string; createdAt: string } | null> {
  if (existingId === null) {
    return null;
  }
  try {
    const [group, list] = await Promise.all([
      authedFetch<GroupView>(`/groups/${groupId}`),
      authedFetch<EvidenceItem[]>(`/groups/${groupId}/evidence`),
    ]);
    const row = list.find((item) => item.id === existingId);
    if (row === undefined) {
      return null;
    }
    return {
      authorName: memberNameOf(group.members, row.authorId),
      createdAt: row.createdAt,
    };
  } catch {
    return null;
  }
}

function readExistingId(details: Record<string, unknown>): number | null {
  return typeof details.existingId === 'number' ? details.existingId : null;
}

export async function createEvidenceAction(
  _prev: EvidenceActionState,
  formData: FormData,
): Promise<EvidenceActionState> {
  const groupId = Number(readStr(formData, 'groupId'));
  const kind = readStr(formData, 'kind').trim() || 'NOTE';
  const body = readStr(formData, 'body').trim();
  const taskRaw = readStr(formData, 'taskId').trim();

  if (body === '') {
    return {
      ok: false,
      message: null,
      fields: { body: 'Vui lòng nhập nội dung minh chứng.' },
      duplicateExistingId: null,
      duplicateFallback: null,
    };
  }

  const payload: Record<string, unknown> = { kind, body };
  if (taskRaw !== '') {
    payload.taskId = Number(taskRaw);
  }

  try {
    await authedFetch<EvidenceItem>(`/groups/${groupId}/evidence`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    revalidatePath(`/nhom/${groupId}`);
    return {
      ok: true,
      message: 'Đã ghi minh chứng.',
      fields: {},
      duplicateExistingId: null,
      duplicateFallback: null,
    };
  } catch (err) {
    if (err instanceof ApiError && err.status === 409 && err.code === 'duplicate_evidence') {
      const existingId = readExistingId(err.details);
      const fallback = await loadDuplicateFallback(groupId, existingId);
      return {
        ok: false,
        message: err.message,
        fields: {},
        duplicateExistingId: existingId,
        duplicateFallback: fallback,
      };
    }
    const base = toActionError(err);
    return { ...base, duplicateExistingId: null, duplicateFallback: null };
  }
}

export async function ackEvidenceAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const groupId = Number(readStr(formData, 'groupId'));
  const evidenceId = Number(readStr(formData, 'evidenceId'));
  const verdict = readStr(formData, 'verdict') === 'DISPUTE' ? 'DISPUTE' : 'CONFIRM';
  const note = readStr(formData, 'note').trim();

  const payload: Record<string, unknown> = { verdict };
  if (note !== '') {
    payload.note = note;
  }

  try {
    await authedFetch<EvidenceItem>(`/evidence/${evidenceId}/ack`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    revalidatePath(`/nhom/${groupId}`);
    return { ok: true, message: null, fields: {} };
  } catch (err) {
    return toActionError(err);
  }
}
