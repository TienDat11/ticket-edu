import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { loadEnv } from '#src/config/env';
import { PrismaClient } from '#src/generated/prisma/client';

/**
 * Dữ liệu mẫu cho môi trường dev và e2e. Chạy lại nhiều lần không nhân đôi: mọi lệnh là upsert
 * theo khoá tự nhiên (mã khoa, email, (mã lớp, học kỳ), (lớp, mã bài)).
 * `npm run db:seed -w apps/api`
 */

const env = loadEnv();
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });

const DAY_MS = 24 * 60 * 60 * 1000;
const BT1_DUE_DAYS = 7;
const BTL_DUE_DAYS = 30;

const RUBRIC_BT1 = [
  {
    key: 'dung_yeu_cau',
    title: 'Đúng yêu cầu',
    description: 'Trả lời đủ các câu hỏi của đề, có ví dụ minh hoạ',
    max_points: 6,
    scope: 'individual',
  },
  {
    key: 'trinh_bay',
    title: 'Trình bày',
    description: 'Bố cục rõ, dẫn nguồn đầy đủ',
    max_points: 4,
    scope: 'individual',
  },
];

const RUBRIC_BTL = [
  {
    key: 'phan_tich',
    title: 'Phân tích yêu cầu',
    description: 'Xác định tác nhân, use case và yêu cầu phi chức năng',
    max_points: 3,
    scope: 'group',
  },
  {
    key: 'thiet_ke',
    title: 'Thiết kế',
    description: 'Thiết kế cơ sở dữ liệu và kiến trúc có giải thích lựa chọn',
    max_points: 3,
    scope: 'group',
  },
  {
    key: 'dong_gop',
    title: 'Đóng góp cá nhân',
    description: 'Phần việc cá nhân có minh chứng code, tài liệu hoặc biên bản họp',
    max_points: 4,
    scope: 'individual',
  },
];

const DEPARTMENTS = [
  { id: 1, code: 'CNTT', name: 'Khoa Công nghệ thông tin' },
  { id: 2, code: 'KT', name: 'Khoa Kinh tế' },
] as const;

type SeedUser = {
  email: string;
  displayName: string;
  role: 'ADMIN' | 'SENIOR_TEACHER' | 'TEACHER' | 'STUDENT';
  departmentCode: string | null;
  studentCode?: string;
};

const USERS: SeedUser[] = [
  {
    email: 'admin@uni.test',
    displayName: 'Quản trị hệ thống',
    role: 'ADMIN',
    departmentCode: null,
  },
  {
    email: 'truongkhoa.cntt@uni.test',
    displayName: 'Trần Thị Trưởng khoa',
    role: 'SENIOR_TEACHER',
    departmentCode: 'CNTT',
  },
  {
    email: 'gv.lan@uni.test',
    displayName: 'Nguyễn Thị Lan',
    role: 'TEACHER',
    departmentCode: 'CNTT',
  },
  {
    email: 'gv.hung@uni.test',
    displayName: 'Phạm Văn Hùng',
    role: 'TEACHER',
    departmentCode: 'KT',
  },
  {
    email: 'sv.an@uni.test',
    displayName: 'Lê Văn An',
    role: 'STUDENT',
    departmentCode: 'CNTT',
    studentCode: 'SV001',
  },
  {
    email: 'sv.binh@uni.test',
    displayName: 'Đỗ Thị Bình',
    role: 'STUDENT',
    departmentCode: 'CNTT',
    studentCode: 'SV002',
  },
  {
    email: 'sv.chi@uni.test',
    displayName: 'Vũ Minh Chi',
    role: 'STUDENT',
    departmentCode: 'CNTT',
    studentCode: 'SV003',
  },
  {
    email: 'sv.dung@uni.test',
    displayName: 'Hoàng Tiến Dũng',
    role: 'STUDENT',
    departmentCode: 'CNTT',
    studentCode: 'SV004',
  },
  {
    email: 'sv.em@uni.test',
    displayName: 'Bùi Khánh Em',
    role: 'STUDENT',
    departmentCode: 'KT',
    studentCode: 'SV005',
  },
];

type SeedCourse = {
  code: string;
  term: string;
  title: string;
  departmentCode: string;
  teacherEmail: string;
  studentEmails: string[];
};

const COURSES: SeedCourse[] = [
  {
    code: 'INT3110',
    term: '2026-1',
    title: 'Phân tích và thiết kế hệ thống thông tin',
    departmentCode: 'CNTT',
    teacherEmail: 'gv.lan@uni.test',
    studentEmails: ['sv.an@uni.test', 'sv.binh@uni.test', 'sv.chi@uni.test', 'sv.dung@uni.test'],
  },
  {
    code: 'MKT2101',
    term: '2026-1',
    title: 'Marketing căn bản',
    departmentCode: 'KT',
    teacherEmail: 'gv.hung@uni.test',
    studentEmails: ['sv.em@uni.test'],
  },
];

async function seedDepartments(): Promise<Map<string, number>> {
  const byCode = new Map<string, number>();
  for (const dept of DEPARTMENTS) {
    const row = await prisma.department.upsert({
      where: { code: dept.code },
      create: { code: dept.code, name: dept.name },
      update: { name: dept.name },
      select: { id: true },
    });
    byCode.set(dept.code, row.id);
  }
  return byCode;
}

async function seedUsers(departments: Map<string, number>): Promise<Map<string, number>> {
  const byEmail = new Map<string, number>();
  for (const user of USERS) {
    const departmentId =
      user.departmentCode === null ? null : (departments.get(user.departmentCode) ?? null);
    const row = await prisma.user.upsert({
      where: { email: user.email },
      create: {
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        departmentId,
        studentCode: user.studentCode,
      },
      update: {
        displayName: user.displayName,
        role: user.role,
        departmentId,
        studentCode: user.studentCode,
      },
      select: { id: true },
    });
    byEmail.set(user.email, row.id);
  }
  return byEmail;
}

async function seedCourses(
  departments: Map<string, number>,
  users: Map<string, number>,
): Promise<Map<string, number>> {
  const byKey = new Map<string, number>();
  const now = Date.now();

  for (const course of COURSES) {
    const departmentId = departments.get(course.departmentCode);
    const teacherId = users.get(course.teacherEmail);
    if (departmentId === undefined || teacherId === undefined) {
      throw new Error(`seed: thiếu khoa hoặc giảng viên cho lớp ${course.code}`);
    }

    const row = await prisma.course.upsert({
      where: { code_term: { code: course.code, term: course.term } },
      create: {
        code: course.code,
        term: course.term,
        title: course.title,
        departmentId,
        teacherId,
      },
      update: { title: course.title, departmentId, teacherId },
      select: { id: true },
    });
    byKey.set(`${course.code}/${course.term}`, row.id);

    for (const email of course.studentEmails) {
      const userId = users.get(email);
      if (userId === undefined) {
        throw new Error(`seed: không có sinh viên ${email}`);
      }
      await prisma.enrollment.upsert({
        where: { courseId_userId: { courseId: row.id, userId } },
        create: { courseId: row.id, userId },
        update: {},
      });
    }

    await upsertAssignment({
      courseId: row.id,
      code: 'BT1',
      title: 'Bài tập 1: phân tích yêu cầu',
      kind: 'INDIVIDUAL',
      now,
      rubric: RUBRIC_BT1,
      dueInDays: BT1_DUE_DAYS,
    });
    await upsertAssignment({
      courseId: row.id,
      code: 'BTL',
      title: 'Bài tập lớn: thiết kế hệ thống',
      kind: 'GROUP',
      now,
      rubric: RUBRIC_BTL,
      dueInDays: BTL_DUE_DAYS,
    });
  }

  return byKey;
}

type AssignmentSeed = {
  courseId: number;
  code: string;
  title: string;
  kind: 'INDIVIDUAL' | 'GROUP';
  now: number;
  rubric: unknown;
  dueInDays: number;
};

async function upsertAssignment(spec: AssignmentSeed): Promise<void> {
  const dueAt = new Date(spec.now + spec.dueInDays * DAY_MS);
  await prisma.assignment.upsert({
    where: { courseId_code: { courseId: spec.courseId, code: spec.code } },
    create: {
      courseId: spec.courseId,
      code: spec.code,
      title: spec.title,
      kind: spec.kind,
      dueAt,
      rubric: spec.rubric as never,
    },
    update: { title: spec.title, kind: spec.kind, dueAt, rubric: spec.rubric as never },
  });
}

// --- Kho bài mẫu (T11): 16 bài hư cấu từ fixtures, nhập như bài khoá cũ từ file ---

type ArchiveSeedRow = {
  archive_id: number;
  department_id: number;
  course_code: string;
  term: string;
  title: string;
  text: string;
};

// cùng một đường so với src/seed.ts và dist/seed.js: apps/api/fixtures/archive-seed.jsonl
const ARCHIVE_FIXTURE = path.resolve(__dirname, '../fixtures/archive-seed.jsonl');

function loadArchiveSeed(): ArchiveSeedRow[] {
  return readFileSync(ARCHIVE_FIXTURE, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as ArchiveSeedRow);
}

// Trong fixture, department_id 1 là CNTT và 2 là KT; id thật lấy từ bảng departments.
const LEGACY_DEPARTMENT_CODES: Record<number, string | undefined> = { 1: 'CNTT', 2: 'KT' };

function legacyDepartmentId(departments: Map<string, number>, legacyId: number): number {
  const code = LEGACY_DEPARTMENT_CODES[legacyId];
  const id = code === undefined ? undefined : departments.get(code);
  if (id === undefined) {
    throw new Error(`seed: không ánh xạ được khoa cũ ${legacyId} trong archive-seed.jsonl`);
  }
  return id;
}

async function seedArchive(
  departments: Map<string, number>,
  users: Map<string, number>,
): Promise<number> {
  const adminId = users.get('admin@uni.test');
  if (adminId === undefined) {
    throw new Error('seed: thiếu quản trị viên cho kho bài');
  }
  const rows = loadArchiveSeed();
  for (const item of rows) {
    const legacyKey = `import:${item.archive_id}`;
    await prisma.archiveEntry.upsert({
      where: { legacyKey },
      create: {
        legacyKey,
        submissionId: null,
        departmentId: legacyDepartmentId(departments, item.department_id),
        courseCode: item.course_code,
        term: item.term,
        title: item.title,
        text: item.text,
        publishedById: adminId,
        unpublishedAt: null,
      },
      update: {
        departmentId: legacyDepartmentId(departments, item.department_id),
        courseCode: item.course_code,
        term: item.term,
        title: item.title,
        text: item.text,
        publishedById: adminId,
      },
    });
  }
  return rows.length;
}

async function main(): Promise<void> {
  const departments = await seedDepartments();
  const users = await seedUsers(departments);
  const courses = await seedCourses(departments, users);
  const archiveCount = await seedArchive(departments, users);
  console.log(
    `seed: ${departments.size} khoa, ${users.size} người dùng, ${courses.size} lớp học phần, ` +
      `${archiveCount} bài kho mẫu`,
  );
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
