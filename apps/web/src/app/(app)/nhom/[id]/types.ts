import type { TaskStatusKey } from '@/lib/constants';
import { formatDateTime } from '@/lib/format';

export type GroupStatus = 'ACTIVE' | 'SUBMITTED' | 'GRADED' | 'ARCHIVED';

export type GroupMember = {
  userId: number;
  displayName: string;
  email: string;
};

export type GroupView = {
  id: number;
  assignmentId: number;
  name: string;
  topic: string;
  status: GroupStatus;
  version: number;
  leaderId: number | null;
  members: GroupMember[];
};

export type TaskItem = {
  id: number;
  groupId: number;
  title: string;
  description: string;
  assigneeId: number | null;
  status: TaskStatusKey;
  size: number;
  sizeSetById: number | null;
  dueAt: string | null;
  version: number;
};

export type EvidenceKind = 'NOTE' | 'LINK' | 'FILE' | 'MEETING';

export type EvidenceAck = {
  userId: number;
  verdict: 'CONFIRM' | 'DISPUTE';
  note: string | null;
};

export type EvidenceItem = {
  id: number;
  kind: EvidenceKind;
  body: string;
  textChars: number;
  taskId: number | null;
  authorId: number;
  attendeeIds: number[];
  createdAt: string;
  acks: EvidenceAck[];
};

export type MemberContribution = {
  userId: number;
  tasksDone: number;
  tasksVerified: number;
  verifiedPoints: number;
  verifiedShare: number;
  evidenceCount: number;
  confirmedEvidence: number;
  disputedEvidence: number;
  meetingsAttended: number;
  lastMinuteShare: number;
  peerScore: number | null;
  peerFactor: number | null;
  flags: string[];
};

export type ContributionView =
  | { scope: 'all'; members: MemberContribution[]; groupFlags: string[] }
  | { scope: 'me'; me: MemberContribution; groupFlags: string[] };

export function memberNameOf(members: readonly GroupMember[], userId: number | null): string {
  if (userId === null) {
    return 'Chưa phân công';
  }
  const found = members.find((m) => m.userId === userId);
  return found?.displayName || `Thành viên #${userId}`;
}

/** Tạo câu báo trùng minh chứng bằng cách tra existingId trong danh sách đang hiện trên trang. */
export function duplicateEvidenceMessage(
  existingId: number | null,
  evidenceList: readonly EvidenceItem[],
  members: readonly GroupMember[],
  fallback?: { authorName: string; createdAt: string } | null,
): string | null {
  if (existingId !== null) {
    const existing = evidenceList.find((ev) => ev.id === existingId);
    if (existing !== undefined) {
      const author = memberNameOf(members, existing.authorId);
      return `Minh chứng này đã có, do ${author} ghi lúc ${formatDateTime(existing.createdAt)}`;
    }
  }
  if (fallback !== undefined && fallback !== null) {
    return `Minh chứng này đã có, do ${fallback.authorName} ghi lúc ${formatDateTime(fallback.createdAt)}`;
  }
  return null;
}
