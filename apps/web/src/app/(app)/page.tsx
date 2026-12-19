import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ASSIGNMENT_KIND_LABEL, SUBMISSION_STATUS_LABEL, labelOf } from '@/lib/constants';
import { dueLabel, formatDateTime, type DueTone } from '@/lib/format';
import { homeFor } from '@/lib/nav';
import { authedFetch, requireUser } from '@/lib/session';
import { Card, EmptyState, PageHeader, Stat, StatusBadge, TableWrap, type BadgeTone } from '@/ui';

type MyAssignmentItem = {
  id: number;
  code: string;
  title: string;
  kind: 'INDIVIDUAL' | 'GROUP';
  dueAt: string;
  course: { code: string; term: string; title: string };
  myGroupId: number | null;
  mySubmission: { id: number; version: number; late: boolean; status: string } | null;
};

type AssignmentPageData = {
  items: MyAssignmentItem[];
  nextCursor: string | null;
};

const EMPTY_MY_ASSIGNMENTS = 'Bạn chưa có bài tập nào. Khi giảng viên giao bài, bài sẽ hiện ở đây.';

function dueTone(tone: DueTone): BadgeTone {
  if (tone === 'late') {
    return 'error';
  }
  if (tone === 'soon') {
    return 'warning';
  }
  return 'neutral';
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

/** Trang chủ: mỗi vai trò về trang đầu của mình; sinh viên ở lại '/' xem "Bài của tôi". */
export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  const me = await requireUser();
  const home = homeFor(me.role);
  if (home !== '/') {
    redirect(home);
  }

  const { cursor } = await searchParams;
  const query = cursor ? `?limit=50&cursor=${encodeURIComponent(cursor)}` : '?limit=50';
  const data = await authedFetch<AssignmentPageData>(`/me/assignments${query}`);
  const now = new Date();

  const pendingCount = data.items.filter((item) => item.mySubmission === null).length;
  const submittedCount = data.items.filter(
    (item) => item.mySubmission?.status === 'SUBMITTED',
  ).length;
  const gradedCount = data.items.filter(
    (item) => item.mySubmission?.status === 'GRADED' || item.mySubmission?.status === 'ARCHIVED',
  ).length;
  const firstPendingId = data.items.find((item) => item.mySubmission === null)?.id ?? null;

  return (
    <div className="pageStack">
      <PageHeader
        title="Bài của tôi"
        lede="Mọi bài tập được giao cho bạn trong học kỳ, xếp theo hạn nộp và trạng thái nộp bài."
        meta={
          data.items.length > 0 ? (
            <>
              <Stat label="Tổng bài" value={data.items.length} />
              <Stat
                label="Chưa nộp"
                value={pendingCount}
                tone={pendingCount > 0 ? 'danger' : 'neutral'}
              />
              <Stat label="Chờ chấm" value={submittedCount} tone="accent" />
              <Stat label="Đã có điểm" value={gradedCount} tone="success" />
            </>
          ) : undefined
        }
      />
      {data.items.length === 0 ? (
        <Card>
          <EmptyState title={EMPTY_MY_ASSIGNMENTS} />
        </Card>
      ) : (
        <Card>
          <TableWrap label="Bảng bài của tôi">
            <table className="dataTable">
              <thead>
                <tr>
                  <th scope="col">Bài</th>
                  <th scope="col">Học phần</th>
                  <th scope="col">Hạn nộp</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => {
                  const due = dueLabel(item.dueAt, now);
                  const statusKey = item.mySubmission?.status ?? 'NONE';
                  const linkClass =
                    item.id === firstPendingId ? 'actionLink actionLinkPrimary' : 'actionLink';
                  return (
                    <tr key={item.id}>
                      <td>
                        <span className="cellTitle">
                          {item.code}: {item.title}
                        </span>
                        <span className="cellSub">{ASSIGNMENT_KIND_LABEL[item.kind]}</span>
                      </td>
                      <td>
                        <span className="cellTitle">{item.course.title}</span>
                        <span className="cellSub">
                          {item.course.code} ({item.course.term})
                        </span>
                      </td>
                      <td>
                        <StatusBadge label={due.text} tone={dueTone(due.tone)} />
                        <span className="cellSub">{formatDateTime(item.dueAt)}</span>
                      </td>
                      <td>
                        <div className="inlineActions">
                          <StatusBadge
                            label={labelOf(SUBMISSION_STATUS_LABEL, statusKey)}
                            tone={statusTone(item.mySubmission?.status)}
                          />
                          {item.mySubmission?.late === true && (
                            <StatusBadge label="Nộp muộn" tone="error" />
                          )}
                        </div>
                      </td>
                      <td className="cellAction">
                        <div className="inlineActions">
                          <Link href={`/bai-tap/${item.id}`} className={linkClass}>
                            Làm bài
                          </Link>
                          {item.myGroupId !== null && (
                            <Link href={`/nhom/${item.myGroupId}`} className="actionLink">
                              Nhóm
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
          {data.nextCursor !== null && (
            <div className="cardFoot">
              <Link href={`/?cursor=${encodeURIComponent(data.nextCursor)}`} className="actionLink">
                Xem thêm
              </Link>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
