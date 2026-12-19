'use client';

import { useActionState } from 'react';
import { updateTaskAction, type ActionState } from '@/app/(app)/nhom/[id]/actions';
import { memberNameOf, type GroupMember, type TaskItem } from '@/app/(app)/nhom/[id]/types';
import { TASK_STATUS_LABEL, TASK_TRANSITIONS, type TaskStatusKey } from '@/lib/constants';
import { formatNumber } from '@/lib/format';
import { Alert, Button, Select, type SelectOption } from '@/ui';

const INITIAL_STATE: ActionState = { ok: false, message: null, fields: {} };

const COLUMNS: readonly TaskStatusKey[] = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];

function transitionOptions(from: TaskStatusKey): SelectOption[] {
  return TASK_TRANSITIONS[from].map((next) => ({
    value: next,
    label: TASK_STATUS_LABEL[next],
  }));
}

type CardProps = {
  task: TaskItem;
  members: readonly GroupMember[];
  canEdit: boolean;
  canAssign: boolean;
};

function TaskCard({ task, members, canEdit, canAssign }: CardProps) {
  const [state, formAction, pending] = useActionState(updateTaskAction, INITIAL_STATE);
  const nextOptions = transitionOptions(task.status);
  const assigneeOptions: SelectOption[] = [
    { value: '', label: 'Chưa phân công' },
    ...members.map((m) => ({ value: String(m.userId), label: m.displayName })),
  ];

  return (
    <article className="taskCard">
      <h4 className="taskTitle">{task.title}</h4>
      <dl className="taskFacts">
        <div>
          <dt>Người nhận</dt>
          <dd>{memberNameOf(members, task.assigneeId)}</dd>
        </div>
        <div>
          <dt>Độ lớn</dt>
          <dd>{formatNumber(task.size)}</dd>
        </div>
      </dl>
      {canEdit && (
        <form action={formAction} className="taskForm">
          <input type="hidden" name="groupId" value={String(task.groupId)} />
          <input type="hidden" name="taskId" value={String(task.id)} />
          <input type="hidden" name="version" value={String(task.version)} />
          {state.message !== null && !state.ok && <Alert tone="error">{state.message}</Alert>}
          {canAssign && (
            <Select
              label="Người nhận"
              name="assigneeId"
              options={assigneeOptions}
              defaultValue={task.assigneeId === null ? '' : String(task.assigneeId)}
            />
          )}
          <Select
            label="Chuyển sang"
            name="status"
            options={nextOptions}
            defaultValue={nextOptions[0]?.value ?? ''}
          />
          <Button type="submit" variant="secondary" busy={pending} busyLabel="Đang lưu…">
            Cập nhật việc
          </Button>
        </form>
      )}
    </article>
  );
}

type BoardProps = {
  tasks: readonly TaskItem[];
  members: readonly GroupMember[];
  isLocked: boolean;
  currentUserId: number;
  isLeaderOrTeacher: boolean;
};

export function TaskBoard({
  tasks,
  members,
  isLocked,
  currentUserId,
  isLeaderOrTeacher,
}: BoardProps) {
  return (
    <div className="board">
      {COLUMNS.map((status) => {
        const label = TASK_STATUS_LABEL[status];
        const inColumn = tasks.filter((t) => t.status === status);
        return (
          <section key={status} aria-label={label} className="boardColumn">
            <h3>
              <span>{label}</span>
              <span className="boardCount">{formatNumber(inColumn.length)}</span>
            </h3>
            {inColumn.length === 0 ? (
              <p className="boardEmpty">Chưa có việc ở cột này.</p>
            ) : (
              <div className="boardCards">
                {inColumn.map((task) => {
                  const canEdit =
                    !isLocked && (isLeaderOrTeacher || task.assigneeId === currentUserId);
                  return (
                    <TaskCard
                      key={task.id}
                      task={task}
                      members={members}
                      canEdit={canEdit}
                      canAssign={!isLocked && isLeaderOrTeacher}
                    />
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
