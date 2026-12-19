import Link from 'next/link';
import type { TaughtAssignment, TaughtCourse } from '@/app/(app)/giang-vien/types';
import { Forbidden } from '@/components/Forbidden';
import { ASSIGNMENT_KIND_LABEL, labelOf } from '@/lib/constants';
import { dueLabel, formatDateTime, formatNumber } from '@/lib/format';
import { authedFetch, requireRole } from '@/lib/session';
import { PageHeader, EmptyState, Stat, StatusBadge, TableWrap } from '@/ui';

function pickPrimaryAssignmentId(courses: readonly TaughtCourse[]): number | null {
  for (const course of courses) {
    const withPending = course.assignments.find((item) => item.toGrade > 0);
    if (withPending !== undefined) {
      return withPending.id;
    }
  }
  for (const course of courses) {
    const first = course.assignments.at(0);
    if (first !== undefined) {
      return first.id;
    }
  }
  return null;
}

function AssignmentRow({
  item,
  now,
  isPrimary,
}: {
  item: TaughtAssignment;
  now: Date;
  isPrimary: boolean;
}) {
  const due = dueLabel(item.dueAt, now);
  let dueTone: 'error' | 'warning' | 'neutral' = 'neutral';
  if (due.tone === 'late') {
    dueTone = 'error';
  } else if (due.tone === 'soon') {
    dueTone = 'warning';
  }
  return (
    <tr>
      <td>
        <span className="cellTitle">
          {item.code}: {item.title}
        </span>
      </td>
      <td>{labelOf(ASSIGNMENT_KIND_LABEL, item.kind)}</td>
      <td>
        <StatusBadge label={due.text} tone={dueTone} />
        <span className="cellSub">{formatDateTime(item.dueAt)}</span>
      </td>
      <td>
        <StatusBadge
          label={formatNumber(item.toGrade)}
          tone={item.toGrade > 0 ? 'info' : 'neutral'}
        />
      </td>
      <td className="cellAction">
        <Link
          href={`/giang-vien/bai-tap/${item.id}`}
          className={isPrimary ? 'actionLink actionLinkPrimary' : 'actionLink'}
        >
          Chấm bài
        </Link>
      </td>
    </tr>
  );
}

function CourseCard({
  course,
  now,
  primaryAssignmentId,
}: {
  course: TaughtCourse;
  now: Date;
  primaryAssignmentId: number | null;
}) {
  const pendingTotal = course.assignments.reduce((sum, item) => sum + item.toGrade, 0);
  return (
    <section className="card" aria-label={`${course.code} ${course.title}`}>
      <div className="cardHead">
        <div className="cardHeadText">
          <h2>{course.code}</h2>
          <p className="cardLede">{course.title}</p>
        </div>
        <div className="inlineActions">
          <StatusBadge label={`Học kỳ ${course.term}`} tone="neutral" />
          {pendingTotal > 0 && (
            <StatusBadge label={`${formatNumber(pendingTotal)} bài chờ chấm`} tone="info" />
          )}
        </div>
      </div>
      {course.assignments.length === 0 ? (
        <EmptyState title="Lớp này chưa có bài tập nào." headingLevel={3} />
      ) : (
        <TableWrap label={`Bảng bài tập lớp ${course.code}`}>
          <table className="dataTable">
            <thead>
              <tr>
                <th scope="col">Bài tập</th>
                <th scope="col">Loại</th>
                <th scope="col">Hạn nộp</th>
                <th scope="col">Chưa chấm</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {course.assignments.map((item) => (
                <AssignmentRow
                  key={item.id}
                  item={item}
                  now={now}
                  isPrimary={item.id === primaryAssignmentId}
                />
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </section>
  );
}

export default async function TeacherHomePage() {
  const { me, allowed } = await requireRole(['TEACHER', 'SENIOR_TEACHER']);
  if (!allowed) {
    return <Forbidden role={me.role} />;
  }

  const courses = await authedFetch<TaughtCourse[]>('/me/courses');
  const now = new Date();
  const primaryAssignmentId = pickPrimaryAssignmentId(courses);
  const assignmentCount = courses.reduce((sum, course) => sum + course.assignments.length, 0);
  const pendingCount = courses.reduce(
    (sum, course) => sum + course.assignments.reduce((s, a) => s + a.toGrade, 0),
    0,
  );

  return (
    <div className="pageStack">
      <PageHeader
        title="Lớp của tôi"
        lede="Các học phần bạn phụ trách trong học kỳ này, kèm bài tập và số bài còn chờ chấm."
        meta={
          courses.length > 0 ? (
            <>
              <Stat label="Học phần" value={formatNumber(courses.length)} />
              <Stat label="Bài tập" value={formatNumber(assignmentCount)} />
              <Stat label="Chờ chấm" value={formatNumber(pendingCount)} tone="accent" />
            </>
          ) : undefined
        }
      />
      {courses.length === 0 ? (
        <div className="card">
          <EmptyState title="Bạn chưa dạy lớp nào trong học kỳ này." />
        </div>
      ) : (
        <div className="stack">
          {courses.map((course) => (
            <CourseCard
              key={`${course.code}-${course.term}`}
              course={course}
              now={now}
              primaryAssignmentId={primaryAssignmentId}
            />
          ))}
        </div>
      )}
    </div>
  );
}
