import { anonymize, type Person } from '#src/archive/anonymize';
import {
  contributionReport,
  type EvidenceIn,
  type PeerRatingIn,
  type TaskSize,
} from '#src/contribution/contribution';
import type { Criterion, DraftRequest, EvidenceItem, MemberIn } from '#src/assessments/ai-client';

/** Bài nộp cắt thành các đoạn tối đa 4.000 ký tự (giới hạn EvidenceItem.text của ai). */
export const CHUNK_CHARS = 4000;

export type MemberRow = { userId: number; displayName: string };

/** Minh chứng DB + body để vừa tính đóng góp vừa gửi cho AI (sau khi ẩn danh). */
export type EvidenceRow = EvidenceIn & { body: string };
export type TaskRow = {
  id: number;
  title: string;
  assigneeId: number | null;
  status: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';
  size: number;
  sizeSetById: number | null;
};

export type GroupDraftData = {
  /** Thành viên theo userId tăng dần — chính thứ tự này quyết định bí danh SV1..SVn. */
  memberIds: number[];
  leaderId: number | null;
  deadline: Date;
  tasks: TaskRow[];
  evidence: EvidenceRow[];
  peerRatings: PeerRatingIn[];
};

export type DraftContext = {
  submissionId: number;
  rubric: Criterion[];
  members: MemberRow[];
  submissionText: string;
  /** null = bài cá nhân: chỉ có chính bài nộp làm minh chứng, không có báo cáo đóng góp. */
  group: GroupDraftData | null;
};

export function aliasFor(index: number): string {
  return `SV${index + 1}`;
}

function toPeople(members: readonly MemberRow[]): Person[] {
  return members.map((member, index) => ({ name: member.displayName, alias: aliasFor(index) }));
}

function refByUserId(members: readonly MemberRow[]): Map<number, string> {
  return new Map(members.map((member, index) => [member.userId, aliasFor(index)]));
}

/** Văn bản đã ẩn danh, cắt đoạn; đoạn thứ i mang id âm -(i+1) để không trùng id minh chứng. */
function submissionChunks(text: string, people: readonly Person[], ref: string): EvidenceItem[] {
  const { text: clean } = anonymize(text, people);
  const chunks: EvidenceItem[] = [];
  for (let start = 0; start < clean.length; start += CHUNK_CHARS) {
    chunks.push({
      id: -(chunks.length + 1),
      member_ref: ref,
      task_title: null,
      kind: 'SUBMISSION',
      text: clean.slice(start, start + CHUNK_CHARS),
    });
  }
  return chunks;
}

/** Minh chứng của nhóm, đã ẩn danh từng body, giữ id thật để trích dẫn. */
function groupEvidenceItems(
  group: GroupDraftData,
  people: readonly Person[],
  refs: Map<number, string>,
): EvidenceItem[] {
  const titles = new Map(group.tasks.map((task) => [task.id, task.title]));
  return group.evidence.map((row) => {
    const { text: body } = anonymize(row.body, people);
    return {
      id: row.id,
      member_ref: refs.get(row.authorId) ?? 'SV1',
      task_title: row.taskId === null ? null : (titles.get(row.taskId) ?? null),
      kind: row.kind,
      text: body.slice(0, CHUNK_CHARS),
    };
  });
}

/** Cá nhân: một tác giả SV1, không có báo cáo đóng góp nên phần xác nhận coi như trọn vẹn. */
function individualMembers(): MemberIn[] {
  return [{ ref: 'SV1', verified_share: 1, flags: [] }];
}

/** Nhóm: verified_share + flags từ contributionReport, đúng thứ tự thành viên SV1..SVn. */
function groupMembers(group: GroupDraftData): MemberIn[] {
  const report = contributionReport({
    members: group.memberIds,
    tasks: group.tasks.map((task) => ({
      id: task.id,
      assigneeId: task.assigneeId,
      status: task.status,
      size: task.size as TaskSize,
      sizeSetBy: task.sizeSetById,
    })),
    evidence: group.evidence.map((row) => ({
      id: row.id,
      taskId: row.taskId,
      authorId: row.authorId,
      kind: row.kind,
      textChars: row.textChars,
      createdAt: row.createdAt,
      acks: row.acks,
      attendeeIds: row.attendeeIds,
    })),
    peerRatings: group.peerRatings,
    deadline: group.deadline,
  });
  return report.members.map((row, index) => ({
    ref: aliasFor(index),
    verified_share: row.verifiedShare,
    flags: row.flags,
  }));
}

/**
 * Dựng nguyên văn lời mời nháp AI: bí danh, rubric, thành viên, minh chứng.
 * Mọi văn bản đều qua anonymize trước khi rời api.
 */
export function buildDraftRequest(input: DraftContext): DraftRequest {
  const people = toPeople(input.members);
  const refs = refByUserId(input.members);
  const leaderRef =
    input.group === null || input.group.leaderId === null
      ? 'SV1'
      : (refs.get(input.group.leaderId) ?? 'SV1');
  const submissionEvidence = submissionChunks(input.submissionText, people, leaderRef);
  const evidence =
    input.group === null
      ? submissionEvidence
      : [...submissionEvidence, ...groupEvidenceItems(input.group, people, refs)];
  return {
    group_ref: `sub-${input.submissionId}`,
    rubric: input.rubric,
    members: input.group === null ? individualMembers() : groupMembers(input.group),
    evidence,
  };
}
