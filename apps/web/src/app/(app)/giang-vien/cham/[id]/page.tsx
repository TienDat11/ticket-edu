import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { AssessmentDetailView } from '@/app/(app)/giang-vien/types';
import { Forbidden } from '@/components/Forbidden';
import { AssessmentItemCard } from '@/components/teacher/AssessmentItemCard';
import { FinalizeAssessmentForm } from '@/components/teacher/FinalizeAssessmentForm';
import { ApiError } from '@/lib/api-client';
import { formatDateTime, formatPoints } from '@/lib/format';
import { authedFetch, requireRole } from '@/lib/session';
import { Alert, PageHeader, Section, Stat, StatusBadge } from '@/ui';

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
      <div className="pageStack">
        <Alert tone="error">{loaded.message}</Alert>
        <div className="inlineActions">
          <Link href="/giang-vien" className="actionLink">
            Về lớp của tôi
          </Link>
        </div>
      </div>
    );
  }

  const { detail } = loaded;
  const isFinalized = detail.status === 'FINAL';
  const pendingCount = detail.items.filter((item) => item.decision === 'PENDING').length;
  const totalMax = detail.items.reduce((acc, item) => acc + item.maxPoints, 0);
  const currentSum = detail.items.reduce((acc, item) => acc + (item.finalPoints ?? 0), 0);

  return (
    <div className="pageStack">
      <PageHeader
        title={`Chấm bài nộp #${detail.submission.id}`}
        lede={`Bản chấm #${detail.id} (${detail.provider}) · Tạo lúc ${formatDateTime(detail.createdAt)}${detail.finalizedAt !== null ? ` · Chốt lúc ${formatDateTime(detail.finalizedAt)}` : ''}`}
        meta={
          <>
            <StatusBadge
              label={isFinalized ? 'Đã chốt điểm' : 'Bản nháp'}
              tone={isFinalized ? 'success' : 'info'}
            />
            <Stat label="Tổng điểm đã duyệt" value={formatPoints(currentSum, totalMax)} />
            <Stat
              label="Còn chưa duyệt"
              value={pendingCount}
              tone={pendingCount > 0 ? 'danger' : 'success'}
            />
          </>
        }
        actions={
          <Link
            href={`/giang-vien/bai-tap/${detail.submission.assignmentId}`}
            className={isFinalized ? 'actionLink actionLinkPrimary' : 'actionLink'}
          >
            Về danh sách bài nộp
          </Link>
        }
      />

      <FinalizeAssessmentForm
        assessmentId={detail.id}
        assignmentId={detail.submission.assignmentId}
        pendingCount={pendingCount}
        isFinalized={isFinalized}
      />

      <Section title="Danh sách mục chấm" ariaLabel="Danh sách mục chấm">
        {detail.items.map((item) => (
          <AssessmentItemCard
            key={item.id}
            assessmentId={detail.id}
            item={item}
            isFinalized={isFinalized}
          />
        ))}
      </Section>
    </div>
  );
}
