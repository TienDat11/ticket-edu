'use client';

import { useActionState, useState } from 'react';
import {
  previewArchiveAction,
  publishArchiveAction,
  type ArchivePreviewData,
  type ArchivePreviewState,
  type ArchivePublishState,
} from '@/app/(app)/giang-vien/bai-tap/[id]/actions';
import { GRADE_BAND_LABEL } from '@/lib/constants';
import { formatNumber } from '@/lib/format';
import { Alert, Button, Select, type SelectOption } from '@/ui';

const INITIAL_PREVIEW_STATE: ArchivePreviewState = {
  ok: false,
  message: null,
  preview: null,
};

const INITIAL_PUBLISH_STATE: ArchivePublishState = {
  ok: false,
  stale: false,
  message: null,
};

const GRADE_BAND_OPTIONS: readonly SelectOption[] = [
  { value: 'GIOI', label: GRADE_BAND_LABEL.GIOI },
  { value: 'KHA', label: GRADE_BAND_LABEL.KHA },
  { value: 'TB', label: GRADE_BAND_LABEL.TB },
];

type Props = {
  assignmentId: number;
  submissionId: number;
  submissionStatus: 'SUBMITTED' | 'GRADED' | 'ARCHIVED';
};

function PublishPreviewBox({
  assignmentId,
  submissionId,
  preview,
  onReloadPreview,
  reloadPending,
}: {
  assignmentId: number;
  submissionId: number;
  preview: ArchivePreviewData;
  onReloadPreview: (formData: FormData) => void;
  reloadPending: boolean;
}) {
  const [publishState, publishAction, publishPending] = useActionState(
    publishArchiveAction,
    INITIAL_PUBLISH_STATE,
  );
  const [gradeBand, setGradeBand] = useState('GIOI');

  return (
    <div className="stack">
      <p className="muted">Đã ẩn và thay {formatNumber(preview.replaced)} vị trí tên tác giả.</p>
      <pre className="codePreview">{preview.text}</pre>
      {publishState.message !== null && (
        <Alert tone={publishState.ok ? 'success' : 'error'}>{publishState.message}</Alert>
      )}
      {publishState.stale && (
        <form action={onReloadPreview}>
          <input type="hidden" name="submissionId" value={String(submissionId)} />
          <Button type="submit" variant="secondary" busy={reloadPending} busyLabel="Đang tải lại…">
            Xem lại
          </Button>
        </form>
      )}
      {!publishState.ok && (
        <form action={publishAction} className="formStack">
          <input type="hidden" name="assignmentId" value={String(assignmentId)} />
          <input type="hidden" name="submissionId" value={String(submissionId)} />
          <input type="hidden" name="previewSha256" value={preview.previewSha256} />
          <Select
            label="Xếp loại bài kho"
            name="gradeBand"
            options={GRADE_BAND_OPTIONS}
            value={gradeBand}
            onChange={(e) => {
              setGradeBand(e.target.value);
            }}
          />
          <div className="formFoot">
            <Button
              type="submit"
              variant="secondary"
              busy={publishPending}
              busyLabel="Đang công bố…"
            >
              Công bố vào kho
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export function ArchivePublishCell({ assignmentId, submissionId, submissionStatus }: Props) {
  const [previewState, previewAction, previewPending] = useActionState(
    previewArchiveAction,
    INITIAL_PREVIEW_STATE,
  );

  if (submissionStatus === 'SUBMITTED') {
    return <span className="muted">Chờ chấm điểm</span>;
  }

  return (
    <div className="stack">
      {previewState.message !== null && <Alert tone="error">{previewState.message}</Alert>}
      {previewState.preview === null ? (
        <form action={previewAction}>
          <input type="hidden" name="submissionId" value={String(submissionId)} />
          <Button type="submit" variant="secondary" busy={previewPending} busyLabel="Đang ẩn danh…">
            Xem bản ẩn danh
          </Button>
        </form>
      ) : (
        <PublishPreviewBox
          key={previewState.preview.previewSha256}
          assignmentId={assignmentId}
          submissionId={submissionId}
          preview={previewState.preview}
          onReloadPreview={previewAction}
          reloadPending={previewPending}
        />
      )}
    </div>
  );
}
