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
import { Alert, PageHeader, Section, Stat, StatusBadge, type BadgeTone } from '@/ui';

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

function groupStatusTone(status: GroupStatus): BadgeTone {
  if (status === 'GRADED' || status === 'ARCHIVED') {
    return 'success';
  }
  if (status === 'SUBMITTED') {
    return 'info';
  }
  return 'neutral';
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
    <PageHeader
      title={`Nhóm ${group.name} — ${group.topic}`}
      lede={
        <>
          Nhóm trưởng: <strong>{memberNameOf(group.members, group.leaderId)}</strong> · Thành viên:{' '}
          {group.members.map((m) => m.displayName).join(', ')}
        </>
      }
      meta={
        <>
          <StatusBadge
            label={labelOf(GROUP_STATUS_TEXT, group.status)}
            tone={groupStatusTone(group.status)}
          />
          <span className="metaText">{group.members.length} thành viên</span>
        </>
      }
      actions={
        <Link href={`/bai-tap/${group.assignmentId}`} className={linkClass}>
          Xem đề bài
        </Link>
      }
    />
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
  const doneCount = tasks.filter((t) => t.status === 'DONE').length;

  return (
    <div className="pageStack">
      <GroupHeader group={group} primaryAssignmentLink={!canCreateEvidence} />
      {metaStats(tasks.length, doneCount, evidence.length, contribution)}
      {locked && <p className="notice">Nhóm đã nộp bài nên không sửa được nữa</p>}

      <Section title={`Bảng việc (${tasks.length})`} ariaLabel="Bảng việc nhóm">
        {!locked && isLeader && <AddTaskForm groupId={group.id} members={group.members} />}
        <TaskBoard
          tasks={tasks}
          members={group.members}
          isLocked={locked}
          currentUserId={me.id}
          isLeaderOrTeacher={isLeader || me.role === 'TEACHER'}
        />
      </Section>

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

function metaStats(
  taskCount: number,
  doneCount: number,
  evidenceCount: number,
  contribution: ContributionView,
) {
  return (
    <div className="statRow">
      <Stat label="Việc" value={taskCount} />
      <Stat label="Việc đã xong" value={doneCount} tone={doneCount > 0 ? 'success' : 'neutral'} />
      <Stat label="Minh chứng" value={evidenceCount} />
      <Stat
        label="Cảnh báo đóng góp"
        value={contribution.groupFlags.length}
        tone={contribution.groupFlags.length > 0 ? 'danger' : 'neutral'}
      />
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
      <div className="pageStack">
        <Alert tone="error">{loaded.message}</Alert>
        <div className="inlineActions">
          <Link href="/" className="actionLink">
            Về trang chính
          </Link>
        </div>
      </div>
    );
  }

  return <GroupWorkspace me={me} bundle={loaded.data} dupId={parsePositiveInt(query.dup)} />;
}
