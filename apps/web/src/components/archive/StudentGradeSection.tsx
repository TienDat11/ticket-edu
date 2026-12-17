import { ArchiveConsentBox } from '@/components/archive/ArchiveConsentBox';
import { formatPoints } from '@/lib/format';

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
    <div className="card stack">
      <div className="rowBetween">
        <h2>Điểm của bạn</h2>
        <strong>Tổng điểm: {formatPoints(grade.totalPoints, maxTotal)}</strong>
      </div>
      <div className="tableWrap">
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
                  <strong>{item.title}</strong>
                </td>
                <td>{formatPoints(item.finalPoints ?? 0, item.maxPoints)}</td>
                <td>{formatTeacherComment(item)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
  );
}
