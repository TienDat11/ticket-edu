'use client';

import { useActionState, useState } from 'react';
import { submitAssignmentAction, type SubmitFormState } from '@/app/(app)/bai-tap/[id]/actions';
import { MIN_SUBMISSION_CHARS } from '@/lib/constants';
import { Alert, Button, TextArea } from '@/ui';

type Props = {
  assignmentId: number;
  initialText: string;
  initialVersion: number | null;
};

const INITIAL_SUBMIT_STATE: SubmitFormState = {
  ok: false,
  conflict: false,
  message: null,
  fields: {},
  version: null,
};

export function SubmissionForm({ assignmentId, initialText, initialVersion }: Props) {
  const [text, setText] = useState(initialText);
  const [state, formAction, pending] = useActionState(submitAssignmentAction, INITIAL_SUBMIT_STATE);

  const activeVersion = state.version ?? initialVersion;
  const buttonLabel = activeVersion === null ? 'Nộp bài' : 'Nộp lại';

  return (
    <form action={formAction} className="stack">
      <input type="hidden" name="assignmentId" value={String(assignmentId)} />
      <input
        type="hidden"
        name="version"
        value={activeVersion === null ? '' : String(activeVersion)}
      />
      <TextArea
        label="Bài làm"
        name="text"
        rows={8}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
        }}
        error={state.fields.text}
      />
      <p className="muted">{`Đã viết ${text.length}/${MIN_SUBMISSION_CHARS} ký tự tối thiểu`}</p>
      {state.message !== null && (
        <Alert tone={state.ok ? 'success' : 'error'}>{state.message}</Alert>
      )}
      <div className="inlineActions">
        {state.conflict ? (
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              window.location.reload();
            }}
          >
            Tải lại
          </Button>
        ) : (
          <Button type="submit" variant="primary" busy={pending} busyLabel="Đang nộp…">
            {buttonLabel}
          </Button>
        )}
      </div>
    </form>
  );
}
