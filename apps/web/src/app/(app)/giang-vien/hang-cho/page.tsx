import Link from 'next/link';
import type { ReviewQueueItem } from '@/app/(app)/giang-vien/types';
import { Forbidden } from '@/components/Forbidden';
import { REVIEW_REASON_LABEL, labelOf } from '@/lib/constants';
import { formatNumber } from '@/lib/format';
import { authedFetch, requireRole } from '@/lib/session';
import { EmptyState, StatusBadge } from '@/ui';

function ReasonList({ reasons }: { reasons: readonly string[] }) {
  if (reasons.length === 0) {
    return <span className="muted">Chờ giảng viên xác nhận</span>;
  }
  return (
    <ul>
      {reasons.map((reason) => (
        <li key={reason}>{labelOf(REVIEW_REASON_LABEL, reason)}</li>
      ))}
    </ul>
  );
}

export default async function TeacherReviewQueuePage() {
  const { me, allowed } = await requireRole(['TEACHER', 'SENIOR_TEACHER']);
  if (!allowed) {
    return <Forbidden role={me.role} />;
  }

  const queue = await authedFetch<ReviewQueueItem[]>('/review-queue');

  return (
    <div className="stack">
      <h1>Hàng chờ chấm</h1>
      {queue.length === 0 ? (
        <div className="card">
          <EmptyState
            title="Không còn mục nào chờ bạn duyệt."
            action={
              <Link href="/giang-vien" className="actionLink actionLinkPrimary">
                Về lớp của tôi
              </Link>
            }
          />
        </div>
      ) : (
        <div className="card">
          <div className="tableWrap">
            <table className="dataTable">
              <thead>
                <tr>
                  <th>Bài</th>
                  <th>Tiêu chí</th>
                  <th>Người / Phạm vi</th>
                  <th>Độ tin cậy</th>
                  <th>Lý do</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {queue.map((item, idx) => (
                  <tr key={item.id}>
                    <td>
                      <div>
                        <strong>{item.assignment.code}</strong> — {item.assignment.title}
                      </div>
                      <div className="muted">
                        {item.course.code} · Bài nộp #{item.submissionId}
                      </div>
                    </td>
                    <td>
                      <div>{item.title}</div>
                      {item.needsReview && <StatusBadge label="Cần xem kỹ" color="var(--danger)" />}
                    </td>
                    <td>{item.memberName ?? 'Cả nhóm'}</td>
                    <td>{formatNumber(item.confidence, 2)}</td>
                    <td>
                      <ReasonList reasons={item.reasons} />
                    </td>
                    <td>
                      <Link
                        href={`/giang-vien/cham/${item.assessmentId}`}
                        className={idx === 0 ? 'actionLink actionLinkPrimary' : 'actionLink'}
                      >
                        Duyệt
                      </Link>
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
