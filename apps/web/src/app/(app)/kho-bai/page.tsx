import { Forbidden } from '@/components/Forbidden';
import { ApiError } from '@/lib/api-client';
import { GRADE_BAND_LABEL, labelOf } from '@/lib/constants';
import { authedFetch, requireRole } from '@/lib/session';
import { Alert, Button, Card, EmptyState, Field, PageHeader, StatusBadge } from '@/ui';

type ArchiveSearchHit = {
  archive_id: number;
  chunk_id: string;
  title: string;
  course_code: string;
  term: string;
  score: number;
  text: string;
};

type SearchOut = {
  hits: ArchiveSearchHit[];
  indexSha256: string;
};

type ArchiveListItem = {
  id: number;
  title: string;
  courseCode: string;
  term: string;
  gradeBand: string | null;
  publishedAt: string;
};

const SEARCH_UNAVAILABLE = 'Chưa tìm được lúc này, thử lại sau ít phút';

async function loadGradeBands(): Promise<Map<number, string>> {
  try {
    const items = await authedFetch<ArchiveListItem[]>('/archive?limit=50');
    const entries = items
      .filter((item): item is ArchiveListItem & { gradeBand: string } => item.gradeBand !== null)
      .map((item) => [item.id, item.gradeBand] as const);
    return new Map(entries);
  } catch {
    return new Map();
  }
}

async function runArchiveSearch(
  query: string,
): Promise<{ ok: true; hits: ArchiveSearchHit[] } | { ok: false; message: string }> {
  try {
    const res = await authedFetch<SearchOut>('/archive/search', {
      method: 'POST',
      body: JSON.stringify({ query, k: 10 }),
    });
    return { ok: true, hits: res.hits };
  } catch (err) {
    if (err instanceof ApiError && err.status === 503) {
      return { ok: false, message: SEARCH_UNAVAILABLE };
    }
    if (err instanceof ApiError) {
      return { ok: false, message: err.message };
    }
    throw err;
  }
}

function formatGradeBand(bandKey: string | undefined): string {
  if (bandKey === undefined) {
    return 'Xếp loại: Kho khoá trước';
  }
  return `Xếp loại: ${labelOf(GRADE_BAND_LABEL, bandKey)}`;
}

function SearchHitList({
  hits,
  bands,
}: {
  hits: readonly ArchiveSearchHit[];
  bands: ReadonlyMap<number, string>;
}) {
  if (hits.length === 0) {
    return (
      <Card>
        <EmptyState title="Không có bài nào khớp trong khoa của bạn." />
      </Card>
    );
  }

  return (
    <div className="stack">
      {hits.map((hit) => {
        const bandKey = bands.get(hit.archive_id);
        return (
          <article key={hit.chunk_id} className="card">
            <div className="cardHead">
              <div className="cardHeadText">
                <h2 className="cardTitle">{hit.title}</h2>
              </div>
              <div className="inlineActions">
                <StatusBadge label={`${hit.course_code} · ${hit.term}`} tone="info" />
                <StatusBadge
                  label={formatGradeBand(bandKey)}
                  tone={bandKey !== undefined ? 'success' : 'neutral'}
                />
              </div>
            </div>
            <p>{hit.text}</p>
          </article>
        );
      })}
    </div>
  );
}

export default async function ArchiveSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { me, allowed } = await requireRole(['TEACHER', 'SENIOR_TEACHER']);
  if (!allowed) {
    return <Forbidden role={me.role} />;
  }

  const params = await searchParams;
  const query = typeof params.q === 'string' ? params.q.trim() : '';
  const [searchResult, bands] =
    query !== ''
      ? await Promise.all([runArchiveSearch(query), loadGradeBands()])
      : [null, new Map<number, string>()];

  return (
    <div className="pageStack">
      <PageHeader
        title="Kho bài khoá trước"
        lede="Tra cứu tài liệu ẩn danh trong phạm vi khoa của bạn để đối chiếu đề tài qua các khoá."
      />

      <Card>
        <form method="GET" action="/kho-bai" className="formStack">
          <Field
            label="Từ khoá hoặc chủ đề cần tìm"
            name="q"
            defaultValue={query}
            placeholder="Ví dụ: hệ thống mượn trả sách, dự báo nhu cầu..."
          />
          <div className="formFoot">
            <Button type="submit" variant="primary">
              Tìm
            </Button>
            <small className="muted">Lần tìm này được ghi nhật ký</small>
          </div>
        </form>
      </Card>

      {searchResult !== null && !searchResult.ok && (
        <Alert tone="error">{searchResult.message}</Alert>
      )}

      {searchResult !== null && searchResult.ok && (
        <SearchHitList hits={searchResult.hits} bands={bands} />
      )}
    </div>
  );
}
