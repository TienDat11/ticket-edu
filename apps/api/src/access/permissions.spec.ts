import { describe, expect, it } from 'vitest';
import { ACTIONS, can, searchScope, type Actor } from './permissions';

const CNTT = 1;
const KT = 2;
const admin: Actor = { id: 1, role: 'ADMIN', departmentId: null };
const senior: Actor = { id: 2, role: 'SENIOR_TEACHER', departmentId: CNTT };
const lan: Actor = { id: 3, role: 'TEACHER', departmentId: CNTT };
const hung: Actor = { id: 4, role: 'TEACHER', departmentId: KT };
const an: Actor = { id: 10, role: 'STUDENT', departmentId: CNTT };
const binh: Actor = { id: 11, role: 'STUDENT', departmentId: CNTT };
const outsider: Actor = { id: 12, role: 'STUDENT', departmentId: CNTT };

// Nhóm G1 làm bài nhóm của học phần cô Lan (khoa CNTT); An là nhóm trưởng.
const g1 = {
  departmentId: CNTT,
  courseTeacherId: lan.id,
  enrolled: true,
  assignmentKind: 'GROUP' as const,
  groupMemberIds: [an.id, binh.id],
  groupLeaderId: an.id,
  groupStatus: 'ACTIVE' as const,
};

const deny = (reason: string) => ({ ok: false, reason });
const OK = { ok: true };

describe('permissions', () => {
  it('lists every action once', () => {
    expect(new Set(ACTIONS).size).toBe(ACTIONS.length);
    expect(ACTIONS.length).toBe(18);
  });

  it('only the leader or the course teacher creates tasks', () => {
    expect(can(an, 'task.create', g1)).toEqual(OK);
    expect(can(lan, 'task.create', g1)).toEqual(OK);
    expect(can(binh, 'task.create', g1)).toEqual(deny('not_group_leader'));
    expect(can(hung, 'task.create', g1)).toEqual(deny('not_course_teacher'));
  });

  it('evidence comes only from group members, never from teachers', () => {
    expect(can(binh, 'evidence.create', g1)).toEqual(OK);
    expect(can(outsider, 'evidence.create', g1)).toEqual(deny('not_group_member'));
    expect(can(lan, 'evidence.create', g1)).toEqual(deny('forbidden_role'));
  });

  it('a member cannot confirm their own evidence', () => {
    expect(can(binh, 'evidence.ack', { ...g1, ownerId: an.id })).toEqual(OK);
    expect(can(an, 'evidence.ack', { ...g1, ownerId: an.id })).toEqual(deny('own_evidence'));
  });

  it('a submitted group is locked for tasks and evidence', () => {
    const locked = { ...g1, groupStatus: 'SUBMITTED' as const };
    expect(can(an, 'task.create', locked)).toEqual(deny('group_locked'));
    expect(can(binh, 'evidence.create', locked)).toEqual(deny('group_locked'));
    expect(can(an, 'task.update', { ...locked, ownerId: an.id })).toEqual(deny('group_locked'));
  });

  it('assignee, leader and course teacher may update a task', () => {
    expect(can(binh, 'task.update', { ...g1, ownerId: binh.id })).toEqual(OK);
    expect(can(an, 'task.update', { ...g1, ownerId: binh.id })).toEqual(OK);
    expect(can(lan, 'task.update', { ...g1, ownerId: binh.id })).toEqual(OK);
    expect(can(binh, 'task.update', { ...g1, ownerId: an.id })).toEqual(deny('not_task_owner'));
  });

  it('students never see AI drafts; seniors see their own department only', () => {
    expect(can(an, 'assessment.view', g1)).toEqual(deny('forbidden_role'));
    expect(can(lan, 'assessment.view', g1)).toEqual(OK);
    expect(can(senior, 'assessment.view', g1)).toEqual(OK);
    expect(can(senior, 'assessment.view', { ...g1, departmentId: KT })).toEqual(
      deny('not_in_department'),
    );
  });

  it('only the course teacher runs AI drafts and finalizes grades', () => {
    expect(can(lan, 'assessment.run', g1)).toEqual(OK);
    expect(can(lan, 'grade.finalize', g1)).toEqual(OK);
    expect(can(senior, 'grade.finalize', g1)).toEqual(deny('not_course_teacher'));
    expect(can(admin, 'grade.finalize', g1)).toEqual(deny('forbidden_role'));
  });

  it('publishing to the archive needs a graded submission and every author consent', () => {
    expect(can(lan, 'archive.publish', { ...g1, graded: true, allConsented: true })).toEqual(OK);
    expect(can(lan, 'archive.publish', { ...g1, graded: true, allConsented: false })).toEqual(
      deny('consent_missing'),
    );
    expect(can(lan, 'archive.publish', { ...g1, allConsented: true })).toEqual(deny('not_graded'));
  });

  it('individual work: any enrolled student submits and only the author sees it', () => {
    const bt1 = {
      departmentId: CNTT,
      courseTeacherId: lan.id,
      assignmentKind: 'INDIVIDUAL' as const,
    };
    expect(can(binh, 'submission.create', { ...bt1, enrolled: true })).toEqual(OK);
    expect(can(outsider, 'submission.create', { ...bt1, enrolled: false })).toEqual(
      deny('not_enrolled'),
    );
    expect(can(binh, 'submission.view', { ...bt1, ownerId: binh.id })).toEqual(OK);
    expect(can(an, 'submission.view', { ...bt1, ownerId: binh.id })).toEqual(
      deny('not_submission_owner'),
    );
    expect(can(lan, 'submission.view', { ...bt1, ownerId: binh.id })).toEqual(OK);
    expect(can(hung, 'submission.view', { ...bt1, ownerId: binh.id })).toEqual(
      deny('not_course_teacher'),
    );
  });

  it('group work: only the leader submits, every member sees it', () => {
    expect(can(an, 'submission.create', g1)).toEqual(OK);
    expect(can(binh, 'submission.create', g1)).toEqual(deny('not_group_leader'));
    expect(can(binh, 'submission.view', g1)).toEqual(OK);
    expect(can(outsider, 'submission.view', g1)).toEqual(deny('not_group_member'));
    expect(
      can(an, 'submission.create', {
        ...g1,
        groupStatus: 'SUBMITTED' as const,
      }),
    ).toEqual(deny('group_locked'));
  });

  it('admin can take an archive entry down but cannot search or read it', () => {
    expect(can(admin, 'archive.unpublish', { departmentId: CNTT })).toEqual(OK);
    expect(can(admin, 'archive.search', {})).toEqual(deny('forbidden_role'));
    expect(can(an, 'archive.search', {})).toEqual(deny('forbidden_role'));
    expect(can(lan, 'archive.search', {})).toEqual(OK);
  });

  it('search scope is the actor own department, empty for everyone else', () => {
    expect(searchScope(lan)).toEqual([CNTT]);
    expect(searchScope(senior)).toEqual([CNTT]);
    expect(searchScope(an)).toEqual([]);
    expect(searchScope(admin)).toEqual([]);
    expect(searchScope({ id: 9, role: 'TEACHER', departmentId: null })).toEqual([]);
  });

  it('audit log: senior sees own department, admin sees all', () => {
    expect(can(senior, 'audit.view', { departmentId: CNTT })).toEqual(OK);
    expect(can(senior, 'audit.view', { departmentId: KT })).toEqual(deny('not_in_department'));
    expect(can(admin, 'audit.view', { departmentId: KT })).toEqual(OK);
    expect(can(lan, 'audit.view', { departmentId: CNTT })).toEqual(deny('forbidden_role'));
  });

  it('missing context denies instead of allowing', () => {
    expect(can(an, 'task.create', {})).toEqual(deny('not_group_leader'));
    expect(can(lan, 'grade.finalize', {})).toEqual(deny('not_course_teacher'));
  });
});
