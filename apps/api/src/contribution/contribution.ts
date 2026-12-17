// Báo cáo đóng góp: hàm thuần, không DB, không quyết điểm. Chỉ trả số đếm và cờ cho giảng viên.
// Xác nhận/phản đối chỉ có giá trị khi người gửi là thành viên KHÁC tác giả minh chứng.

export const MIN_SUBSTANTIVE_CHARS = 200;

const DAY_MS = 24 * 60 * 60 * 1000;
const SHARE_DIGITS = 4;

export type TaskStatusIn = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';
export type TaskSize = 1 | 2 | 3;
export type EvidenceKindIn = 'NOTE' | 'LINK' | 'FILE' | 'MEETING';
export type AckVerdict = 'CONFIRM' | 'DISPUTE';

export type TaskIn = {
  id: number;
  assigneeId: number | null;
  status: TaskStatusIn;
  size: TaskSize;
  sizeSetBy: number | null;
};

export type EvidenceIn = {
  id: number;
  taskId: number | null;
  authorId: number;
  kind: EvidenceKindIn;
  textChars: number;
  createdAt: Date;
  acks: { userId: number; verdict: AckVerdict }[];
  attendeeIds?: number[];
};

export type PeerRatingIn = { raterId: number; rateeId: number; score: number };

export type ContributionInput = {
  members: number[];
  tasks: TaskIn[];
  evidence: EvidenceIn[];
  peerRatings?: PeerRatingIn[];
  deadline: Date | null;
};

export type MemberReport = {
  userId: number;
  tasksDone: number;
  tasksVerified: number;
  verifiedPoints: number;
  verifiedShare: number;
  evidenceCount: number;
  confirmedEvidence: number;
  disputedEvidence: number;
  meetingsAttended: number;
  lastMinuteShare: number;
  peerScore: number | null;
  peerFactor: number | null;
  flags: string[];
};

export type ContributionReport = { members: MemberReport[]; groupFlags: string[] };

type AckMap = Map<number, EvidenceIn['acks']>;

function round4(value: number): number {
  return Math.round(value * 10 ** SHARE_DIGITS) / 10 ** SHARE_DIGITS;
}

function share(part: number, total: number): number {
  return total === 0 ? 0 : round4(part / total);
}

/** Xác nhận/phản đối hợp lệ: người gửi là thành viên khác tác giả. */
function validAcks(ev: EvidenceIn, members: Set<number>): EvidenceIn['acks'] {
  return ev.acks.filter((ack) => ack.userId !== ev.authorId && members.has(ack.userId));
}

function mean(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** Đếm minh chứng được ghi trong 24 giờ cuối trước hạn; không có hạn thì không tính. */
function countLastMinute(own: EvidenceIn[], deadlineMs: number | null): number {
  if (deadlineMs === null) {
    return 0;
  }
  const cutoff = deadlineMs - DAY_MS;
  return own.filter((ev) => {
    const at = ev.createdAt.getTime();
    return at >= cutoff && at <= deadlineMs;
  }).length;
}

function hasVerdict(acks: EvidenceIn['acks'], verdict: AckVerdict): boolean {
  return acks.some((a) => a.verdict === verdict);
}

function isValidatedOnly(acksById: AckMap, evId: number): boolean {
  const acks = acksById.get(evId) ?? [];
  return hasVerdict(acks, 'CONFIRM') && !hasVerdict(acks, 'DISPUTE');
}

function findVerifiedTasks(tasks: TaskIn[], evidence: EvidenceIn[], acksById: AckMap): Set<number> {
  const verified = new Set<number>();
  for (const task of tasks) {
    if (task.status !== 'DONE' || task.assigneeId === null) {
      continue;
    }
    const ok = evidence.some(
      (ev) =>
        ev.taskId === task.id &&
        ev.authorId === task.assigneeId &&
        ev.kind !== 'MEETING' &&
        isValidatedOnly(acksById, ev.id),
    );
    if (ok) {
      verified.add(task.id);
    }
  }
  return verified;
}

function sumVerifiedPoints(tasks: TaskIn[], verifiedTaskIds: Set<number>): Map<number, number> {
  const points = new Map<number, number>();
  for (const task of tasks) {
    if (task.assigneeId !== null && verifiedTaskIds.has(task.id)) {
      points.set(task.assigneeId, (points.get(task.assigneeId) ?? 0) + task.size);
    }
  }
  return points;
}

function computePeerStats(
  members: number[],
  memberSet: Set<number>,
  peerRatings: PeerRatingIn[],
): { peerScores: Map<number, number | null>; groupPeerMean: number | null } {
  const scoresByRatee = new Map<number, number[]>();
  for (const rating of peerRatings) {
    if (rating.raterId !== rating.rateeId && memberSet.has(rating.rateeId)) {
      const list = scoresByRatee.get(rating.rateeId) ?? [];
      list.push(rating.score);
      scoresByRatee.set(rating.rateeId, list);
    }
  }
  const peerScores = new Map<number, number | null>();
  const nonNull: number[] = [];
  for (const id of members) {
    const sc = mean(scoresByRatee.get(id) ?? []);
    peerScores.set(id, sc);
    if (sc !== null) {
      nonNull.push(sc);
    }
  }
  return { peerScores, groupPeerMean: mean(nonNull) };
}

function attendedMeeting(ev: EvidenceIn, userId: number, acksById: AckMap): boolean {
  if (ev.kind !== 'MEETING') {
    return false;
  }
  if (ev.authorId === userId) {
    return true;
  }
  const invited = (ev.attendeeIds ?? []).includes(userId);
  const confirmed = (acksById.get(ev.id) ?? []).some(
    (a) => a.userId === userId && a.verdict === 'CONFIRM',
  );
  return invited && confirmed;
}

function isThinEvidence(ev: EvidenceIn, acksById: AckMap): boolean {
  if (ev.kind === 'MEETING' || ev.textChars >= MIN_SUBSTANTIVE_CHARS) {
    return false;
  }
  return !hasVerdict(acksById.get(ev.id) ?? [], 'CONFIRM');
}

type FlagStats = {
  userId: number;
  disputedEvidence: number;
  verifiedOwn: TaskIn[];
  lastMinuteShare: number;
  ownEvidenceCount: number;
  thinEvidenceCount: number;
  peerFactor: number | null;
};

function computeMemberFlags(s: FlagStats): string[] {
  const flags: string[] = [];
  if (s.disputedEvidence > 0) {
    flags.push('has_disputes');
  }
  if (s.verifiedOwn.length === 0) {
    flags.push('no_verified_work');
  }
  if (s.lastMinuteShare > 0.5 && s.ownEvidenceCount >= 2) {
    flags.push('last_minute');
  }
  if (s.thinEvidenceCount * 2 > s.ownEvidenceCount) {
    flags.push('thin_evidence');
  }
  if (s.verifiedOwn.some((t) => t.size === 3 && t.sizeSetBy === s.userId)) {
    flags.push('self_sized');
  }
  if (s.peerFactor !== null && (s.peerFactor < 0.8 || s.peerFactor > 1.2)) {
    flags.push('peer_outlier');
  }
  return flags.sort((a, b) => a.localeCompare(b));
}

function computePeerFactor(peerScore: number | null, groupPeerMean: number | null): number | null {
  if (peerScore === null || groupPeerMean === null || groupPeerMean === 0) {
    return null;
  }
  return round4(peerScore / groupPeerMean);
}

type EvalCtx = {
  tasks: TaskIn[];
  evidence: EvidenceIn[];
  acksById: AckMap;
  verifiedTaskIds: Set<number>;
  verifiedPointsByUser: Map<number, number>;
  totalVerifiedPoints: number;
  peerScores: Map<number, number | null>;
  groupPeerMean: number | null;
  deadlineMs: number | null;
};

function buildMemberReport(userId: number, ctx: EvalCtx): MemberReport {
  const ownEvidence = ctx.evidence.filter((ev) => ev.authorId === userId);
  const doneOwn = ctx.tasks.filter((t) => t.status === 'DONE' && t.assigneeId === userId);
  const verifiedOwn = ctx.tasks.filter(
    (t) => t.assigneeId === userId && ctx.verifiedTaskIds.has(t.id),
  );
  const verifiedPoints = ctx.verifiedPointsByUser.get(userId) ?? 0;
  const confirmedEvidence = ownEvidence.filter((ev) =>
    hasVerdict(ctx.acksById.get(ev.id) ?? [], 'CONFIRM'),
  ).length;
  const disputedEvidence = ownEvidence.filter((ev) =>
    hasVerdict(ctx.acksById.get(ev.id) ?? [], 'DISPUTE'),
  ).length;
  const meetingsAttended = ctx.evidence.filter((ev) =>
    attendedMeeting(ev, userId, ctx.acksById),
  ).length;
  const lastMinuteShare = share(countLastMinute(ownEvidence, ctx.deadlineMs), ownEvidence.length);
  const thinEvidenceCount = ownEvidence.filter((ev) => isThinEvidence(ev, ctx.acksById)).length;
  const peerScore = ctx.peerScores.get(userId) ?? null;
  const peerFactor = computePeerFactor(peerScore, ctx.groupPeerMean);

  return {
    userId,
    tasksDone: doneOwn.length,
    tasksVerified: verifiedOwn.length,
    verifiedPoints,
    verifiedShare: share(verifiedPoints, ctx.totalVerifiedPoints),
    evidenceCount: ownEvidence.length,
    confirmedEvidence,
    disputedEvidence,
    meetingsAttended,
    lastMinuteShare,
    peerScore,
    peerFactor,
    flags: computeMemberFlags({
      userId,
      disputedEvidence,
      verifiedOwn,
      lastMinuteShare,
      ownEvidenceCount: ownEvidence.length,
      thinEvidenceCount,
      peerFactor,
    }),
  };
}

export function contributionReport(input: ContributionInput): ContributionReport {
  const { members, tasks, evidence, peerRatings = [], deadline } = input;
  const memberSet = new Set(members);
  const acksById: AckMap = new Map(evidence.map((ev) => [ev.id, validAcks(ev, memberSet)]));
  const verifiedTaskIds = findVerifiedTasks(tasks, evidence, acksById);
  const verifiedPointsByUser = sumVerifiedPoints(tasks, verifiedTaskIds);
  const totalVerifiedPoints = members.reduce(
    (sum, id) => sum + (verifiedPointsByUser.get(id) ?? 0),
    0,
  );
  const { peerScores, groupPeerMean } = computePeerStats(members, memberSet, peerRatings);
  const ctx: EvalCtx = {
    tasks,
    evidence,
    acksById,
    verifiedTaskIds,
    verifiedPointsByUser,
    totalVerifiedPoints,
    peerScores,
    groupPeerMean,
    deadlineMs: deadline ? deadline.getTime() : null,
  };

  const reports = members.map((userId) => buildMemberReport(userId, ctx));
  const doneTasks = tasks.filter((t) => t.status === 'DONE');
  const verifiedDoneCount = doneTasks.filter((t) => verifiedTaskIds.has(t.id)).length;
  const groupFlags: string[] = [];
  if (members.length >= 3 && reports.some((r) => r.verifiedShare > 0.6)) {
    groupFlags.push('dominant_member');
  }
  if (doneTasks.length > 0 && verifiedDoneCount * 2 < doneTasks.length) {
    groupFlags.push('unverified_majority');
  }
  return { members: reports, groupFlags };
}
