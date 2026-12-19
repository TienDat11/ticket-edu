import { createHash } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { z } from 'zod';
import { PrismaClient, type Prisma } from '#src/generated/prisma/client';

/** Dựng dữ liệu giả lập cỡ lớn cho k6 (T12). Idempotent theo khoá tự nhiên, không ghi `audit_log`. */
const CURRENT_TERM = '2026-1';
const TEACHER_COUNT = 100;
const COURSES_PER_STUDENT = 6;
const INDIVIDUAL_PER_COURSE = 3;
const MAX_BIND_PARAMS = 60_000;
const DAY_MS = 86_400_000;
const INDIVIDUAL_DUE_DAYS = [7, 14, 21] as const;
const GROUP_DUE_DAYS = 30;
const DEPTS = [
  { code: 'CNTT', name: 'Khoa Công nghệ thông tin' },
  { code: 'KT', name: 'Khoa Kinh tế' },
];
const BASE_PARAGRAPH =
  'Báo cáo phân tích yêu cầu hệ thống quản lý học phần và theo dõi tiến độ làm việc nhóm. ' +
  'Nhóm khảo sát quy trình tiếp nhận đề tài, phân rã công việc theo tuần và đối chiếu minh chứng. ' +
  'Thiết kế lược đồ cơ sở dữ liệu quan hệ đảm bảo toàn vẹn tham chiếu và phân trang con trỏ. ' +
  'Thực nghiệm kiểm thử hiệu năng cho thấy truy vấn theo chỉ mục ổn định khi tải cao điểm. ' +
  'Kết luận đề xuất cải tiến giao diện nộp bài, phản hồi rubric chi tiết và lưu trữ kho ẩn danh. ';

const intEnv = (def: number, min = 1) =>
  z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().int().min(min).default(def));

const BulkEnvSchema = z.object({
  DATABASE_URL: z.url(),
  SCALE_STUDENTS: intEnv(6000),
  HISTORY_TERMS: intEnv(8, 0),
  SUBMISSIONS_PER_TERM: intEnv(24, 0),
  TEXT_CHARS: intEnv(2000),
  BATCH: intEnv(5000),
});

type BulkConfig = z.infer<typeof BulkEnvSchema>;
type DeptPair = { cnttId: number; ktId: number };
type CourseCtx = DeptPair & { teacherIds: readonly number[]; batch: number };
type DbSizeRow = { db_size: string; db_bytes: bigint };
type TableStatRow = Record<'table_name' | 'total_size' | 'table_size' | 'index_size', string> & {
  row_count: bigint;
};

const log = (msg: string): void => void process.stdout.write(`${msg}\n`);
const pad = (n: number, len: number): string => String(n).padStart(len, '0');
const chunkSize = (batch: number, cols: number): number =>
  Math.max(1, Math.min(batch, Math.floor(MAX_BIND_PARAMS / cols)));

function loadConfig(): BulkConfig {
  const parsed = BulkEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      `seed-bulk: env sai: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')}`,
    );
  }
  return parsed.data;
}

function evenCourseCount(scale: number): number {
  const raw = Math.max(COURSES_PER_STUDENT, Math.round(scale / 10));
  return raw % 2 === 0 ? raw : raw + 1;
}

function historyTerms(count: number): string[] {
  return Array.from({ length: count }, (_, idx) => {
    const rev = count - 1 - idx;
    return `${2025 - Math.floor(rev / 2)}-${rev % 2 === 0 ? 2 : 1}`;
  });
}

function termDueDate(term: string, slot: number): Date {
  const [y, s] = term.split('-');
  return new Date(Date.UTC(Number(y), Number(s) === 1 ? 4 : 11, 1 + slot * 7, 16, 59));
}

function buildText(seed: number, targetChars: number): string {
  const header = `Bài nộp lịch sử #${seed} - mã ${((seed * 2654435761) >>> 0).toString(16)}. `;
  if (header.length >= targetChars) {
    return header.slice(0, targetChars);
  }
  const rem = targetChars - header.length;
  return `${header}${BASE_PARAGRAPH.repeat(Math.ceil(rem / BASE_PARAGRAPH.length)).slice(0, rem)}`;
}

async function inChunks<T>(
  rows: readonly T[],
  size: number,
  run: (s: T[]) => Promise<unknown>,
): Promise<void> {
  for (let i = 0; i < rows.length; i += size) {
    await run(rows.slice(i, i + size));
  }
}

function resolveIds(keys: readonly string[], byKey: Map<string, number>, label: string): number[] {
  return keys.map((k) => {
    const id = byKey.get(k);
    if (id === undefined) {
      throw new Error(`seed-bulk: thiếu ${label} ${k}`);
    }
    return id;
  });
}

async function ensureDepartments(prisma: PrismaClient): Promise<DeptPair> {
  await prisma.department.createMany({ data: DEPTS, skipDuplicates: true });
  const rows = await prisma.department.findMany({ select: { id: true, code: true } });
  const byCode = new Map(rows.map((r) => [r.code, r.id]));
  const cnttId = byCode.get('CNTT');
  const ktId = byCode.get('KT');
  if (cnttId === undefined || ktId === undefined) {
    throw new Error('seed-bulk: thiếu khoa CNTT hoặc KT.');
  }
  return { cnttId, ktId };
}

async function ensureUsers(
  prisma: PrismaClient,
  cfg: BulkConfig,
  depts: DeptPair,
): Promise<{ studentIds: number[]; teacherIds: number[] }> {
  const tEmails = Array.from({ length: TEACHER_COUNT }, (_, i) => `gv${pad(i + 1, 3)}@bulk.test`);
  const sEmails = Array.from(
    { length: cfg.SCALE_STUDENTS },
    (_, i) => `sv${pad(i + 1, 5)}@bulk.test`,
  );
  const deptOf = (i: number): number => (i % 2 === 0 ? depts.cnttId : depts.ktId);
  const rows: Prisma.UserCreateManyInput[] = [
    ...tEmails.map((email, i) => ({
      email,
      displayName: `Giảng viên giả lập ${pad(i + 1, 3)}`,
      role: 'TEACHER' as const,
      departmentId: deptOf(i),
    })),
    ...sEmails.map((email, i) => ({
      email,
      displayName: `Sinh viên giả lập ${pad(i + 1, 5)}`,
      studentCode: `B${pad(i + 1, 5)}`,
      role: 'STUDENT' as const,
      departmentId: deptOf(i),
    })),
  ];
  await inChunks(rows, chunkSize(cfg.BATCH, 5), (data) =>
    prisma.user.createMany({ data, skipDuplicates: true }),
  );
  const where = { email: { endsWith: '@bulk.test' } };
  const found = await prisma.user.findMany({ where, select: { id: true, email: true } });
  const byEmail = new Map(found.map((u) => [u.email, u.id]));
  return {
    teacherIds: resolveIds(tEmails, byEmail, 'GV'),
    studentIds: resolveIds(sEmails, byEmail, 'SV'),
  };
}

async function ensureTermCourses(
  prisma: PrismaClient,
  term: string,
  count: number,
  ctx: CourseCtx,
): Promise<number[]> {
  const codes = Array.from({ length: count }, (_, i) => `BULK-${pad(i + 1, 3)}`);
  const rows: Prisma.CourseCreateManyInput[] = codes.map((code, i) => ({
    code,
    term,
    title: `Học phần giả lập ${code} (${term})`,
    departmentId: i % 2 === 0 ? ctx.cnttId : ctx.ktId,
    teacherId: ctx.teacherIds[i % ctx.teacherIds.length],
  }));
  await inChunks(rows, chunkSize(ctx.batch, 5), (data) =>
    prisma.course.createMany({ data, skipDuplicates: true }),
  );
  const found = await prisma.course.findMany({
    where: { term, code: { startsWith: 'BULK-' } },
    select: { id: true, code: true },
  });
  return resolveIds(codes, new Map(found.map((c) => [c.code, c.id])), `lớp (${term})`);
}

async function ensureCurrentAssignments(
  prisma: PrismaClient,
  courseIds: readonly number[],
  batch: number,
): Promise<void> {
  const now = Date.now();
  const specs = [
    ...INDIVIDUAL_DUE_DAYS.map((d, i) => ({
      code: `BT${i + 1}`,
      title: `Bài tập cá nhân ${i + 1}`,
      kind: 'INDIVIDUAL' as const,
      dueAt: new Date(now + d * DAY_MS),
    })),
    {
      code: 'BTL',
      title: 'Bài tập lớn nhóm',
      kind: 'GROUP' as const,
      dueAt: new Date(now + GROUP_DUE_DAYS * DAY_MS),
    },
  ];
  const rows = courseIds.flatMap((courseId) => specs.map((s) => ({ courseId, ...s, rubric: [] })));
  await inChunks(rows, chunkSize(batch, 6), (data) =>
    prisma.assignment.createMany({ data, skipDuplicates: true }),
  );
  for (const s of specs) {
    await prisma.assignment.updateMany({
      where: { courseId: { in: [...courseIds] }, code: s.code },
      data: { dueAt: s.dueAt },
    });
  }
}

function assignedCourse(sIdx: number, slot: number, count: number): number {
  const half = count / 2;
  if (half < COURSES_PER_STUDENT) {
    return (sIdx + slot) % count;
  }
  const step = Math.floor(half / COURSES_PER_STUDENT);
  return ((Math.floor(sIdx / 2) + slot * step) % half) * 2 + (sIdx % 2 === 0 ? 0 : 1);
}

async function ensureEnrollments(
  prisma: PrismaClient,
  cIds: readonly number[],
  sIds: readonly number[],
  batch: number,
): Promise<void> {
  const rows = sIds.flatMap((userId, s) =>
    Array.from({ length: COURSES_PER_STUDENT }, (_, slot) => ({
      courseId: cIds[assignedCourse(s, slot, cIds.length)],
      userId,
    })),
  );
  await inChunks(rows, chunkSize(batch, 2), (data) =>
    prisma.enrollment.createMany({ data, skipDuplicates: true }),
  );
}

async function ensureHistoryAssignments(
  prisma: PrismaClient,
  term: string,
  cIds: readonly number[],
  batch: number,
): Promise<number[]> {
  const slots = Array.from({ length: INDIVIDUAL_PER_COURSE }, (_, i) => i);
  const rows = cIds.flatMap((courseId) =>
    slots.map((i) => ({
      courseId,
      code: `BT${i + 1}`,
      title: `Bài tập lịch sử ${i + 1} (${term})`,
      kind: 'INDIVIDUAL' as const,
      dueAt: termDueDate(term, i),
      rubric: [],
    })),
  );
  await inChunks(rows, chunkSize(batch, 6), (data) =>
    prisma.assignment.createMany({ data, skipDuplicates: true }),
  );
  const found = await prisma.assignment.findMany({
    where: { courseId: { in: [...cIds] }, kind: 'INDIVIDUAL' },
    select: { id: true },
    orderBy: [{ courseId: 'asc' }, { code: 'asc' }],
  });
  return found.map((a) => a.id);
}

async function seedHistorySubmissions(
  prisma: PrismaClient,
  info: { index: number; term: string },
  aIds: readonly number[],
  sIds: readonly number[],
  cfg: BulkConfig,
): Promise<number> {
  if (cfg.SUBMISSIONS_PER_TERM === 0) {
    return 0;
  }
  const size = chunkSize(cfg.BATCH, 10);
  const baseMs = termDueDate(info.term, 0).getTime();
  const perTerm = sIds.length * cfg.SUBMISSIONS_PER_TERM;
  let buf: Prisma.SubmissionCreateManyInput[] = [];
  let added = 0;
  for (let s = 0; s < sIds.length; s++) {
    const off = Math.floor((s * aIds.length) / sIds.length);
    for (let m = 0; m < cfg.SUBMISSIONS_PER_TERM; m++) {
      const text = buildText(
        info.index * perTerm + s * cfg.SUBMISSIONS_PER_TERM + m + 1,
        cfg.TEXT_CHARS,
      );
      buf.push({
        assignmentId: aIds[(off + m) % aIds.length],
        studentId: sIds[s],
        groupId: null,
        text,
        textChars: text.length,
        contentHash: createHash('sha256').update(`NOTE\n${text}`, 'utf8').digest('hex'),
        late: false,
        status: 'GRADED',
        version: 1,
        submittedAt: new Date(baseMs + (m % 14) * DAY_MS + (s % 86_400) * 1000),
      });
      if (buf.length >= size) {
        added += (await prisma.submission.createMany({ data: buf, skipDuplicates: true })).count;
        buf = [];
      }
    }
  }
  if (buf.length > 0) {
    added += (await prisma.submission.createMany({ data: buf, skipDuplicates: true })).count;
  }
  return added;
}

async function printSummary(prisma: PrismaClient, elapsedMs: number): Promise<void> {
  const [sz] = await prisma.$queryRaw<DbSizeRow[]>`
    SELECT pg_size_pretty(pg_database_size(current_database())) AS db_size, pg_database_size(current_database()) AS db_bytes`;
  const tables = await prisma.$queryRaw<TableStatRow[]>`
    SELECT c.relname AS table_name,
      (xpath('/row/cnt/text()', query_to_xml(format('SELECT count(*) AS cnt FROM %I.%I', n.nspname, c.relname), false, true, '')))[1]::text::bigint AS row_count,
      pg_size_pretty(pg_total_relation_size(c.oid)) AS total_size,
      pg_size_pretty(pg_relation_size(c.oid)) AS table_size,
      pg_size_pretty(pg_indexes_size(c.oid)) AS index_size
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname <> '_prisma_migrations'
    ORDER BY pg_total_relation_size(c.oid) DESC, c.relname ASC`;
  log(
    `seed-bulk: ${(elapsedMs / 1000).toFixed(1)}s | DB = ${sz.db_size} (${String(sz.db_bytes)} B)`,
  );
  for (const r of tables) {
    log(
      `  ${r.table_name.padEnd(18)} ${String(r.row_count).padStart(9)} dòng | ${r.total_size.padStart(9)} (data ${r.table_size}, idx ${r.index_size})`,
    );
  }
}

async function main(): Promise<void> {
  const tStart = performance.now();
  const cfg = loadConfig();
  const adapter = new PrismaPg({ connectionString: cfg.DATABASE_URL });
  const prisma = new PrismaClient({ adapter });
  try {
    const depts = await ensureDepartments(prisma);
    const { studentIds, teacherIds } = await ensureUsers(prisma, cfg, depts);
    const ctx: CourseCtx = { ...depts, teacherIds, batch: cfg.BATCH };
    const curCount = evenCourseCount(cfg.SCALE_STUDENTS);
    const curCourses = await ensureTermCourses(prisma, CURRENT_TERM, curCount, ctx);
    await ensureCurrentAssignments(prisma, curCourses, cfg.BATCH);
    await ensureEnrollments(prisma, curCourses, studentIds, cfg.BATCH);
    const terms = historyTerms(cfg.HISTORY_TERMS);
    const minHist = Math.ceil(cfg.SUBMISSIONS_PER_TERM / INDIVIDUAL_PER_COURSE);
    const histCount = Math.max(curCount, minHist);
    let total = 0;
    for (let t = 0; t < terms.length; t++) {
      const t0 = performance.now();
      const courses = await ensureTermCourses(prisma, terms[t], histCount, ctx);
      const aIds = await ensureHistoryAssignments(prisma, terms[t], courses, cfg.BATCH);
      const info = { index: t, term: terms[t] };
      const added = await seedHistorySubmissions(prisma, info, aIds, studentIds, cfg);
      total += added;
      log(
        `seed-bulk: kỳ ${terms[t]} +${added} bài nộp (${((performance.now() - t0) / 1000).toFixed(1)}s)`,
      );
    }
    log(`seed-bulk: tổng bài nộp lịch sử mới thêm = ${total}`);
    await printSummary(prisma, performance.now() - tStart);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`${err instanceof Error ? (err.stack ?? err.message) : String(err)}\n`);
  process.exitCode = 1;
});
