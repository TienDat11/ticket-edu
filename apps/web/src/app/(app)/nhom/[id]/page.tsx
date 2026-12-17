import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  duplicateEvidenceMessage,
  memberNameOf,
  type ContributionView,
  type EvidenceItem,
  type GroupStatus,
  type GroupView,
  type TaskItem,
} from '@/app/(app)/nhom/[id]/types';
import { AddTaskForm } from '@/components/group/AddTaskForm';
import { ContributionSection } from '@/components/group/ContributionSection';
import { EvidenceSection } from '@/components/group/EvidenceSection';
import { TaskBoard } from '@/components/group/TaskBoard';
import { ApiError } from '@/lib/api-client';
import { SUBMISSION_STATUS_LABEL, labelOf } from '@/lib/constants';
import { authedFetch, requireUser, type Me } from '@/lib/session';
import { Alert, StatusBadge } from '@/ui';

type GroupBundle = {
  group: GroupView;
  tasks: TaskItem[];
  evidence: EvidenceItem[];
  contribution: ContributionView;
};

const GROUP_STATUS_TEXT: Record<GroupStatus, string> = {
  ACTIVE: 'Đang làm việc',
  SUBMITTED: SUBMISSION_STATUS_LABEL.SUBMITTED,
  GRADED: SUBMISSION_STATUS_LABEL.GRADED,
  ARCHIVED: SUBMISSION_STATUS_LABEL.ARCHIVED,
};

function isGroupLocked(status: GroupStatus): boolean {
  return status === 'SUBMITTED' || status === 'GRADED' || status === 'ARCHIVED';
}

async function loadGroupBundle(
  groupId: number,
): Promise<{ ok: true; data: GroupBundle } | { ok: false; message: string }> {
  try {
    const [group, tasks, evidence, contribution] = await Promise.all([
      authedFetch<GroupView>(`/groups/${groupId}`),
      authedFetch<TaskItem[]>(`/groups/${groupId}/tasks`),
      authedFetch<EvidenceItem[]>(`/groups/${groupId}/evidence`),
      authedFetch<ContributionView>(`/groups/${groupId}/contribution`),
    ]);
    return { ok: true, data: { group, tasks, evidence, contribution } };
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 404) {
        notFound();
      }
      if (err.status === 403) {
        return { ok: false, message: err.message };
      }
    }
    throw err;
  }
}

function GroupHeader({
  group,
  primaryAssignmentLink,
}: {
  group: GroupView;
  primaryAssignmentLink: boolean;
}) {
  const linkClass = primaryAssignmentLink ? 'actionLink actionLinkPrimary' : 'actionLink';
  return (
    <div className="card">
      <div className="rowBetween">
        <div>
          <h1>
            Nhóm {group.name} — {group.topic}
          </h1>
          <p className="muted">
            Nhóm trưởng: <strong>{memberNameOf(group.members, group.leaderId)}</strong> · Thành
            viên: {group.members.map((m) => m.displayName).join(', ')}
          </p>
        </div>
        <div className="inlineActions">
          <StatusBadge label={labelOf(GROUP_STATUS_TEXT, group.status)} color="var(--accent)" />
          <Link href={`/bai-tap/${group.assignmentId}`} className={linkClass}>
            Xem đề bài
          </Link>
        </div>
      </div>
    </div>
  );
}

function parsePositiveInt(raw: string | string[] | undefined): number | null {
  const str = Array.isArray(raw) ? raw[0] : raw;
  if (str === undefined) {
    return null;
  }
  const num = Number(str);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function GroupWorkspace({
  me,
  bundle,
  dupId,
}: {
  me: Me;
  bundle: GroupBundle;
  dupId: number | null;
}) {
  const { group, tasks, evidence, contribution } = bundle;
  const locked = isGroupLocked(group.status);
  const isLeader = me.id === group.leaderId;
  const isStudentMember =
    me.role === 'STUDENT' && group.members.some((member) => member.userId === me.id);
  const canCreateEvidence = !locked && isStudentMember;
  const initialDupMsg =
    dupId === null ? null : duplicateEvidenceMessage(dupId, evidence, group.members);

  return (
    <div className="stack">
      <GroupHeader group={group} primaryAssignmentLink={!canCreateEvidence} />
      {locked && <div className="notice">Nhóm đã nộp bài nên không sửa được nữa</div>}

      <section className="stack" aria-label="Bảng việc nhóm">
        <h2>Bảng việc ({tasks.length})</h2>
        {!locked && isLeader && <AddTaskForm groupId={group.id} members={group.members} />}
        <TaskBoard
          tasks={tasks}
          members={group.members}
          isLocked={locked}
          currentUserId={me.id}
          isLeaderOrTeacher={isLeader || me.role === 'TEACHER'}
        />
      </section>

      <EvidenceSection
        groupId={group.id}
        evidenceList={evidence}
        tasks={tasks}
        members={group.members}
        canCreateEvidence={canCreateEvidence}
        canAckOthers={canCreateEvidence}
        currentUserId={me.id}
        initialDuplicateMessage={initialDupMsg}
      />

      <ContributionSection contribution={contribution} members={group.members} />
    </div>
  );
}

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireUser();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const groupId = Number(id);
  if (!Number.isInteger(groupId) || groupId <= 0) {
    notFound();
  }

  const loaded = await loadGroupBundle(groupId);
  if (!loaded.ok) {
    return (
      <section className="stack">
        <Alert tone="error">{loaded.message}</Alert>
        <Link href="/" className="actionLink">
          Về trang chính
        </Link>
      </section>
    );
  }

  return <GroupWorkspace me={me} bundle={loaded.data} dupId={parsePositiveInt(query.dup)} />;
}
