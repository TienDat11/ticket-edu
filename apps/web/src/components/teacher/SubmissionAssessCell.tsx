'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import {
  startAssessmentAction,
  type DraftActionState,
} from '@/app/(app)/giang-vien/bai-tap/[id]/actions';
import type { LatestAssessment } from '@/app/(app)/giang-vien/types';
import { Alert, Button } from '@/ui';

const INITIAL_DRAFT_STATE: DraftActionState = {
  ok: false,
  message: null,
  aiUnavailable: false,
};

type Props = {
  assignmentId: number;
  submissionId: number;
  submissionStatus: 'SUBMITTED' | 'GRADED' | 'ARCHIVED';
  latestAssessment: LatestAssessment | null;
  isPrimaryRow: boolean;
};

function CreateAssessmentForms({
  assignmentId,
  submissionId,
  isPrimaryRow,
}: {
  assignmentId: number;
  submissionId: number;
  isPrimaryRow: boolean;
}) {
  const [draftState, draftAction, draftPending] = useActionState(
    startAssessmentAction,
    INITIAL_DRAFT_STATE,
  );
  const [manualState, manualAction, manualPending] = useActionState(
    startAssessmentAction,
    INITIAL_DRAFT_STATE,
  );

  const aiDown = draftState.aiUnavailable;
  const errMessage = draftState.message ?? manualState.message;
  const draftVariant = isPrimaryRow && !aiDown ? 'primary' : 'secondary';
  const manualVariant = isPrimaryRow && aiDown ? 'primary' : 'secondary';

  return (
    <div className="stack">
      {errMessage !== null && <Alert tone="error">{errMessage}</Alert>}
      <div className="inlineActions">
        <form action={draftAction}>
          <input type="hidden" name="assignmentId" value={String(assignmentId)} />
          <input type="hidden" name="submissionId" value={String(submissionId)} />
          <input type="hidden" name="manual" value="0" />
          <Button
            type="submit"
            variant={draftVariant}
            busy={draftPending}
            busyLabel="Đang tạo nháp…"
          >
            Tạo bản chấm nháp
          </Button>
        </form>
        <form action={manualAction}>
          <input type="hidden" name="assignmentId" value={String(assignmentId)} />
          <input type="hidden" name="submissionId" value={String(submissionId)} />
          <input type="hidden" name="manual" value="1" />
          <Button type="submit" variant={manualVariant} busy={manualPending} busyLabel="Đang mở…">
            Chấm tay
          </Button>
        </form>
      </div>
    </div>
  );
}

export function SubmissionAssessCell({
  assignmentId,
  submissionId,
  submissionStatus,
  latestAssessment,
  isPrimaryRow,
}: Props) {
  if (latestAssessment !== null) {
    const cls = isPrimaryRow ? 'actionLink actionLinkPrimary' : 'actionLink';
    return (
      <Link href={`/giang-vien/cham/${latestAssessment.id}`} className={cls}>
        Mở bản chấm
      </Link>
    );
  }

  if (submissionStatus !== 'SUBMITTED') {
    return <span className="muted">Đã chốt điểm</span>;
  }

  return (
    <CreateAssessmentForms
      assignmentId={assignmentId}
      submissionId={submissionId}
      isPrimaryRow={isPrimaryRow}
    />
  );
}
