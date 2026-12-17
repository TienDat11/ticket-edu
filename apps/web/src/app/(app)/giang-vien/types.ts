export type TaughtAssignment = {
  id: number;
  code: string;
  title: string;
  kind: 'INDIVIDUAL' | 'GROUP';
  dueAt: string;
  toGrade: number;
};

export type TaughtCourse = {
  code: string;
  term: string;
  title: string;
  assignments: TaughtAssignment[];
};

export type AssignmentInfo = {
  id: number;
  code: string;
  title: string;
  kind: 'INDIVIDUAL' | 'GROUP';
  dueAt: string;
  course: { code: string; term: string; title: string };
};

export type TeacherSubmissionItem = {
  id: number;
  version: number;
  late: boolean;
  status: 'SUBMITTED' | 'GRADED' | 'ARCHIVED';
  text: string;
  submittedAt: string;
  studentId: number | null;
  groupId: number | null;
  authorName: string | null;
};

export type SubmissionsPage = {
  items: TeacherSubmissionItem[];
  nextCursor: string | null;
};

export type LatestAssessment = {
  id: number;
  status: string;
  provider: string;
};

export type ReviewQueueItem = {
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

export type AssessmentCitation = {
  id: number;
  label: string;
};

export type AssessmentMember = {
  userId: number;
  name: string;
  ref: string;
};

export type AssessmentItemView = {
  id: number;
  criterionKey: string;
  title: string;
  maxPoints: number;
  memberId: number | null;
  member: AssessmentMember | null;
  suggestedPoints: number | null;
  rationale: string;
  confidence: number;
  needsReview: boolean;
  reasons: string[];
  decision: 'PENDING' | 'ACCEPTED' | 'EDITED' | 'MANUAL';
  finalPoints: number | null;
  teacherNote: string | null;
  citations: AssessmentCitation[];
};

export type AssessmentDetailView = {
  id: number;
  status: 'DRAFT' | 'FINAL';
  provider: string;
  model: string;
  createdAt: string;
  finalizedAt: string | null;
  submission: { id: number; status: string; assignmentId: number };
  items: AssessmentItemView[];
};

export function formatCitationLabel(citation: AssessmentCitation): string {
  if (citation.id < 0) {
    return `Bài nộp, đoạn ${-citation.id}`;
  }
  return `Minh chứng #${citation.id}`;
}
