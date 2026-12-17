import type { Prisma } from '#src/generated/prisma/client';
import { anonymize, type Person } from '#src/archive/anonymize';
import type { Criterion, DraftItem, DraftResponse } from '#src/assessments/ai-client';
import type { AssessmentItemRow, ReviewQueueRow } from '#src/assessments/assessment-queries';
import { aliasFor, type MemberRow } from '#src/assessments/draft-request';
import { maxPointsOf, type Rubric } from '#src/assessments/rubric';

export type CitationOut = { id: number; label: string };

export type MemberOut = { userId: number; name: string; ref: string };

export type ItemOut = {
  id: number;
  criterionKey: string;
  title: string;
  maxPoints: number;
  memberId: number | null;
  member: MemberOut | null;
  suggestedPoints: number | null;
  rationale: string;
  confidence: number;
  needsReview: boolean;
  reasons: string[];
  decision: string;
  finalPoints: number | null;
  teacherNote: string | null;
  citations: CitationOut[];
};

export type ReviewItem = {
  id: number;
  assessmentId: number;
  submissionId: number;
  criterionKey: string;
  title: string;
  memberId: number | null;
  memberName: string | null;
  needsReview: boolean;
  confidence: number;
  reasons: string[];
  suggestedPoints: number | null;
  assignment: { id: number; code: string; title: string };
  course: { id: number; code: string; title: string };
};

export type GradeItem = {
  criterionKey: string;
  title: string;
  maxPoints: number;
  memberId: number | null;
  finalPoints: number | null;
  rationale: string;
  teacherNote: string | null;
};

/** Tóm tắt sau khi chạy nháp (AI hoặc manual). */
export type DraftSummary = {
  id: number;
  status: 'DRAFT';
  provider: string;
  model: string;
  itemCount: number;
  needsReviewCount: number;
};

/** Bản chấm đầy đủ cho trang duyệt của giảng viên. */
export type AssessmentView = {
  id: number;
  status: 'DRAFT' | 'FINAL';
  provider: string;
  model: string;
  createdAt: string;
  finalizedAt: string | null;
  submission: { id: number; status: string; assignmentId: number };
  items: ItemOut[];
};

export type LatestAssessment = { id: number; status: string; provider: string };

export type ItemDecided = { id: number; decision: string; finalPoints: number | null };

export type FinalizedAssessment = { id: number; status: 'FINAL'; finalizedAt: string };

/** Điểm cuối sau khi chốt; sinh viên chỉ thấy tiêu chí nhóm + tiêu chí của mình. */
export type GradeView = {
  submissionId: number;
  assessmentId: number;
  totalPoints: number;
  items: GradeItem[];
};

/** Decimal trong JSON phải là số, không phải chuỗi. */
export function num(value: Prisma.Decimal | null): number | null {
  return value === null ? null : Number(value);
}

/**
 * Trích dẫn cho giảng viên: id âm là đoạn của bài nộp ("bài nộp, đoạn i"),
 * id dương là minh chứng thật của nhóm.
 */
export function citationLabel(id: number): string {
  return id < 0 ? `bài nộp, đoạn ${-id}` : `minh chứng #${id}`;
}

export function titleOf(rubric: Rubric, criterionKey: string): string {
  const found = rubric.find((row) => {
    const { key } = row;
    return key === criterionKey;
  });
  return found === undefined ? criterionKey : found.title;
}

function memberView(memberId: number | null, members: readonly MemberRow[]): MemberOut | null {
  if (memberId === null) {
    return null;
  }
  const index = members.findIndex((member) => member.userId === memberId);
  if (index === -1) {
    return null;
  }
  const member = members[index];
  return { userId: member.userId, name: member.displayName, ref: aliasFor(index) };
}

/** Một mục bản chấm hiển thị cho giảng viên: kèm tiêu đề, bí danh thành viên, trích dẫn dễ đọc. */
export function toItemView(
  item: AssessmentItemRow,
  rubric: Rubric,
  members: readonly MemberRow[],
): ItemOut {
  return {
    id: item.id,
    criterionKey: item.criterionKey,
    title: titleOf(rubric, item.criterionKey),
    maxPoints: maxPointsOf(rubric, item.criterionKey) ?? 0,
    memberId: item.memberId,
    member: memberView(item.memberId, members),
    suggestedPoints: num(item.suggestedPoints),
    rationale: item.rationale,
    confidence: Number(item.confidence),
    needsReview: item.needsReview,
    reasons: item.reasons,
    decision: item.decision,
    finalPoints: num(item.finalPoints),
    teacherNote: item.teacherNote,
    citations: item.citations.map((id) => ({ id, label: citationLabel(id) })),
  };
}

/** Một dòng hàng chờ duyệt: không lộ tên thật của sinh viên ngoài tên hiển thị đã chốt. */
export function toReviewItem(
  row: ReviewQueueRow,
  titles: Map<string, string>,
  names: Map<number, string>,
): ReviewItem {
  const { assessment } = row;
  const { submission } = assessment;
  const { assignment } = submission;
  return {
    id: row.id,
    assessmentId: assessment.id,
    submissionId: submission.id,
    criterionKey: row.criterionKey,
    title: titles.get(`${assignment.id}:${row.criterionKey}`) ?? row.criterionKey,
    memberId: row.memberId,
    memberName: row.memberId === null ? null : (names.get(row.memberId) ?? null),
    needsReview: row.needsReview,
    confidence: Number(row.confidence),
    reasons: row.reasons,
    suggestedPoints: num(row.suggestedPoints),
    assignment: { id: assignment.id, code: assignment.code, title: assignment.title },
    course: {
      id: assignment.course.id,
      code: assignment.course.code,
      title: assignment.course.title,
    },
  };
}

/** Mục điểm cuối cho sinh viên/giảng viên sau khi chốt: không có confidence, không suggestedPoints. */
export function toGradeItem(item: AssessmentItemRow, rubric: Rubric): GradeItem {
  return {
    criterionKey: item.criterionKey,
    title: titleOf(rubric, item.criterionKey),
    maxPoints: maxPointsOf(rubric, item.criterionKey) ?? 0,
    memberId: item.memberId,
    finalPoints: num(item.finalPoints),
    rationale: item.rationale,
    teacherNote: item.teacherNote,
  };
}

export function sumPoints(items: readonly GradeItem[]): number {
  return items.reduce((sum, item) => sum + (item.finalPoints ?? 0), 0);
}

/** Mục sinh viên được thấy: tiêu chí nhóm của cả lớp + tiêu chí cá nhân của chính mình. */
export function visibleTo(memberId: number | null, actorId: number, isStudent: boolean): boolean {
  if (memberId === null) {
    return true;
  }
  return !isStudent || memberId === actorId;
}

/** Map bí danh SVn -> userId thật theo đúng thứ tự thành viên đã sort. */
export function userIdByRef(members: readonly MemberRow[]): Map<string, number> {
  return new Map(members.map((member, index) => [aliasFor(index), member.userId]));
}

function toPeople(members: readonly MemberRow[]): Person[] {
  return members.map((member, index) => ({ name: member.displayName, alias: aliasFor(index) }));
}

function draftToNewItem(
  item: DraftItem,
  criteriaByKey: Map<string, Criterion>,
  refs: Map<string, number>,
  people: readonly Person[],
): {
  criterionKey: string;
  memberId: number | null;
  suggestedPoints: number | null;
  rationale: string;
  citations: number[];
  confidence: number;
  needsReview: boolean;
  reasons: string[];
} | null {
  const criterion = criteriaByKey.get(item.criterion_key);
  if (criterion === undefined) {
    return null;
  }
  if (item.member_ref !== null && !refs.has(item.member_ref)) {
    return null;
  }
  const { text: rationale } = anonymize(item.rationale, people);
  return {
    criterionKey: item.criterion_key,
    memberId: item.member_ref === null ? null : (refs.get(item.member_ref) ?? null),
    suggestedPoints: item.suggested_points,
    rationale,
    citations: item.citations,
    confidence: item.confidence,
    needsReview: item.needs_human_review,
    reasons: item.reasons,
  };
}

/**
 * Đổi nháp AI thành các mục sẽ lưu: chỉ nhận tiêu chí có trong rubric, bí danh khớp thành viên,
 * và không nhận trùng (assessment_items unique theo assessmentId + criterionKey + memberId).
 * rationale cũng qua anonymize phòng khi model nhắc lại tên thật.
 */
export function mapDraftItems(
  res: DraftResponse,
  rubric: Rubric,
  members: readonly MemberRow[],
): {
  provider: string;
  model: string;
  items: {
    criterionKey: string;
    memberId: number | null;
    suggestedPoints: number | null;
    rationale: string;
    citations: number[];
    confidence: number;
    needsReview: boolean;
    reasons: string[];
  }[];
} {
  const criteriaByKey = new Map(
    rubric.map((criterion) => {
      const { key } = criterion;
      return [key, criterion] as const;
    }),
  );
  const refs = userIdByRef(members);
  const people = toPeople(members);
  const items: ReturnType<typeof mapDraftItems>['items'] = [];
  const seen = new Set<string>();
  for (const raw of res.items) {
    const mapped = draftToNewItem(raw, criteriaByKey, refs, people);
    if (mapped === null) {
      continue;
    }
    const signature = `${mapped.criterionKey}:${mapped.memberId ?? 'null'}`;
    if (seen.has(signature)) {
      continue;
    }
    seen.add(signature);
    items.push(mapped);
  }
  return { provider: res.provider, model: res.model, items };
}
