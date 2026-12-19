'use client';

import { useActionState, useState, type SyntheticEvent } from 'react';
import {
  ackEvidenceAction,
  createEvidenceAction,
  type ActionState,
  type EvidenceActionState,
} from '@/app/(app)/nhom/[id]/actions';
import {
  duplicateEvidenceMessage,
  memberNameOf,
  type EvidenceItem,
  type GroupMember,
  type TaskItem,
} from '@/app/(app)/nhom/[id]/types';
import { EVIDENCE_KIND_LABEL } from '@/lib/constants';
import { formatDateTime } from '@/lib/format';
import {
  Alert,
  Button,
  EmptyState,
  Field,
  Select,
  StatusBadge,
  TextArea,
  type SelectOption,
} from '@/ui';

const INITIAL_EVIDENCE_STATE: EvidenceActionState = {
  ok: false,
  message: null,
  fields: {},
  duplicateExistingId: null,
  duplicateFallback: null,
};

const INITIAL_ACK_STATE: ActionState = { ok: false, message: null, fields: {} };

const KIND_OPTIONS: readonly SelectOption[] = [
  { value: 'NOTE', label: EVIDENCE_KIND_LABEL.NOTE },
  { value: 'LINK', label: EVIDENCE_KIND_LABEL.LINK },
  { value: 'FILE', label: EVIDENCE_KIND_LABEL.FILE },
  { value: 'MEETING', label: EVIDENCE_KIND_LABEL.MEETING },
];

function AddEvidenceForm({
  groupId,
  tasks,
  evidenceList,
  members,
}: {
  groupId: number;
  tasks: readonly TaskItem[];
  evidenceList: readonly EvidenceItem[];
  members: readonly GroupMember[];
}) {
  const [state, formAction, pending] = useActionState(createEvidenceAction, INITIAL_EVIDENCE_STATE);
  const taskOptions: SelectOption[] = [
    { value: '', label: 'Không gắn việc cụ thể' },
    ...tasks.map((t) => ({ value: String(t.id), label: t.title })),
  ];

  const dupMessage = duplicateEvidenceMessage(
    state.duplicateExistingId,
    evidenceList,
    members,
    state.duplicateFallback,
  );
  const bannerMessage = dupMessage ?? state.message;

  return (
    <form action={formAction} className="subCard">
      <h3 className="subCardTitle">Thêm minh chứng</h3>
      <input type="hidden" name="groupId" value={String(groupId)} />
      {bannerMessage !== null && (
        <Alert tone={state.ok ? 'success' : 'error'}>{bannerMessage}</Alert>
      )}
      <div className="formGrid">
        <Select label="Loại minh chứng" name="kind" options={KIND_OPTIONS} defaultValue="NOTE" />
        <Select label="Việc liên quan" name="taskId" options={taskOptions} defaultValue="" />
      </div>
      <TextArea
        label="Nội dung minh chứng"
        name="body"
        rows={4}
        required
        error={state.fields.body}
      />
      <div className="formFoot">
        <Button type="submit" variant="primary" busy={pending} busyLabel="Đang lưu…">
          Thêm minh chứng
        </Button>
      </div>
    </form>
  );
}

function EvidenceAckControls({ groupId, evidenceId }: { groupId: number; evidenceId: number }) {
  const [confirmState, confirmAction, confirmPending] = useActionState(
    ackEvidenceAction,
    INITIAL_ACK_STATE,
  );
  const [disputeState, disputeAction, disputePending] = useActionState(
    ackEvidenceAction,
    INITIAL_ACK_STATE,
  );
  const [disputing, setDisputing] = useState(false);

  function handleDisputeSubmit(event: SyntheticEvent<HTMLFormElement>) {
    if (!window.confirm('Bạn chắc chắn muốn phản đối minh chứng này?')) {
      event.preventDefault();
    }
  }

  const errMsg = confirmState.message ?? disputeState.message;

  return (
    <div className="ackBlock">
      {errMsg !== null && <Alert tone="error">{errMsg}</Alert>}
      <div className="inlineActions">
        <form action={confirmAction}>
          <input type="hidden" name="groupId" value={String(groupId)} />
          <input type="hidden" name="evidenceId" value={String(evidenceId)} />
          <input type="hidden" name="verdict" value="CONFIRM" />
          <Button type="submit" variant="secondary" busy={confirmPending}>
            Xác nhận
          </Button>
        </form>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setDisputing((v) => !v);
          }}
        >
          Phản đối
        </Button>
      </div>
      {disputing && (
        <form action={disputeAction} onSubmit={handleDisputeSubmit} className="formStack">
          <input type="hidden" name="groupId" value={String(groupId)} />
          <input type="hidden" name="evidenceId" value={String(evidenceId)} />
          <input type="hidden" name="verdict" value="DISPUTE" />
          <Field label="Lý do phản đối" name="note" required maxLength={500} />
          <div className="formFoot">
            <Button type="submit" variant="danger" busy={disputePending}>
              Gửi phản đối
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function EvidenceRow({
  item,
  groupId,
  members,
  tasks,
  canAck,
}: {
  item: EvidenceItem;
  groupId: number;
  members: readonly GroupMember[];
  tasks: readonly TaskItem[];
  canAck: boolean;
}) {
  const linkedTask = item.taskId === null ? null : tasks.find((t) => t.id === item.taskId);
  return (
    <article className="card">
      <div className="cardHead">
        <div className="cardHeadText">
          <div className="inlineActions">
            <StatusBadge label={EVIDENCE_KIND_LABEL[item.kind]} tone="info" />
            <strong>{memberNameOf(members, item.authorId)}</strong>
            <span className="muted">{formatDateTime(item.createdAt)}</span>
          </div>
          {linkedTask && <p className="cardLede">Việc: {linkedTask.title}</p>}
        </div>
      </div>
      <p className="prose">{item.body}</p>
      {item.acks.length > 0 && (
        <ul className="ackList">
          {item.acks.map((ack) => (
            <li key={ack.userId}>
              <span className="ackName">{memberNameOf(members, ack.userId)}</span>
              <StatusBadge
                label={ack.verdict === 'CONFIRM' ? 'Đã xác nhận' : 'Phản đối'}
                tone={ack.verdict === 'CONFIRM' ? 'success' : 'error'}
              />
              {ack.note ? <span className="muted"> — {ack.note}</span> : null}
            </li>
          ))}
        </ul>
      )}
      {canAck && <EvidenceAckControls groupId={groupId} evidenceId={item.id} />}
    </article>
  );
}

type SectionProps = {
  groupId: number;
  evidenceList: readonly EvidenceItem[];
  tasks: readonly TaskItem[];
  members: readonly GroupMember[];
  canCreateEvidence: boolean;
  canAckOthers: boolean;
  currentUserId: number;
  initialDuplicateMessage: string | null;
};

export function EvidenceSection({
  groupId,
  evidenceList,
  tasks,
  members,
  canCreateEvidence,
  canAckOthers,
  currentUserId,
  initialDuplicateMessage,
}: SectionProps) {
  return (
    <section className="sectionBlock" aria-label="Minh chứng nhóm">
      <div className="sectionHead">
        <div className="sectionHeadText">
          <h2>Minh chứng ({evidenceList.length})</h2>
          <p className="sectionLede">
            Kết quả làm việc và biên bản họp để bạn cùng nhóm xác nhận chéo.
          </p>
        </div>
      </div>
      {initialDuplicateMessage !== null && <Alert tone="error">{initialDuplicateMessage}</Alert>}
      {canCreateEvidence && (
        <AddEvidenceForm
          groupId={groupId}
          tasks={tasks}
          evidenceList={evidenceList}
          members={members}
        />
      )}
      {evidenceList.length === 0 ? (
        <div className="card">
          <EmptyState title="Nhóm chưa ghi minh chứng nào. Hãy ghi lại kết quả làm việc hoặc biên bản họp để bạn cùng nhóm xác nhận." />
        </div>
      ) : (
        <div className="stack">
          {evidenceList.map((item) => (
            <EvidenceRow
              key={item.id}
              item={item}
              groupId={groupId}
              members={members}
              tasks={tasks}
              canAck={canAckOthers && item.authorId !== currentUserId}
            />
          ))}
        </div>
      )}
    </section>
  );
}
