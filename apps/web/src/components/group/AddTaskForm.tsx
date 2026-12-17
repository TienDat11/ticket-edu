'use client';

import { useActionState } from 'react';
import { createTaskAction, type ActionState } from '@/app/(app)/nhom/[id]/actions';
import type { GroupMember } from '@/app/(app)/nhom/[id]/types';
import { Alert, Button, Field, Select, type SelectOption } from '@/ui';

const INITIAL_STATE: ActionState = { ok: false, message: null, fields: {} };

const SIZE_OPTIONS: readonly SelectOption[] = [
  { value: '1', label: '1 — Nhỏ' },
  { value: '2', label: '2 — Vừa' },
  { value: '3', label: '3 — Lớn' },
];

type Props = {
  groupId: number;
  members: readonly GroupMember[];
};

export function AddTaskForm({ groupId, members }: Props) {
  const [state, formAction, pending] = useActionState(createTaskAction, INITIAL_STATE);
  const memberOptions: SelectOption[] = [
    { value: '', label: 'Chưa phân công' },
    ...members.map((m) => ({ value: String(m.userId), label: m.displayName })),
  ];

  return (
    <form action={formAction} className="card">
      <h3>Thêm việc</h3>
      <input type="hidden" name="groupId" value={String(groupId)} />
      {state.message !== null && (
        <Alert tone={state.ok ? 'success' : 'error'}>{state.message}</Alert>
      )}
      <Field label="Tên việc" name="title" required maxLength={200} error={state.fields.title} />
      <div className="rowBetween">
        <div style={{ flex: '1 1 200px' }}>
          <Select label="Người nhận" name="assigneeId" options={memberOptions} defaultValue="" />
        </div>
        <div style={{ flex: '1 1 160px' }}>
          <Select label="Độ lớn" name="size" options={SIZE_OPTIONS} defaultValue="1" />
        </div>
      </div>
      <Button type="submit" variant="secondary" busy={pending} busyLabel="Đang thêm…">
        Thêm việc
      </Button>
    </form>
  );
}
