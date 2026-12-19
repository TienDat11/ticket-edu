import Link from 'next/link';
import { Forbidden } from '@/components/Forbidden';
import { ApiError } from '@/lib/api-client';
import { AUDIT_ACTION_LABEL, labelOf } from '@/lib/constants';
import { formatDateTime } from '@/lib/format';
import { authedFetch, requireRole } from '@/lib/session';
import { Alert, Card, EmptyState, PageHeader, TableWrap } from '@/ui';

type AuditRow = {
  id: string;
  actorId: number | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: number | null;
  departmentId: number | null;
  meta: unknown;
  createdAt: string;
};

type AuditPage = {
  items: AuditRow[];
  nextCursor: string | null;
};

async function loadAuditPage(
  cursor: string | undefined,
): Promise<{ ok: true; page: AuditPage } | { ok: false; message: string }> {
  const qs = new URLSearchParams({ limit: '30' });
  if (cursor !== undefined && cursor !== '') {
    qs.set('cursor', cursor);
  }
  try {
    const page = await authedFetch<AuditPage>(`/audit?${qs.toString()}`);
    return { ok: true, page };
  } catch (err) {
    if (err instanceof ApiError) {
      return { ok: false, message: err.message };
    }
    throw err;
  }
}

function formatTarget(row: AuditRow): string {
  if (row.entityId === null) {
    return row.entityType;
  }
  return `${row.entityType} #${row.entityId}`;
}

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  const { me, allowed } = await requireRole(['SENIOR_TEACHER', 'ADMIN']);
  if (!allowed) {
    return <Forbidden role={me.role} />;
  }

  const params = await searchParams;
  const cursor = typeof params.cursor === 'string' ? params.cursor : undefined;
  const loaded = await loadAuditPage(cursor);

  if (!loaded.ok) {
    return (
      <div className="pageStack">
        <Alert tone="error">{loaded.message}</Alert>
      </div>
    );
  }

  const { items, nextCursor } = loaded.page;

  return (
    <div className="pageStack">
      <PageHeader
        title="Nhật ký thao tác"
        lede="Mọi thao tác nghiệp vụ và tra cứu kho bài đều được ghi bất biến theo thứ tự thời gian."
      />

      {items.length === 0 ? (
        <Card>
          <EmptyState title="Chưa có thao tác nào." />
        </Card>
      ) : (
        <Card>
          <TableWrap label="Bảng nhật ký thao tác">
            <table className="dataTable">
              <thead>
                <tr>
                  <th scope="col">Lúc</th>
                  <th scope="col">Người</th>
                  <th scope="col">Việc</th>
                  <th scope="col">Đối tượng</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <tr key={row.id}>
                    <td className="cellNumber">{formatDateTime(row.createdAt)}</td>
                    <td>
                      {row.actorName ?? (row.actorId !== null ? `#${row.actorId}` : 'Hệ thống')}
                    </td>
                    <td>
                      <span className="cellTitle">{labelOf(AUDIT_ACTION_LABEL, row.action)}</span>
                    </td>
                    <td>{formatTarget(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>

          {nextCursor !== null && (
            <div className="cardFoot">
              <Link
                href={`/nhat-ky?cursor=${encodeURIComponent(nextCursor)}`}
                className="actionLink actionLinkPrimary"
              >
                Xem thêm
              </Link>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
