import { afterAll, describe, expect, it } from 'vitest';
import {
  myAssignmentsQuery,
  myCourseIdsQuery,
  myGroupsQuery,
  mySubmissionsQuery,
} from '#src/assignments/assignment-queries';
import { auditPageQuery } from '#src/audit/audit-queries';
import { groupEvidenceQuery } from '#src/evidence/evidence-queries';
import { assignmentSubmissionsQuery } from '#src/submissions/submission-queries';
import { groupTasksQuery } from '#src/tasks/task-queries';
import { captureQuery, planDb, planIndexes, splitSqlStatements, type DbClient } from './sql-plan';

const CURSOR = { at: new Date('2026-12-15T00:00:00.000Z'), id: 100 };

type PlanCase = { name: string; index: string; run: (db: DbClient) => Promise<unknown> };

const CASES: PlanCase[] = [
  {
    name: 'my courses',
    index: 'enrollments_user_id_idx',
    run: (db) => db.enrollment.findMany(myCourseIdsQuery(5)),
  },
  {
    name: 'my groups',
    index: 'group_members_user_id_idx',
    run: (db) => db.group.findMany(myGroupsQuery(5)),
  },
  {
    // Mỗi lớp chỉ vài chục bài: lọc theo course_id bằng index unique sẵn có rồi sắp phần nhỏ đó là đủ,
    // không thêm index (mỗi index thêm làm chậm INSERT). Test giữ câu này không rơi về Seq Scan.
    name: 'my assignments first page',
    index: 'assignments_course_id_code_key',
    run: (db) => db.assignment.findMany(myAssignmentsQuery([1, 2], { limit: 20 })),
  },
  {
    name: 'my assignments next page',
    index: 'assignments_course_id_code_key',
    run: (db) => db.assignment.findMany(myAssignmentsQuery([1, 2], { limit: 20, cursor: CURSOR })),
  },
  {
    name: 'my submissions on that page',
    index: 'submissions_assignment_id_student_id_key',
    run: (db) => db.submission.findMany(mySubmissionsQuery(5, [1, 2, 3], [7])),
  },
  {
    name: 'submissions of one assignment, next page',
    index: 'submissions_assignment_id_submitted_at_id_idx',
    run: (db) =>
      db.submission.findMany(assignmentSubmissionsQuery(1, { limit: 50, cursor: CURSOR })),
  },
  {
    name: 'group tasks',
    index: 'tasks_group_id_status_id_idx',
    run: (db) => db.task.findMany(groupTasksQuery(1)),
  },
  {
    name: 'group evidence newest first',
    index: 'evidence_group_id_created_at_id_idx',
    run: (db) => db.evidence.findMany(groupEvidenceQuery(1)),
  },
  {
    name: 'audit of one department, next page',
    index: 'audit_log_department_id_id_idx',
    run: (db) =>
      db.auditLog.findMany(auditPageQuery({ departmentId: 1, limit: 50, beforeId: 900n })),
  },
  {
    name: 'audit of everything',
    index: 'audit_log_pkey',
    run: (db) => db.auditLog.findMany(auditPageQuery({ limit: 50 })),
  },
];

describe('list queries use their index', () => {
  afterAll(async () => {
    await planDb.$disconnect();
  });

  it.each(CASES)('$name uses $index', async ({ run, index }) => {
    const query = await captureQuery(run);
    expect(await planIndexes(query)).toContain(index);
  });

  it('flags a query that no index can serve', async () => {
    const query = await captureQuery((db) =>
      db.task.findMany({ where: { title: { contains: 'báo cáo' } } }),
    );
    expect(await planIndexes(query)).toEqual([]);
  });

  it('keeps semicolons inside $$ blocks when splitting migrations', () => {
    const script = "CREATE FUNCTION f() AS $$ BEGIN RAISE 'a;b'; END; $$;\nSELECT 1;";
    expect(splitSqlStatements(script)).toEqual([
      "CREATE FUNCTION f() AS $$ BEGIN RAISE 'a;b'; END; $$",
      'SELECT 1',
    ]);
  });
});
