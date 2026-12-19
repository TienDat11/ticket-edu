import Link from 'next/link';
import type { ReviewQueueItem } from '@/app/(app)/giang-vien/types';
import { Forbidden } from '@/components/Forbidden';
import { REVIEW_REASON_LABEL, labelOf } from '@/lib/constants';
import { formatNumber } from '@/lib/format';
import { authedFetch, requireRole } from '@/lib/session';
import { Card, EmptyState, PageHeader, Stat, StatusBadge } from '@/ui';

function ReasonList({ reasons }: { reasons: readonly string[] }) {
  if (reasons.length === 0) {
    return <span className="muted">Chờ giảng viên xác nhận</span>;
  }
  return (
    <ul className="reasonList">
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
  const needsReviewCount = queue.filter((item) => item.needsReview).length;

  return (
    <div className="pageStack">
      <PageHeader
        title="Hàng chờ chấm"
        lede="Những mục chấm nháp cần bạn xem kỹ trước khi chốt điểm, xếp theo mức độ ưu tiên."
        meta={
          queue.length > 0 ? (
            <>
              <Stat label="Mục chờ duyệt" value={queue.length} />
              <Stat
                label="Cần xem kỹ"
                value={needsReviewCount}
                tone={needsReviewCount > 0 ? 'danger' : 'neutral'}
              />
            </>
          ) : undefined
        }
      />
      {queue.length === 0 ? (
        <Card>
          <EmptyState
            title="Không còn mục nào chờ bạn duyệt."
            action={
              <Link href="/giang-vien" className="actionLink actionLinkPrimary">
                Về lớp của tôi
              </Link>
            }
          />
        </Card>
      ) : (
        <Card>
          <div className="tableWrap">
            <table className="dataTable">
              <thead>
                <tr>
                  <th scope="col">Bài</th>
                  <th scope="col">Tiêu chí</th>
                  <th scope="col">Người / Phạm vi</th>
                  <th scope="col">Độ tin cậy</th>
                  <th scope="col">Lý do</th>
                  <th scope="col">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {queue.map((item, idx) => (
                  <tr key={item.id}>
                    <td>
                      <span className="cellTitle">
                        {item.assignment.code} — {item.assignment.title}
                      </span>
                      <span className="cellSub">
                        {item.course.code} · Bài nộp #{item.submissionId}
                      </span>
                    </td>
                    <td>
                      <span className="cellTitle">{item.title}</span>
                      {item.needsReview && <StatusBadge label="Cần xem kỹ" tone="error" />}
                    </td>
                    <td>{item.memberName ?? 'Cả nhóm'}</td>
                    <td className="cellNumber">{formatNumber(item.confidence, 2)}</td>
                    <td>
                      <ReasonList reasons={item.reasons} />
                    </td>
                    <td className="cellAction">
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
        </Card>
      )}
    </div>
  );
}
