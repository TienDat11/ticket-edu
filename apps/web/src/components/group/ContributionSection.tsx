import {
  memberNameOf,
  type ContributionView,
  type GroupMember,
  type MemberContribution,
} from '@/app/(app)/nhom/[id]/types';
import { CONTRIBUTION_FLAG_LABEL, labelOf } from '@/lib/constants';
import { formatNumber } from '@/lib/format';
import { StatusBadge, TableWrap } from '@/ui';

function renderFlags(flags: readonly string[]): string {
  if (flags.length === 0) {
    return 'Không có cảnh báo';
  }
  return flags.map((flag) => labelOf(CONTRIBUTION_FLAG_LABEL, flag)).join('; ');
}

function ContributionRows({
  rows,
  members,
}: {
  rows: readonly MemberContribution[];
  members: readonly GroupMember[];
}) {
  return (
    <TableWrap label="Bảng đóng góp">
      <table className="dataTable">
        <thead>
          <tr>
            <th scope="col">Thành viên</th>
            <th scope="col">Việc xong / đã xác nhận</th>
            <th scope="col">Tỷ trọng xác nhận</th>
            <th scope="col">Minh chứng (xác nhận / phản đối)</th>
            <th scope="col">Buổi họp</th>
            <th scope="col">Ghi chú đóng góp</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.userId}>
              <td>
                <span className="cellTitle">{memberNameOf(members, row.userId)}</span>
              </td>
              <td className="cellNumber">
                {formatNumber(row.tasksDone)} / {formatNumber(row.tasksVerified)}
              </td>
              <td className="cellNumber">{formatNumber(row.verifiedShare * 100, 1)}%</td>
              <td className="cellNumber">
                {formatNumber(row.evidenceCount)} ({formatNumber(row.confirmedEvidence)} /{' '}
                {formatNumber(row.disputedEvidence)})
              </td>
              <td className="cellNumber">{formatNumber(row.meetingsAttended)}</td>
              <td>
                {row.flags.length === 0 ? (
                  <span className="muted">{renderFlags(row.flags)}</span>
                ) : (
                  <StatusBadge label={renderFlags(row.flags)} tone="warning" />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

export function ContributionSection({
  contribution,
  members,
}: {
  contribution: ContributionView;
  members: readonly GroupMember[];
}) {
  const rows = contribution.scope === 'all' ? contribution.members : [contribution.me];

  return (
    <section className="card" aria-label="Đóng góp">
      <div className="cardHead">
        <div className="cardHeadText">
          <h2 className="cardTitle">Đóng góp</h2>
          <p className="cardLede">
            Khối lượng việc, minh chứng và mức độ xác nhận chéo của từng thành viên.
          </p>
        </div>
      </div>
      {contribution.groupFlags.length > 0 && (
        <div className="notice">
          <strong>Lưu ý chung của nhóm:</strong> {renderFlags(contribution.groupFlags)}
        </div>
      )}
      <ContributionRows rows={rows} members={members} />
    </section>
  );
}
