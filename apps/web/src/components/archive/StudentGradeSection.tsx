import { ArchiveConsentBox } from '@/components/archive/ArchiveConsentBox';
import { formatPoints } from '@/lib/format';
import { Card, Stat, StatusBadge, TableWrap } from '@/ui';

export type StudentGradeItem = {
  criterionKey: string;
  title: string;
  maxPoints: number;
  memberId: number | null;
  finalPoints: number | null;
  rationale: string;
  teacherNote: string | null;
};

export type StudentGradeView = {
  submissionId: number;
  assessmentId: number;
  totalPoints: number;
  items: StudentGradeItem[];
};

export type ConsentStatusView = {
  myConsent: boolean | null;
  consentedCount: number;
  requiredCount: number;
  allConsented: boolean;
  archiveEntryId: number | null;
  unpublishedAt: string | null;
};

type Props = {
  assignmentId: number;
  submissionId: number;
  submissionStatus: 'GRADED' | 'ARCHIVED';
  grade: StudentGradeView;
  consent: ConsentStatusView | null;
};

function formatTeacherComment(item: StudentGradeItem): string {
  const note = (item.teacherNote ?? '').trim();
  if (note !== '') {
    return note;
  }
  const rationale = item.rationale.trim();
  return rationale !== '' ? rationale : '—';
}

export function StudentGradeSection({
  assignmentId,
  submissionId,
  submissionStatus,
  grade,
  consent,
}: Props) {
  const maxTotal = grade.items.reduce((sum, item) => sum + item.maxPoints, 0);

  return (
    <Card title="Điểm của bạn" actions={<StatusBadge label="Đã chốt điểm" tone="success" />}>
      <div className="stack">
        <div className="statRow">
          <Stat
            label="Tổng điểm"
            value={formatPoints(grade.totalPoints, maxTotal)}
            tone="success"
          />
          <Stat label="Số tiêu chí" value={grade.items.length} />
        </div>
        <TableWrap label="Bảng điểm của bạn">
          <table className="dataTable">
            <thead>
              <tr>
                <th scope="col">Tiêu chí</th>
                <th scope="col">Điểm</th>
                <th scope="col">Nhận xét của giảng viên</th>
              </tr>
            </thead>
            <tbody>
              {grade.items.map((item) => (
                <tr key={`${item.criterionKey}:${item.memberId ?? 'group'}`}>
                  <td>
                    <span className="cellTitle">{item.title}</span>
                  </td>
                  <td className="cellNumber">
                    {formatPoints(item.finalPoints ?? 0, item.maxPoints)}
                  </td>
                  <td>{formatTeacherComment(item)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        {consent !== null && (
          <ArchiveConsentBox
            assignmentId={assignmentId}
            submissionId={submissionId}
            isArchived={submissionStatus === 'ARCHIVED'}
            initialConsent={consent.myConsent === true}
            consentedCount={consent.consentedCount}
            requiredCount={consent.requiredCount}
          />
        )}
      </div>
    </Card>
  );
}
