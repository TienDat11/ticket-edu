import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ASSIGNMENT_KIND_LABEL, SUBMISSION_STATUS_LABEL, labelOf } from '@/lib/constants';
import { dueLabel, formatDateTime, type DueTone } from '@/lib/format';
import { homeFor } from '@/lib/nav';
import { authedFetch, requireUser } from '@/lib/session';
import { EmptyState, StatusBadge } from '@/ui';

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

function dueColor(tone: DueTone): string {
  if (tone === 'late') {
    return 'var(--danger)';
  }
  if (tone === 'soon') {
    return 'var(--accent)';
  }
  return 'var(--text-muted)';
}

function statusColor(status: string | undefined): string {
  if (status === 'GRADED' || status === 'ARCHIVED') {
    return 'var(--success)';
  }
  if (status === 'SUBMITTED') {
    return 'var(--accent)';
  }
  return 'var(--text-muted)';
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

  return (
    <section className="stack">
      <h1>Bài của tôi</h1>
      {data.items.length === 0 ? (
        <div className="card">
          <EmptyState title={EMPTY_MY_ASSIGNMENTS} />
        </div>
      ) : (
        <div className="card">
          <div className="tableWrap">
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
                {data.items.map((item, idx) => {
                  const due = dueLabel(item.dueAt, now);
                  const statusKey = item.mySubmission?.status ?? 'NONE';
                  const linkClass = idx === 0 ? 'actionLink actionLinkPrimary' : 'actionLink';
                  return (
                    <tr key={item.id}>
                      <td>
                        <strong>
                          {item.code} — {item.title}
                        </strong>
                        <div className="muted">{ASSIGNMENT_KIND_LABEL[item.kind]}</div>
                      </td>
                      <td>
                        <div>{item.course.title}</div>
                        <div className="muted">
                          {item.course.code} ({item.course.term})
                        </div>
                      </td>
                      <td>
                        <StatusBadge label={due.text} color={dueColor(due.tone)} />
                        <div className="muted">{formatDateTime(item.dueAt)}</div>
                      </td>
                      <td>
                        <div className="inlineActions">
                          <StatusBadge
                            label={labelOf(SUBMISSION_STATUS_LABEL, statusKey)}
                            color={statusColor(item.mySubmission?.status)}
                          />
                          {item.mySubmission?.late === true && (
                            <StatusBadge label="Nộp muộn" color="var(--danger)" />
                          )}
                        </div>
                      </td>
                      <td>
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
          </div>
          {data.nextCursor !== null && (
            <div className="inlineActions">
              <Link href={`/?cursor=${encodeURIComponent(data.nextCursor)}`} className="actionLink">
                Xem thêm
              </Link>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
