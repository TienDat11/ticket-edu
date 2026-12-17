import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '#src/generated/prisma/client';
import { e2eEnv } from './env';

/**
 * Lấy câu SQL Prisma thật sự gửi đi rồi đọc kế hoạch chạy (EXPLAIN) của Postgres,
 * để test khẳng định câu đó dùng đúng index.
 *
 * - `SET LOCAL enable_seqscan = off` làm quét tuần tự "rất đắt" chứ không cấm: index dùng được
 *   thì planner chọn nó; câu viết sai (bọc cột trong hàm, ORDER BY lệch index) vẫn ra Seq Scan.
 * - Mỗi lần EXPLAIN dựng schema mới `plan_check` từ prisma/migrations trong transaction rồi rollback,
 *   nên kết quả không đổi theo dữ liệu test e2e khác để lại trong DB.
 * - Prisma ghi tên schema vào câu SQL ("public"."tasks"), nên đổi thành "plan_check" trước khi EXPLAIN.
 */

export type DbClient = PrismaClient;
export type CapturedQuery = { sql: string; params: unknown[] };

const MIGRATIONS_DIR = join(process.cwd(), 'prisma', 'migrations'); // vitest chạy trong apps/api
const PLAN_SCHEMA = 'plan_check';
const SKIPPED_STATEMENT = /^(--[^\n]*\n)*\s*CREATE (SCHEMA|EXTENSION)/u;
const DOLLAR_TAG = /^\$[A-Za-z_]*\$/u;

class RollbackSignal extends Error {}

let captured: CapturedQuery[] | null = null;

export const planDb = new PrismaClient({
  adapter: new PrismaPg({ connectionString: e2eEnv.DATABASE_URL }),
  log: [{ emit: 'event', level: 'query' }],
});

planDb.$on('query', (event) => {
  captured?.push({ sql: event.query, params: JSON.parse(event.params) as unknown[] });
});

/**
 * Chạy đúng một lệnh Prisma và trả câu SQL GỐC (câu đầu tiên) nó sinh ra.
 * Lệnh có `include` quan hệ có thể sinh thêm câu phụ; builder trong src giữ danh sách bằng `select` cột.
 */
export async function captureQuery(
  run: (db: DbClient) => Promise<unknown>,
): Promise<CapturedQuery> {
  captured = [];
  try {
    await run(planDb);
    const first = captured.at(0);
    if (first === undefined) {
      throw new Error('Lệnh Prisma không sinh câu SQL nào');
    }
    return first;
  } finally {
    captured = null;
  }
}

/**
 * Tách file migration thành từng câu theo dấu ";" nằm ngoài chuỗi, chú thích và khối $$ ... $$
 * (0002_audit_guard viết tay có hàm plpgsql và khối DO chứa ";" bên trong).
 */
export function splitSqlStatements(script: string): string[] {
  const statements: string[] = [];
  let start = 0;
  let index = 0;
  while (index < script.length) {
    const rest = script.slice(index);
    const dollarTag = DOLLAR_TAG.exec(rest)?.[0];
    if (rest.startsWith('--')) {
      const lineEnd = script.indexOf('\n', index);
      index = lineEnd === -1 ? script.length : lineEnd + 1;
    } else if (rest.startsWith("'")) {
      const close = script.indexOf("'", index + 1);
      index = close === -1 ? script.length : close + 1;
    } else if (dollarTag !== undefined) {
      const close = script.indexOf(dollarTag, index + dollarTag.length);
      index = close === -1 ? script.length : close + dollarTag.length;
    } else if (rest.startsWith(';')) {
      statements.push(script.slice(start, index));
      index += 1;
      start = index;
    } else {
      index += 1;
    }
  }
  statements.push(script.slice(start));
  return statements.map((statement) => statement.trim()).filter((statement) => statement !== '');
}

function migrationStatements(): string[] {
  return readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .flatMap((dir) =>
      splitSqlStatements(readFileSync(join(MIGRATIONS_DIR, dir, 'migration.sql'), 'utf8')),
    )
    .filter((statement) => !SKIPPED_STATEMENT.test(statement));
}

type PlanNode = { 'Index Name'?: string; Plans?: PlanNode[] };

function indexNames(node: PlanNode): string[] {
  const own = node['Index Name'] === undefined ? [] : [node['Index Name']];
  return [...own, ...(node.Plans ?? []).flatMap(indexNames)];
}

/** Tên các index mà kế hoạch chạy dùng (rỗng = quét tuần tự). */
export async function planIndexes(query: CapturedQuery): Promise<string[]> {
  const sql = query.sql.replaceAll('"public".', `"${PLAN_SCHEMA}".`);
  let names: string[] = [];
  try {
    await planDb.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`CREATE SCHEMA ${PLAN_SCHEMA}`);
      await tx.$executeRawUnsafe(`SET LOCAL search_path TO ${PLAN_SCHEMA}, public`);
      for (const statement of migrationStatements()) {
        await tx.$executeRawUnsafe(statement);
      }
      await tx.$executeRawUnsafe('SET LOCAL enable_seqscan = off');
      const rows = await tx.$queryRawUnsafe<{ 'QUERY PLAN': [{ Plan: PlanNode }] }[]>(
        `EXPLAIN (FORMAT JSON) ${sql}`,
        ...query.params,
      );
      const plan = rows.at(0)?.['QUERY PLAN'][0].Plan;
      names = plan === undefined ? [] : indexNames(plan);
      throw new RollbackSignal();
    });
  } catch (err) {
    if (!(err instanceof RollbackSignal)) {
      throw err;
    }
  }
  return names;
}
