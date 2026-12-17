import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SubmissionForm } from '@/components/SubmissionForm';
import {
  StudentGradeSection,
  type ConsentStatusView,
  type StudentGradeView,
} from '@/components/archive/StudentGradeSection';
import { ApiError } from '@/lib/api-client';
import { ASSIGNMENT_KIND_LABEL, SUBMISSION_STATUS_LABEL, labelOf } from '@/lib/constants';
import { dueLabel, formatDateTime, formatNumber } from '@/lib/format';
import { authedFetch, requireUser } from '@/lib/session';
import { Alert, StatusBadge } from '@/ui';

type RubricCriterion = {
  key: string;
  title: string;
  description: string;
  max_points: number;
  scope: 'individual' | 'group';
};

type AssignmentDetail = {
  id: number;
  code: string;
  title: string;
  kind: 'INDIVIDUAL' | 'GROUP';
  dueAt: string;
  rubric: RubricCriterion[];
  course: { code: string; term: string; title: string };
  myGroupId: number | null;
  iAmLeader: boolean;
};

type SubmissionOut = {
  id: number;
  version: number;
  late: boolean;
  status: 'SUBMITTED' | 'GRADED' | 'ARCHIVED';
  text: string;
  submittedAt: string;
};

async function loadAssignment(
  id: number,
): Promise<{ ok: true; detail: AssignmentDetail } | { ok: false; message: string }> {
  try {
    const detail = await authedFetch<AssignmentDetail>(`/assignments/${id}`);
    return { ok: true, detail };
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

async function loadMySubmission(id: number): Promise<SubmissionOut | null> {
  try {
    return await authedFetch<SubmissionOut>(`/assignments/${id}/submissions/me`);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 403)) {
      return null;
    }
    throw err;
  }
}

async function loadMyGrade(submissionId: number): Promise<StudentGradeView | null> {
  try {
    return await authedFetch<StudentGradeView>(`/submissions/${submissionId}/grade`);
  } catch (err) {
    if (err instanceof ApiError && [403, 404, 422].includes(err.status)) {
      return null;
    }
    throw err;
  }
}

async function loadConsentStatus(submissionId: number): Promise<ConsentStatusView | null> {
  try {
    return await authedFetch<ConsentStatusView>(`/submissions/${submissionId}/archive-consent`);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
      return null;
    }
    throw err;
  }
}

function AssignmentHeader({
  detail,
  submission,
}: {
  detail: AssignmentDetail;
  submission: SubmissionOut | null;
}) {
  const due = dueLabel(detail.dueAt, new Date());
  const statusKey = submission?.status ?? 'NONE';
  return (
    <div className="card">
      <div className="rowBetween">
        <div>
          <h1>
            {detail.code} — {detail.title}
          </h1>
          <p className="muted">
            {detail.course.title} ({detail.course.code} — {detail.course.term}) ·{' '}
            {ASSIGNMENT_KIND_LABEL[detail.kind]}
          </p>
        </div>
        {detail.myGroupId !== null && (
          <Link href={`/nhom/${detail.myGroupId}`} className="actionLink">
            Mở trang nhóm
          </Link>
        )}
      </div>
      <div className="inlineActions">
        <span>
          Hạn nộp: <strong>{formatDateTime(detail.dueAt)}</strong> ({due.text})
        </span>
        <StatusBadge label={labelOf(SUBMISSION_STATUS_LABEL, statusKey)} color="var(--accent)" />
        {submission?.late === true && <StatusBadge label="Nộp muộn" color="var(--danger)" />}
      </div>
    </div>
  );
}

function RubricTable({ rubric }: { rubric: readonly RubricCriterion[] }) {
  return (
    <div className="card">
      <h2>Tiêu chí chấm (Rubric)</h2>
      <div className="tableWrap">
        <table className="dataTable">
          <thead>
            <tr>
              <th scope="col">Tiêu chí</th>
              <th scope="col">Mô tả</th>
              <th scope="col">Điểm tối đa</th>
              <th scope="col">Phạm vi</th>
            </tr>
          </thead>
          <tbody>
            {rubric.map((c) => (
              <tr key={c.key}>
                <td>
                  <strong>{c.title}</strong>
                </td>
                <td>{c.description}</td>
                <td>{formatNumber(c.max_points)}</td>
                <td>{c.scope === 'group' ? 'Nhóm' : 'Cá nhân'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function isLockedSubmission(
  submission: SubmissionOut | null,
): submission is SubmissionOut & { status: 'GRADED' | 'ARCHIVED' } {
  return (
    submission !== null && (submission.status === 'GRADED' || submission.status === 'ARCHIVED')
  );
}

function NonLeaderNotice({ groupId }: { groupId: number | null }) {
  return (
    <div className="card">
      <h2>Nộp bài nhóm</h2>
      <div className="notice">Nhóm trưởng nộp bài cho cả nhóm</div>
      {groupId !== null && (
        <Link href={`/nhom/${groupId}`} className="actionLink actionLinkPrimary">
          Mở trang nhóm
        </Link>
      )}
    </div>
  );
}

function SubmissionSection({
  detail,
  submission,
}: {
  detail: AssignmentDetail;
  submission: SubmissionOut | null;
}) {
  if (isLockedSubmission(submission)) {
    return (
      <div className="card stack">
        <h2>Bài nộp</h2>
        <div className="notice">Bài đã được chấm nên không nộp lại được</div>
        <pre className="codePreview">{submission.text}</pre>
        <div>
          <Link href="/" className="actionLink actionLinkPrimary">
            Về Bài của tôi
          </Link>
        </div>
      </div>
    );
  }
  if (detail.kind === 'GROUP' && !detail.iAmLeader) {
    return <NonLeaderNotice groupId={detail.myGroupId} />;
  }
  return (
    <div className="card">
      <h2>{submission === null ? 'Nộp bài' : 'Bài đã nộp'}</h2>
      <SubmissionForm
        assignmentId={detail.id}
        initialText={submission?.text ?? ''}
        initialVersion={submission?.version ?? null}
      />
    </div>
  );
}

export default async function AssignmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireUser();
  const { id } = await params;
  const assignmentId = Number(id);
  if (!Number.isInteger(assignmentId) || assignmentId <= 0) {
    notFound();
  }

  const loaded = await loadAssignment(assignmentId);
  if (!loaded.ok) {
    return (
      <section className="stack">
        <Alert tone="error">{loaded.message}</Alert>
        <Link href="/" className="actionLink">
          Về Bài của tôi
        </Link>
      </section>
    );
  }

  const submission = await loadMySubmission(assignmentId);
  const locked = isLockedSubmission(submission);
  const [grade, consent] = locked
    ? await Promise.all([loadMyGrade(submission.id), loadConsentStatus(submission.id)])
    : [null, null];

  return (
    <section className="stack">
      <AssignmentHeader detail={loaded.detail} submission={submission} />
      {locked && grade !== null && (
        <StudentGradeSection
          assignmentId={assignmentId}
          submissionId={submission.id}
          submissionStatus={submission.status}
          grade={grade}
          consent={consent}
        />
      )}
      <RubricTable rubric={loaded.detail.rubric} />
      <SubmissionSection detail={loaded.detail} submission={submission} />
    </section>
  );
}
