import { AppError } from '#src/common/app-error';
import { ErrorCode } from '#src/common/error-codes';
import type { PeerRatingIn } from '#src/contribution/contribution';
import type { GroupDetail } from '#src/assessments/assessment-queries';
import { type GroupDraftData, type MemberRow } from '#src/assessments/draft-request';
import { maxPointsOf, type Rubric } from '#src/assessments/rubric';

export type DecideInput = {
  decision: 'ACCEPTED' | 'EDITED' | 'MANUAL';
  finalPoints?: number;
  teacherNote?: string;
};

/** Một mục sẽ ghi vào assessment_items sau khi nháp (AI hoặc chấm tay). */
export type NewItem = {
  criterionKey: string;
  memberId: number | null;
  suggestedPoints: number | null;
  rationale: string;
  citations: number[];
  confidence: number;
  needsReview: boolean;
  reasons: string[];
};

export type DraftOutcome = { provider: string; model: string; items: NewItem[] };

function pendingItem(criterionKey: string, memberId: number | null): NewItem {
  return {
    criterionKey,
    memberId,
    suggestedPoints: null,
    rationale: '',
    citations: [],
    confidence: 0,
    needsReview: true,
    reasons: [],
  };
}

/** Chấm tay: tiêu chí nhóm một mục; tiêu chí cá nhân một mục cho mỗi thành viên; chưa điểm. */
export function manualOutcome(members: readonly MemberRow[], rubric: Rubric): DraftOutcome {
  const items: NewItem[] = [];
  for (const criterion of rubric) {
    const { key } = criterion;
    if (criterion.scope === 'group') {
      items.push(pendingItem(key, null));
    } else {
      for (const member of members) {
        items.push(pendingItem(key, member.userId));
      }
    }
  }
  return { provider: 'manual', model: 'manual', items };
}

/** Gom dữ liệu nhóm thành nguyên liệu cho contributionReport + minh chứng AI. */
export function groupDraftData(
  group: GroupDetail,
  deadline: Date,
  peerRatings: PeerRatingIn[],
): GroupDraftData {
  return {
    memberIds: group.members.map((member) => member.userId),
    leaderId: group.leaderId,
    deadline,
    tasks: group.tasks,
    evidence: group.evidence,
    peerRatings,
  };
}

/** ACCEPTED lấy điểm AI đã đề xuất; EDITED/MANUAL bắt buộc điểm cuối trong [0, max_points]. */
export function resolveFinalPoints(
  input: DecideInput,
  suggested: number | null,
  rubric: Rubric,
  criterionKey: string,
): number {
  if (input.decision === 'ACCEPTED') {
    if (suggested === null) {
      throw new AppError(ErrorCode.NOTHING_TO_ACCEPT);
    }
    return suggested;
  }
  const maxPoints = maxPointsOf(rubric, criterionKey);
  const { finalPoints } = input;
  if (
    finalPoints === undefined ||
    maxPoints === null ||
    finalPoints < 0 ||
    finalPoints > maxPoints
  ) {
    throw new AppError(ErrorCode.VALIDATION_ERROR, {
      fields: { finalPoints: 'Điểm cuối phải là số trong khoảng [0, điểm tối đa của tiêu chí].' },
    });
  }
  return finalPoints;
}
