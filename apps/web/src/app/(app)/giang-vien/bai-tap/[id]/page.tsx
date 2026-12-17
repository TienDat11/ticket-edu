import Link from 'next/link';
import { notFound } from 'next/navigation';
import type {
  AssignmentInfo,
  LatestAssessment,
  SubmissionsPage,
  TeacherSubmissionItem,
} from '@/app/(app)/giang-vien/types';
import { Forbidden } from '@/components/Forbidden';
import { ArchivePublishCell } from '@/components/teacher/ArchivePublishCell';
import { SubmissionAssessCell } from '@/components/teacher/SubmissionAssessCell';
import { ApiError } from '@/lib/api-client';
import { ASSIGNMENT_KIND_LABEL, SUBMISSION_STATUS_LABEL, labelOf } from '@/lib/constants';
import { formatDateTime } from '@/lib/format';
import { authedFetch, requireRole } from '@/lib/session';
import { Alert, EmptyState, StatusBadge } from '@/ui';

async function fetchLatestAssessment(submissionId: number): Promise<LatestAssessment | null> {
  try {
    return await authedFetch<LatestAssessment>(`/submissions/${submissionId}/assessment`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

async function loadAssignmentSubmissions(assignmentId: number): Promise<
  | {
      ok: true;
      assignment: AssignmentInfo;
      submissions: TeacherSubmissionItem[];
      assessments: Map<number, LatestAssessment | null>;
    }
  | { ok: false; message: string }
> {
  try {
    const [assignment, page] = await Promise.all([
      authedFetch<AssignmentInfo>(`/assignments/${assignmentId}`),
      authedFetch<SubmissionsPage>(`/assignments/${assignmentId}/submissions?limit=50`),
    ]);
    const pairs = await Promise.all(
      page.items.map(async (sub) => [sub.id, await fetchLatestAssessment(sub.id)] as const),
    );
    return {
      ok: true,
      assignment,
      submissions: page.items,
      assessments: new Map(pairs),
    };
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

function pickPrimarySubmissionId(submissions: readonly TeacherSubmissionItem[]): number | null {
  const ungraded = submissions.find((item) => item.status === 'SUBMITTED');
  if (ungraded !== undefined) {
    return ungraded.id;
  }
  return submissions.at(0)?.id ?? null;
}

function AuthorCell({ item }: { item: TeacherSubmissionItem }) {
  const label = item.authorName ?? `Bài nộp #${item.id}`;
  if (item.groupId !== null) {
    return <Link href={`/nhom/${item.groupId}`}>Nhóm {label}</Link>;
  }
  return <span>{label}</span>;
}

export default async function TeacherAssignmentSubmissionsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { me, allowed } = await requireRole(['TEACHER', 'SENIOR_TEACHER']);
  if (!allowed) {
    return <Forbidden role={me.role} />;
  }

  const { id } = await params;
  const assignmentId = Number(id);
  if (!Number.isInteger(assignmentId) || assignmentId <= 0) {
    notFound();
  }

  const loaded = await loadAssignmentSubmissions(assignmentId);
  if (!loaded.ok) {
    return (
      <section className="stack">
        <Alert tone="error">{loaded.message}</Alert>
        <Link href="/giang-vien" className="actionLink">
          Về danh sách lớp
        </Link>
      </section>
    );
  }

  const { assignment, submissions, assessments } = loaded;
  const primaryId = pickPrimarySubmissionId(submissions);

  return (
    <div className="stack">
      <div className="card">
        <div className="rowBetween">
          <div>
            <h1>
              {assignment.code} — {assignment.title}
            </h1>
            <p className="muted">
              {assignment.course.code} ({assignment.course.term}) ·{' '}
              {labelOf(ASSIGNMENT_KIND_LABEL, assignment.kind)} · Hạn nộp:{' '}
              {formatDateTime(assignment.dueAt)}
            </p>
          </div>
          <Link href="/giang-vien" className="actionLink">
            Về danh sách lớp
          </Link>
        </div>
      </div>

      {submissions.length === 0 ? (
        <div className="card">
          <EmptyState title="Chưa có bài nộp nào cho bài tập này." />
        </div>
      ) : (
        <div className="card">
          <div className="tableWrap">
            <table className="dataTable">
              <thead>
                <tr>
                  <th>Tác giả / Nhóm</th>
                  <th>Thời điểm nộp</th>
                  <th>Nộp muộn</th>
                  <th>Trạng thái</th>
                  <th>Chấm bài</th>
                  <th>Kho bài</th>
                </tr>
              </thead>
              <tbody>
                {submissions.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <AuthorCell item={item} />
                    </td>
                    <td>{formatDateTime(item.submittedAt)}</td>
                    <td>
                      {item.late ? (
                        <StatusBadge label="Nộp muộn" color="var(--danger)" />
                      ) : (
                        <span className="muted">Đúng hạn</span>
                      )}
                    </td>
                    <td>
                      <StatusBadge
                        label={labelOf(SUBMISSION_STATUS_LABEL, item.status)}
                        color="var(--accent)"
                      />
                    </td>
                    <td>
                      <SubmissionAssessCell
                        assignmentId={assignment.id}
                        submissionId={item.id}
                        submissionStatus={item.status}
                        latestAssessment={assessments.get(item.id) ?? null}
                        isPrimaryRow={item.id === primaryId}
                      />
                    </td>
                    <td>
                      <ArchivePublishCell
                        assignmentId={assignment.id}
                        submissionId={item.id}
                        submissionStatus={item.status}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
