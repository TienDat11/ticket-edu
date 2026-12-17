import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { AssessmentDetailView } from '@/app/(app)/giang-vien/types';
import { Forbidden } from '@/components/Forbidden';
import { AssessmentItemCard } from '@/components/teacher/AssessmentItemCard';
import { FinalizeAssessmentForm } from '@/components/teacher/FinalizeAssessmentForm';
import { ApiError } from '@/lib/api-client';
import { formatDateTime, formatPoints } from '@/lib/format';
import { authedFetch, requireRole } from '@/lib/session';
import { Alert, StatusBadge } from '@/ui';

async function loadAssessment(
  assessmentId: number,
): Promise<{ ok: true; detail: AssessmentDetailView } | { ok: false; message: string }> {
  try {
    const detail = await authedFetch<AssessmentDetailView>(`/assessments/${assessmentId}`);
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

export default async function TeacherGradingPage({ params }: { params: Promise<{ id: string }> }) {
  const { me, allowed } = await requireRole(['TEACHER', 'SENIOR_TEACHER']);
  if (!allowed) {
    return <Forbidden role={me.role} />;
  }

  const { id } = await params;
  const assessmentId = Number(id);
  if (!Number.isInteger(assessmentId) || assessmentId <= 0) {
    notFound();
  }

  const loaded = await loadAssessment(assessmentId);
  if (!loaded.ok) {
    return (
      <section className="stack">
        <Alert tone="error">{loaded.message}</Alert>
        <Link href="/giang-vien" className="actionLink">
          Về lớp của tôi
        </Link>
      </section>
    );
  }

  const { detail } = loaded;
  const isFinalized = detail.status === 'FINAL';
  const pendingCount = detail.items.filter((item) => item.decision === 'PENDING').length;
  const totalMax = detail.items.reduce((acc, item) => acc + item.maxPoints, 0);
  const currentSum = detail.items.reduce((acc, item) => acc + (item.finalPoints ?? 0), 0);

  return (
    <div className="stack">
      <div className="card">
        <div className="rowBetween">
          <div>
            <h1>Chấm bài nộp #{detail.submission.id}</h1>
            <p className="muted">
              Bản chấm #{detail.id} ({detail.provider}) · Tạo lúc {formatDateTime(detail.createdAt)}
              {detail.finalizedAt !== null && ` · Chốt lúc ${formatDateTime(detail.finalizedAt)}`}
            </p>
            <p className="muted">Tổng điểm đã duyệt: {formatPoints(currentSum, totalMax)}</p>
          </div>
          <div className="inlineActions">
            <StatusBadge
              label={isFinalized ? 'Đã chốt điểm' : 'Bản nháp'}
              color={isFinalized ? 'var(--success)' : 'var(--accent)'}
            />
            <Link
              href={`/giang-vien/bai-tap/${detail.submission.assignmentId}`}
              className={isFinalized ? 'actionLink actionLinkPrimary' : 'actionLink'}
            >
              Về danh sách bài nộp
            </Link>
          </div>
        </div>
      </div>

      <FinalizeAssessmentForm
        assessmentId={detail.id}
        assignmentId={detail.submission.assignmentId}
        pendingCount={pendingCount}
        isFinalized={isFinalized}
      />

      <section className="stack" aria-label="Danh sách mục chấm">
        {detail.items.map((item) => (
          <AssessmentItemCard
            key={item.id}
            assessmentId={detail.id}
            item={item}
            isFinalized={isFinalized}
          />
        ))}
      </section>
    </div>
  );
}
