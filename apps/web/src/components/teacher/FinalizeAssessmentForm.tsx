'use client';

import { useActionState, type SyntheticEvent } from 'react';
import { finalizeAssessmentAction } from '@/app/(app)/giang-vien/cham/[id]/actions';
import { INITIAL_FORM_STATE } from '@/lib/form-state';
import { Alert, Button } from '@/ui';

const CONFIRM_FINALIZE = 'Sau khi chốt, sinh viên sẽ thấy điểm và bạn không sửa được nữa';

type Props = {
  assessmentId: number;
  assignmentId: number;
  pendingCount: number;
  isFinalized: boolean;
};

export function FinalizeAssessmentForm({
  assessmentId,
  assignmentId,
  pendingCount,
  isFinalized,
}: Props) {
  const [state, formAction, pending] = useActionState(finalizeAssessmentAction, INITIAL_FORM_STATE);

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    if (!window.confirm(CONFIRM_FINALIZE)) {
      event.preventDefault();
    }
  }

  if (isFinalized) {
    return (
      <div className="notice">
        Bản chấm đã được chốt điểm. Sinh viên đã có thể xem điểm của mình.
      </div>
    );
  }

  const pendingLabel =
    pendingCount > 0
      ? `Còn ${pendingCount} mục chưa duyệt`
      : 'Tất cả các mục đã được duyệt, sẵn sàng chốt điểm.';

  return (
    <form action={formAction} onSubmit={handleSubmit} className="finalizeBar">
      <input type="hidden" name="assessmentId" value={String(assessmentId)} />
      <input type="hidden" name="assignmentId" value={String(assignmentId)} />
      {state.message !== null && (
        <Alert tone={state.ok ? 'success' : 'error'}>{state.message}</Alert>
      )}
      <div className="finalizeRow">
        <div className="finalizeText">
          <span className="finalizeLabel">Chốt điểm bản chấm</span>
          <strong>{pendingLabel}</strong>
        </div>
        <Button
          type="submit"
          variant="primary"
          disabled={pendingCount > 0}
          busy={pending}
          busyLabel="Đang chốt điểm…"
        >
          Chốt điểm
        </Button>
      </div>
    </form>
  );
}
