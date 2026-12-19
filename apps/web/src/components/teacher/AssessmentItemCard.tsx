'use client';

import { useActionState, useState } from 'react';
import { decideAssessmentItemAction } from '@/app/(app)/giang-vien/cham/[id]/actions';
import { formatCitationLabel, type AssessmentItemView } from '@/app/(app)/giang-vien/types';
import { ITEM_DECISION_LABEL, REVIEW_REASON_LABEL, labelOf } from '@/lib/constants';
import { INITIAL_FORM_STATE } from '@/lib/form-state';
import { formatNumber, formatPoints } from '@/lib/format';
import { Alert, Button, Field, StatusBadge, TextArea } from '@/ui';

function ItemHeader({ item }: { item: AssessmentItemView }) {
  const suggestedText =
    item.suggestedPoints === null
      ? 'Chưa có điểm nháp'
      : formatPoints(item.suggestedPoints, item.maxPoints);
  const finalText =
    item.finalPoints === null ? null : formatPoints(item.finalPoints, item.maxPoints);
  const targetLabel = item.member !== null ? item.member.name : 'Tiêu chí chung cả nhóm';

  return (
    <div className="cardHead">
      <div className="cardHeadText">
        <h3 className="cardTitle">
          {item.title} — {targetLabel}
        </h3>
        <p className="cardLede">
          Điểm nháp: <strong>{suggestedText}</strong> · Độ tin cậy:{' '}
          {formatNumber(item.confidence, 2)}
          {finalText !== null && (
            <>
              {' '}
              · Điểm chốt: <strong>{finalText}</strong>
            </>
          )}
        </p>
      </div>
      <StatusBadge
        label={labelOf(ITEM_DECISION_LABEL, item.decision)}
        tone={item.decision === 'PENDING' ? 'error' : 'success'}
      />
    </div>
  );
}

function ItemMeta({ item }: { item: AssessmentItemView }) {
  const hasNote = item.teacherNote !== null && item.teacherNote !== '';
  return (
    <div className="stack">
      <ItemHeader item={item} />
      {item.rationale !== '' && <p className="prose">{item.rationale}</p>}
      {item.citations.length > 0 && (
        <p className="muted">
          Trích dẫn: {item.citations.map((citation) => formatCitationLabel(citation)).join('; ')}
        </p>
      )}
      {item.reasons.length > 0 && (
        <ul className="reasonList">
          {item.reasons.map((reason) => (
            <li key={reason}>{labelOf(REVIEW_REASON_LABEL, reason)}</li>
          ))}
        </ul>
      )}
      {hasNote && <p className="muted">Nhận xét giảng viên: {item.teacherNote}</p>}
    </div>
  );
}

function PointsEditorForm({
  assessmentId,
  item,
  mode,
  onCancel,
}: {
  assessmentId: number;
  item: AssessmentItemView;
  mode: 'EDITED' | 'MANUAL';
  onCancel: () => void;
}) {
  const [state, formAction, pending] = useActionState(
    decideAssessmentItemAction,
    INITIAL_FORM_STATE,
  );
  const initialPoints = item.finalPoints ?? item.suggestedPoints ?? 0;

  return (
    <form action={formAction} className="formStack editorPanel">
      <input type="hidden" name="assessmentId" value={String(assessmentId)} />
      <input type="hidden" name="itemId" value={String(item.id)} />
      <input type="hidden" name="decision" value={mode} />
      {state.message !== null && (
        <Alert tone={state.ok ? 'success' : 'error'}>{state.message}</Alert>
      )}
      <div className="formGrid">
        <Field
          label={`Điểm (thang ${formatPoints(item.maxPoints, item.maxPoints)})`}
          name="finalPoints"
          type="number"
          min={0}
          max={item.maxPoints}
          step="0.25"
          defaultValue={String(initialPoints)}
          required
          error={state.fields.finalPoints}
        />
      </div>
      <TextArea
        label="Ghi chú của giảng viên"
        name="teacherNote"
        rows={2}
        defaultValue={item.teacherNote ?? ''}
        error={state.fields.teacherNote}
      />
      <div className="formFoot">
        <Button type="submit" variant="secondary" busy={pending} busyLabel="Đang lưu…">
          Lưu điểm
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Đóng
        </Button>
      </div>
    </form>
  );
}

export function AssessmentItemCard({
  assessmentId,
  item,
  isFinalized,
}: {
  assessmentId: number;
  item: AssessmentItemView;
  isFinalized: boolean;
}) {
  const [acceptState, acceptAction, acceptPending] = useActionState(
    decideAssessmentItemAction,
    INITIAL_FORM_STATE,
  );
  const [editMode, setEditMode] = useState<'EDITED' | 'MANUAL' | null>(null);

  return (
    <article className="card">
      <div className="stack">
        <ItemMeta item={item} />
        {!isFinalized && (
          <div className="stack">
            {acceptState.message !== null && (
              <Alert tone={acceptState.ok ? 'success' : 'error'}>{acceptState.message}</Alert>
            )}
            <div className="inlineActions">
              {item.suggestedPoints !== null && (
                <form action={acceptAction}>
                  <input type="hidden" name="assessmentId" value={String(assessmentId)} />
                  <input type="hidden" name="itemId" value={String(item.id)} />
                  <input type="hidden" name="decision" value="ACCEPTED" />
                  <Button type="submit" variant="secondary" busy={acceptPending}>
                    Giữ điểm nháp
                  </Button>
                </form>
              )}
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setEditMode((cur) => (cur === 'EDITED' ? null : 'EDITED'));
                }}
              >
                Sửa điểm
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setEditMode((cur) => (cur === 'MANUAL' ? null : 'MANUAL'));
                }}
              >
                Chấm tay
              </Button>
            </div>
            {editMode !== null && (
              <PointsEditorForm
                assessmentId={assessmentId}
                item={item}
                mode={editMode}
                onCancel={() => {
                  setEditMode(null);
                }}
              />
            )}
          </div>
        )}
      </div>
    </article>
  );
}
