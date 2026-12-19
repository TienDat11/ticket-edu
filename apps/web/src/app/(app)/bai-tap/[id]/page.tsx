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
import { Alert, Card, PageHeader, StatusBadge, TableWrap, type BadgeTone } from '@/ui';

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

function statusTone(status: string | undefined): BadgeTone {
  if (status === 'GRADED' || status === 'ARCHIVED') {
    return 'success';
  }
  if (status === 'SUBMITTED') {
    return 'info';
  }
  return 'neutral';
}

function dueTone(tone: 'late' | 'soon' | 'ok'): BadgeTone {
  if (tone === 'late') {
    return 'error';
  }
  if (tone === 'soon') {
    return 'warning';
  }
  return 'neutral';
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
    <div className="stack">
      <PageHeader
        title={`${detail.code} — ${detail.title}`}
        lede={`${detail.course.title} (${detail.course.code} — ${detail.course.term}) · ${ASSIGNMENT_KIND_LABEL[detail.kind]}`}
        meta={
          <>
            <StatusBadge label={due.text} tone={dueTone(due.tone)} />
            <StatusBadge
              label={labelOf(SUBMISSION_STATUS_LABEL, statusKey)}
              tone={statusTone(submission?.status)}
            />
            {submission?.late === true && <StatusBadge label="Nộp muộn" tone="error" />}
            <span className="metaText">
              Hạn nộp: <strong>{formatDateTime(detail.dueAt)}</strong>
            </span>
          </>
        }
        actions={
          detail.myGroupId !== null ? (
            <Link href={`/nhom/${detail.myGroupId}`} className="actionLink">
              Mở trang nhóm
            </Link>
          ) : undefined
        }
      />
    </div>
  );
}

function RubricTable({ rubric }: { rubric: readonly RubricCriterion[] }) {
  return (
    <Card
      title="Tiêu chí chấm (Rubric)"
      lede="Các tiêu chí giảng viên dùng để chấm bài, kèm điểm tối đa và phạm vi áp dụng."
    >
      <TableWrap label="Bảng tiêu chí chấm">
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
                  <span className="cellTitle">{c.title}</span>
                </td>
                <td>{c.description}</td>
                <td className="cellNumber">{formatNumber(c.max_points)}</td>
                <td>
                  <StatusBadge label={c.scope === 'group' ? 'Nhóm' : 'Cá nhân'} tone="neutral" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </Card>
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
    <Card title="Nộp bài nhóm">
      <div className="stack">
        <p className="notice">Nhóm trưởng nộp bài cho cả nhóm</p>
        {groupId !== null && (
          <div className="inlineActions">
            <Link href={`/nhom/${groupId}`} className="actionLink actionLinkPrimary">
              Mở trang nhóm
            </Link>
          </div>
        )}
      </div>
    </Card>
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
      <Card
        title="Bài nộp"
        actions={
          <Link href="/" className="actionLink actionLinkPrimary">
            Về Bài của tôi
          </Link>
        }
      >
        <div className="stack">
          <p className="notice">Bài đã được chấm nên không nộp lại được</p>
          <pre className="codePreview">{submission.text}</pre>
        </div>
      </Card>
    );
  }
  if (detail.kind === 'GROUP' && !detail.iAmLeader) {
    return <NonLeaderNotice groupId={detail.myGroupId} />;
  }
  return (
    <Card title={submission === null ? 'Nộp bài' : 'Bài đã nộp'}>
      <SubmissionForm
        assignmentId={detail.id}
        initialText={submission?.text ?? ''}
        initialVersion={submission?.version ?? null}
      />
    </Card>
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
      <div className="pageStack">
        <Alert tone="error">{loaded.message}</Alert>
        <div className="inlineActions">
          <Link href="/" className="actionLink">
            Về Bài của tôi
          </Link>
        </div>
      </div>
    );
  }

  const submission = await loadMySubmission(assignmentId);
  const locked = isLockedSubmission(submission);
  const [grade, consent] = locked
    ? await Promise.all([loadMyGrade(submission.id), loadConsentStatus(submission.id)])
    : [null, null];

  return (
    <div className="pageStack">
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
    </div>
  );
}
