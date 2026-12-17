import Link from 'next/link';
import type { TaughtAssignment, TaughtCourse } from '@/app/(app)/giang-vien/types';
import { Forbidden } from '@/components/Forbidden';
import { ASSIGNMENT_KIND_LABEL, labelOf } from '@/lib/constants';
import { dueLabel, formatDateTime, formatNumber } from '@/lib/format';
import { authedFetch, requireRole } from '@/lib/session';
import { EmptyState, StatusBadge } from '@/ui';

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
  const linkClass = isPrimary ? 'actionLink actionLinkPrimary' : 'actionLink';
  return (
    <tr>
      <td>
        <strong>{item.code}</strong> — {item.title}
      </td>
      <td>{labelOf(ASSIGNMENT_KIND_LABEL, item.kind)}</td>
      <td>
        <div>{due.text}</div>
        <div className="muted">{formatDateTime(item.dueAt)}</div>
      </td>
      <td>
        <StatusBadge
          label={formatNumber(item.toGrade)}
          color={item.toGrade > 0 ? 'var(--accent)' : 'var(--text-muted)'}
        />
      </td>
      <td>
        <Link href={`/giang-vien/bai-tap/${item.id}`} className={linkClass}>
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
  return (
    <section className="card" aria-label={`${course.code} ${course.title}`}>
      <div className="rowBetween">
        <div>
          <h2>
            {course.code} — {course.title}
          </h2>
          <p className="muted">Học kỳ: {course.term}</p>
        </div>
      </div>
      {course.assignments.length === 0 ? (
        <EmptyState title="Lớp này chưa có bài tập nào." />
      ) : (
        <div className="tableWrap">
          <table className="dataTable">
            <thead>
              <tr>
                <th>Bài tập</th>
                <th>Loại</th>
                <th>Hạn nộp</th>
                <th>Chưa chấm</th>
                <th>Thao tác</th>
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
        </div>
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

  return (
    <div className="stack">
      <h1>Lớp của tôi</h1>
      {courses.length === 0 ? (
        <div className="card">
          <EmptyState title="Bạn chưa dạy lớp nào trong học kỳ này." />
        </div>
      ) : (
        courses.map((course) => (
          <CourseCard
            key={`${course.code}-${course.term}`}
            course={course}
            now={now}
            primaryAssignmentId={primaryAssignmentId}
          />
        ))
      )}
    </div>
  );
}
