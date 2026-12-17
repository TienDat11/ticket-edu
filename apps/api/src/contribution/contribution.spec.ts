import { describe, expect, it } from 'vitest';
import {
  MIN_SUBSTANTIVE_CHARS,
  contributionReport,
  type EvidenceIn,
  type TaskIn,
} from './contribution';

const AN = 10;
const BINH = 11;
const CHI = 12;
const DEADLINE = new Date('2026-12-20T17:00:00Z');
const EARLY = new Date('2026-12-10T08:00:00Z');
const LATE = new Date('2026-12-20T09:00:00Z'); // 8 giờ trước hạn

const task = (
  id: number,
  assigneeId: number | null,
  size: 1 | 2 | 3,
  extra: Partial<TaskIn> = {},
): TaskIn => ({
  id,
  assigneeId,
  status: 'DONE',
  size,
  sizeSetBy: AN,
  ...extra,
});

let nextId = 100;
const ev = (
  authorId: number,
  taskId: number | null,
  extra: Partial<EvidenceIn> = {},
): EvidenceIn => ({
  id: nextId++,
  taskId,
  authorId,
  kind: 'FILE',
  textChars: 1200,
  createdAt: EARLY,
  acks: [],
  ...extra,
});
const confirmBy = (userId: number) => ({ userId, verdict: 'CONFIRM' as const });
const disputeBy = (userId: number) => ({ userId, verdict: 'DISPUTE' as const });

const byUser = (r: ReturnType<typeof contributionReport>, id: number) =>
  r.members.find((m) => m.userId === id)!;

describe('contribution report', () => {
  it('exposes the substantive threshold', () => {
    expect(MIN_SUBSTANTIVE_CHARS).toBe(200);
  });

  it('counts a DONE task only when a teammate confirmed the assignee evidence', () => {
    const r = contributionReport({
      members: [AN, BINH],
      tasks: [task(1, AN, 2), task(2, BINH, 1)],
      evidence: [ev(AN, 1, { acks: [confirmBy(BINH)] }), ev(BINH, 2)],
      deadline: DEADLINE,
    });
    expect(byUser(r, AN)).toMatchObject({
      tasksDone: 1,
      tasksVerified: 1,
      verifiedPoints: 2,
      verifiedShare: 1,
    });
    expect(byUser(r, BINH)).toMatchObject({
      tasksDone: 1,
      tasksVerified: 0,
      verifiedPoints: 0,
      verifiedShare: 0,
    });
    expect(byUser(r, BINH).flags).toContain('no_verified_work');
  });

  it('ignores self-confirmation and confirmations from outside the group', () => {
    const r = contributionReport({
      members: [AN, BINH],
      tasks: [task(1, AN, 3)],
      evidence: [ev(AN, 1, { acks: [confirmBy(AN), confirmBy(99)] })],
      deadline: null,
    });
    expect(byUser(r, AN)).toMatchObject({
      confirmedEvidence: 0,
      tasksVerified: 0,
    });
  });

  it('a dispute from a teammate cancels verification and raises a flag', () => {
    const r = contributionReport({
      members: [AN, BINH, CHI],
      tasks: [task(1, AN, 2)],
      evidence: [ev(AN, 1, { acks: [confirmBy(BINH), disputeBy(CHI)] })],
      deadline: null,
    });
    expect(byUser(r, AN)).toMatchObject({
      tasksVerified: 0,
      confirmedEvidence: 1,
      disputedEvidence: 1,
    });
    expect(byUser(r, AN).flags).toEqual(['has_disputes', 'no_verified_work']);
  });

  it('evidence on a task assigned to someone else does not verify that task', () => {
    const r = contributionReport({
      members: [AN, BINH],
      tasks: [task(1, AN, 2)],
      evidence: [ev(BINH, 1, { acks: [confirmBy(AN)] })],
      deadline: null,
    });
    expect(byUser(r, AN).tasksVerified).toBe(0);
    expect(byUser(r, BINH).verifiedPoints).toBe(0);
    expect(r.groupFlags).toEqual(['unverified_majority']);
  });

  it('computes shares from task size and flags a dominant member', () => {
    const r = contributionReport({
      members: [AN, BINH, CHI],
      tasks: [task(1, AN, 3), task(2, AN, 2), task(3, BINH, 1), task(4, CHI, 1)],
      evidence: [
        ev(AN, 1, { acks: [confirmBy(BINH)] }),
        ev(AN, 2, { acks: [confirmBy(CHI)] }),
        ev(BINH, 3, { acks: [confirmBy(AN)] }),
        ev(CHI, 4, { acks: [confirmBy(AN)] }),
      ],
      deadline: null,
    });
    expect(byUser(r, AN).verifiedShare).toBe(0.7143);
    expect(byUser(r, BINH).verifiedShare).toBe(0.1429);
    expect(r.groupFlags).toEqual(['dominant_member']);
    expect(byUser(r, AN).flags).toEqual(['self_sized']);
  });

  it('flags last-minute and thin evidence without changing points', () => {
    const r = contributionReport({
      members: [AN, BINH],
      tasks: [task(1, BINH, 1)],
      evidence: [
        ev(BINH, 1, { createdAt: LATE, acks: [confirmBy(AN)] }),
        ev(BINH, null, { createdAt: LATE, kind: 'NOTE', textChars: 40 }),
        ev(BINH, null, { createdAt: EARLY, kind: 'NOTE', textChars: 50 }),
      ],
      deadline: DEADLINE,
    });
    const b = byUser(r, BINH);
    expect(b.lastMinuteShare).toBe(0.6667);
    expect(b.verifiedPoints).toBe(1);
    expect(b.flags).toEqual(['last_minute', 'thin_evidence']);
  });

  it('counts meeting attendance only for the author and attendees who confirmed', () => {
    const r = contributionReport({
      members: [AN, BINH, CHI],
      tasks: [],
      evidence: [
        ev(AN, null, {
          kind: 'MEETING',
          attendeeIds: [AN, BINH, CHI],
          acks: [confirmBy(BINH)],
        }),
      ],
      deadline: null,
    });
    expect(r.members.map((m) => m.meetingsAttended)).toEqual([1, 1, 0]);
  });

  it('peer score excludes self-ratings and the factor is relative to the group', () => {
    const r = contributionReport({
      members: [AN, BINH, CHI],
      tasks: [],
      evidence: [],
      peerRatings: [
        { raterId: AN, rateeId: AN, score: 5 },
        { raterId: BINH, rateeId: AN, score: 4 },
        { raterId: CHI, rateeId: AN, score: 4 },
        { raterId: AN, rateeId: BINH, score: 4 },
        { raterId: CHI, rateeId: BINH, score: 4 },
        { raterId: AN, rateeId: CHI, score: 2 },
        { raterId: BINH, rateeId: CHI, score: 3 },
      ],
      deadline: null,
    });
    expect(r.members.map((m) => m.peerScore)).toEqual([4, 4, 2.5]);
    expect(r.members.map((m) => m.peerFactor)).toEqual([1.1429, 1.1429, 0.7143]);
    expect(byUser(r, CHI).flags).toContain('peer_outlier');
    expect(byUser(r, AN).flags).not.toContain('peer_outlier');
  });

  it('returns members in input order with null peer fields when nobody rated', () => {
    const r = contributionReport({
      members: [CHI, AN],
      tasks: [],
      evidence: [],
      deadline: null,
    });
    expect(r.members.map((m) => m.userId)).toEqual([CHI, AN]);
    expect(r.members[0]).toMatchObject({
      peerScore: null,
      peerFactor: null,
      lastMinuteShare: 0,
    });
    expect(r.groupFlags).toEqual([]);
  });
});
