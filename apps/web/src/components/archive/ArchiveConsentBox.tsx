'use client';

import { useActionState, useRef, useState } from 'react';
import {
  toggleArchiveConsentAction,
  type ConsentFormState,
} from '@/app/(app)/bai-tap/[id]/actions';
import { Alert } from '@/ui';

const INITIAL_CONSENT_STATE: ConsentFormState = {
  ok: false,
  message: null,
  consent: null,
};

const WITHDRAW_CONFIRM = 'Bài sẽ bị gỡ khỏi kho ngay';

type Props = {
  assignmentId: number;
  submissionId: number;
  isArchived: boolean;
  initialConsent: boolean;
  consentedCount: number;
  requiredCount: number;
};

export function ArchiveConsentBox({
  assignmentId,
  submissionId,
  isArchived,
  initialConsent,
  consentedCount,
  requiredCount,
}: Props) {
  const [state, action, pending] = useActionState(
    toggleArchiveConsentAction,
    INITIAL_CONSENT_STATE,
  );
  const [pendingTarget, setPendingTarget] = useState<boolean | null>(null);
  const effectiveConsent = state.consent ?? initialConsent;
  const checked = pending && pendingTarget !== null ? pendingTarget : effectiveConsent;
  const formRef = useRef<HTMLFormElement>(null);
  const targetInputRef = useRef<HTMLInputElement>(null);

  function handleToggle(nextChecked: boolean) {
    if (!nextChecked && isArchived && !window.confirm(WITHDRAW_CONFIRM)) {
      return;
    }
    setPendingTarget(nextChecked);
    if (targetInputRef.current !== null) {
      targetInputRef.current.value = nextChecked ? '1' : '0';
    }
    formRef.current?.requestSubmit();
  }

  return (
    <div className="consentBlock">
      {state.message !== null && (
        <Alert tone={state.ok ? 'success' : 'error'}>{state.message}</Alert>
      )}
      <form ref={formRef} action={action}>
        <input type="hidden" name="assignmentId" value={String(assignmentId)} />
        <input type="hidden" name="submissionId" value={String(submissionId)} />
        <input ref={targetInputRef} type="hidden" name="consent" value={checked ? '1' : '0'} />
        <label className="checkboxRow">
          <input
            type="checkbox"
            checked={checked}
            disabled={pending}
            onChange={(e) => {
              handleToggle(e.target.checked);
            }}
          />
          <span>Đồng ý đưa bài (đã ẩn tên) vào kho cho khoá sau tham khảo</span>
        </label>
      </form>
      <p className="muted">
        Đã đồng ý: {consentedCount}/{requiredCount} tác giả.
      </p>
    </div>
  );
}
