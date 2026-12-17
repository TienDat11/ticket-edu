import {
  memberNameOf,
  type ContributionView,
  type GroupMember,
  type MemberContribution,
} from '@/app/(app)/nhom/[id]/types';
import { CONTRIBUTION_FLAG_LABEL, labelOf } from '@/lib/constants';
import { formatNumber } from '@/lib/format';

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
    <div className="tableWrap">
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
                <strong>{memberNameOf(members, row.userId)}</strong>
              </td>
              <td>
                {formatNumber(row.tasksDone)} / {formatNumber(row.tasksVerified)}
              </td>
              <td>{formatNumber(row.verifiedShare * 100, 1)}%</td>
              <td>
                {formatNumber(row.evidenceCount)} ({formatNumber(row.confirmedEvidence)} /{' '}
                {formatNumber(row.disputedEvidence)})
              </td>
              <td>{formatNumber(row.meetingsAttended)}</td>
              <td>{renderFlags(row.flags)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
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
      <h2>Đóng góp</h2>
      {contribution.groupFlags.length > 0 && (
        <div className="notice">
          <strong>Lưu ý chung của nhóm:</strong> {renderFlags(contribution.groupFlags)}
        </div>
      )}
      <ContributionRows rows={rows} members={members} />
    </section>
  );
}
