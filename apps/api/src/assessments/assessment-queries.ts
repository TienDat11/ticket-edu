import type { Prisma } from '#src/generated/prisma/client';

/**
 * Mọi câu đọc của module assessments nằm ở đây (ESLint cấm findMany viết tay trong
 * service/controller). Kiểu trả về ghi tường minh theo dạng { where, select } để payload
 * của Prisma giữ đúng hình select; câu danh sách luôn có take + orderBy tất định.
 */

/** Bài nộp kèm đề + học phần: đủ cho can() và rubric khi chấm. */
export const SUBMISSION_CONTEXT_SELECT = {
  id: true,
  text: true,
  status: true,
  studentId: true,
  groupId: true,
  assignment: {
    select: {
      id: true,
      code: true,
      title: true,
      kind: true,
      dueAt: true,
      rubric: true,
      course: {
        select: { id: true, code: true, title: true, departmentId: true, teacherId: true },
      },
    },
  },
} satisfies Prisma.SubmissionSelect;

export type SubmissionContext = {
  id: number;
  text: string;
  status: 'SUBMITTED' | 'GRADED' | 'ARCHIVED';
  studentId: number | null;
  groupId: number | null;
  assignment: {
    id: number;
    code: string;
    title: string;
    kind: 'INDIVIDUAL' | 'GROUP';
    dueAt: Date;
    rubric: Prisma.JsonValue;
    course: { id: number; code: string; title: string; departmentId: number; teacherId: number };
  };
};

/** Một bài nộp theo id kèm ngữ cảnh chấm. Khoá chính. */
export function submissionContextQuery(id: number): {
  where: { id: number };
  select: typeof SUBMISSION_CONTEXT_SELECT;
} {
  return {
    where: { id },
    select: SUBMISSION_CONTEXT_SELECT,
  } satisfies Prisma.SubmissionFindUniqueArgs;
}

/** Một người dùng để lấy tên đầy đủ đưa vào danh sách ẩn danh. Khoá chính. */
export function userByIdQuery(id: number): Prisma.UserFindUniqueArgs {
  return { where: { id }, select: { id: true, displayName: true } };
}

/** Nhiều người dùng theo id đã biết (bí danh nhóm, tên ở hàng chờ). */
export function usersByIdsQuery(ids: number[]): Prisma.UserFindManyArgs {
  return {
    where: { id: { in: ids } },
    select: { id: true, displayName: true },
    orderBy: { id: 'asc' },
    take: 100,
  };
}

/** Nhóm kèm thành viên, việc, minh chứng (kèm body để ẩn danh) — dựng lời mời nháp AI. */
export const GROUP_DETAIL_SELECT = {
  id: true,
  leaderId: true,
  status: true,
  members: { select: { userId: true }, orderBy: { userId: 'asc' } },
  tasks: {
    select: {
      id: true,
      title: true,
      assigneeId: true,
      status: true,
      size: true,
      sizeSetById: true,
    },
    orderBy: { id: 'asc' },
  },
  evidence: {
    select: {
      id: true,
      taskId: true,
      authorId: true,
      kind: true,
      body: true,
      textChars: true,
      createdAt: true,
      attendeeIds: true,
      acks: { select: { userId: true, verdict: true } },
    },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.GroupSelect;

export type GroupDetail = {
  id: number;
  leaderId: number | null;
  status: 'ACTIVE' | 'SUBMITTED' | 'GRADED' | 'ARCHIVED';
  members: { userId: number }[];
  tasks: {
    id: number;
    title: string;
    assigneeId: number | null;
    status: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';
    size: number;
    sizeSetById: number | null;
  }[];
  evidence: {
    id: number;
    taskId: number | null;
    authorId: number;
    kind: 'NOTE' | 'LINK' | 'FILE' | 'MEETING';
    body: string;
    textChars: number;
    createdAt: Date;
    attendeeIds: number[];
    acks: { userId: number; verdict: 'CONFIRM' | 'DISPUTE' }[];
  }[];
};

/** Một nhóm theo id. Khoá chính. */
export function groupDetailQuery(groupId: number): {
  where: { id: number };
  select: typeof GROUP_DETAIL_SELECT;
} {
  return {
    where: { id: groupId },
    select: GROUP_DETAIL_SELECT,
  } satisfies Prisma.GroupFindUniqueArgs;
}

/** Toàn bộ một bản chấm kèm mục và bài nộp/đề/học phần: trang duyệt của giảng viên. */
export const ASSESSMENT_DETAIL_SELECT = {
  id: true,
  status: true,
  provider: true,
  model: true,
  createdAt: true,
  finalizedAt: true,
  submissionId: true,
  items: { orderBy: { id: 'asc' } },
  submission: { select: SUBMISSION_CONTEXT_SELECT },
} satisfies Prisma.AssessmentSelect;

export type AssessmentItemRow = {
  id: number;
  criterionKey: string;
  memberId: number | null;
  suggestedPoints: Prisma.Decimal | null;
  rationale: string;
  citations: number[];
  confidence: Prisma.Decimal;
  needsReview: boolean;
  reasons: string[];
  decision: 'PENDING' | 'ACCEPTED' | 'EDITED' | 'MANUAL';
  finalPoints: Prisma.Decimal | null;
  teacherNote: string | null;
};

export type AssessmentDetail = {
  id: number;
  status: 'DRAFT' | 'FINAL';
  provider: string;
  model: string;
  createdAt: Date;
  finalizedAt: Date | null;
  submissionId: number;
  items: AssessmentItemRow[];
  submission: SubmissionContext;
};

/** Một bản chấm theo id, kèm mục + bài nộp. Khoá chính + items theo id. */
export function assessmentByIdQuery(id: number): {
  where: { id: number };
  select: typeof ASSESSMENT_DETAIL_SELECT;
} {
  return {
    where: { id },
    select: ASSESSMENT_DETAIL_SELECT,
  } satisfies Prisma.AssessmentFindUniqueArgs;
}

/** Bản chấm mới nhất của một bài nộp: {id, status, provider}. Index assessments_submission_id_id_idx. */
export function latestAssessmentQuery(submissionId: number): Prisma.AssessmentFindFirstArgs {
  return {
    where: { submissionId },
    select: { id: true, status: true, provider: true },
    orderBy: { id: 'desc' },
  };
}

/** Bản chấm FINAL mới nhất của bài nộp, kèm mục + rubric để trả điểm cuối. */
export const FINAL_ASSESSMENT_FOR_GRADE_SELECT = {
  id: true,
  items: { orderBy: { id: 'asc' } },
  submission: { select: { assignment: { select: { id: true, rubric: true } } } },
} satisfies Prisma.AssessmentSelect;

export function finalAssessmentForGradeQuery(submissionId: number): {
  where: { submissionId: number; status: 'FINAL' };
  select: typeof FINAL_ASSESSMENT_FOR_GRADE_SELECT;
  orderBy: { id: 'desc' };
} {
  return {
    where: { submissionId, status: 'FINAL' },
    select: FINAL_ASSESSMENT_FOR_GRADE_SELECT,
    orderBy: { id: 'desc' },
  } satisfies Prisma.AssessmentFindFirstArgs;
}

const REVIEW_QUEUE_TAKE = 100;

/** Cột của hàng chờ duyệt: mục + con đường tới bài nộp/đề/học phần của giảng viên. */
export const REVIEW_QUEUE_SELECT = {
  id: true,
  criterionKey: true,
  memberId: true,
  suggestedPoints: true,
  confidence: true,
  needsReview: true,
  reasons: true,
  assessment: {
    select: {
      id: true,
      submission: {
        select: {
          id: true,
          assignment: {
            select: {
              id: true,
              code: true,
              title: true,
              course: { select: { id: true, code: true, title: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.AssessmentItemSelect;

/**
 * Hàng chờ duyệt: mục PENDING của các lớp giảng viên đang dạy.
 * needsReview trước (desc), rồi confidence tăng dần (thấp nhất chờ trước), rồi id.
 */
export function reviewQueueQuery(teacherId: number): {
  where: Prisma.AssessmentItemWhereInput;
  orderBy: Prisma.AssessmentItemOrderByWithRelationInput[];
  take: number;
  select: typeof REVIEW_QUEUE_SELECT;
} {
  return {
    where: {
      decision: 'PENDING',
      assessment: { submission: { assignment: { course: { teacherId } } } },
    },
    orderBy: [{ needsReview: 'desc' }, { confidence: 'asc' }, { id: 'asc' }],
    take: REVIEW_QUEUE_TAKE,
    select: REVIEW_QUEUE_SELECT,
  } satisfies Prisma.AssessmentItemFindManyArgs;
}

/** Dòng hàng chờ duyệt sau select của reviewQueueQuery. */
export type ReviewQueueRow = {
  id: number;
  criterionKey: string;
  memberId: number | null;
  suggestedPoints: Prisma.Decimal | null;
  confidence: Prisma.Decimal;
  needsReview: boolean;
  reasons: string[];
  assessment: {
    id: number;
    submission: {
      id: number;
      assignment: {
        id: number;
        code: string;
        title: string;
        course: { id: number; code: string; title: string };
      };
    };
  };
};

/** Rubric của vài bài tập cùng lúc (trang hàng chờ cần tiêu đề tiêu chí). */
export function assignmentsByIdsQuery(ids: number[]): Prisma.AssignmentFindManyArgs {
  return {
    where: { id: { in: ids } },
    select: { id: true, rubric: true },
    orderBy: { id: 'asc' },
    take: 100,
  };
}

/** Một mục chấm kèm bản chấm + bài nộp + học phần: đủ quyền và rubric để chốt mục. */
export const DECIDE_ITEM_SELECT = {
  id: true,
  criterionKey: true,
  memberId: true,
  suggestedPoints: true,
  assessment: {
    select: {
      id: true,
      status: true,
      submission: {
        select: {
          id: true,
          status: true,
          groupId: true,
          assignment: {
            select: {
              id: true,
              rubric: true,
              course: { select: { departmentId: true, teacherId: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.AssessmentItemSelect;

/** Dòng mục chấm sau select của itemForDecideQuery. */
export type DecideRow = {
  id: number;
  criterionKey: string;
  memberId: number | null;
  suggestedPoints: Prisma.Decimal | null;
  assessment: {
    id: number;
    status: 'DRAFT' | 'FINAL';
    submission: {
      id: number;
      status: 'SUBMITTED' | 'GRADED' | 'ARCHIVED';
      groupId: number | null;
      assignment: {
        id: number;
        rubric: Prisma.JsonValue;
        course: { departmentId: number; teacherId: number };
      };
    };
  };
};

export function itemForDecideQuery(id: number): {
  where: { id: number };
  select: typeof DECIDE_ITEM_SELECT;
} {
  return {
    where: { id },
    select: DECIDE_ITEM_SELECT,
  } satisfies Prisma.AssessmentItemFindUniqueArgs;
}

/** Bản chấm chuẩn bị chốt: trạng thái + quyết định từng mục + bài nộp/nhóm/học phần. */
export const FINALIZE_ASSESSMENT_SELECT = {
  id: true,
  status: true,
  submissionId: true,
  items: { select: { decision: true } },
  submission: {
    select: {
      id: true,
      status: true,
      groupId: true,
      assignment: { select: { course: { select: { departmentId: true, teacherId: true } } } },
    },
  },
} satisfies Prisma.AssessmentSelect;

export function assessmentForFinalizeQuery(id: number): {
  where: { id: number };
  select: typeof FINALIZE_ASSESSMENT_SELECT;
} {
  return {
    where: { id },
    select: FINALIZE_ASSESSMENT_SELECT,
  } satisfies Prisma.AssessmentFindUniqueArgs;
}
