import { useEffect, useMemo, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { CONTENT_FILTERS_KEY, useRememberedQuery } from '../hooks/useRememberedQuery';
import { filtersFromQuery, filtersToQuery } from '@german-trainer/shared';
import type { ContentFacets, ContentFilters, ContentItem, ContentProgress } from '@german-trainer/shared';
import ContentCard from '../components/ContentCard';
import SeriesCard from '../components/SeriesCard';
import FilterPanel from '../components/FilterPanel';
import { practiceStatus, type PracticeStatus } from '../components/lesson-status';
import { listContent } from '../services/api-provider';

type ProgressMap = Record<string, ContentProgress>;

const PAGE_SIZE = 20;

function ContentBrowser() {
  const navigate = useNavigate();
  const { queryKey, setQuery } = useRememberedQuery(CONTENT_FILTERS_KEY);
  const filters = useMemo(() => filtersFromQuery(new URLSearchParams(queryKey)), [queryKey]);
  const page = Number.isInteger(filters.page) && filters.page! > 0 ? filters.page! : 1;

  const setFilters = useCallback(
    (next: ContentFilters) => setQuery(filtersToQuery({ ...next, groupSeries: undefined, pageSize: undefined })),
    [setQuery],
  );
  const setPage = (p: number) => setFilters({ ...filters, page: p });

  const [items, setItems] = useState<ContentItem[]>([]);
  const [facets, setFacets] = useState<ContentFacets | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    (async () => {
      try {
        const { api } = await import('../services/api');
        const result = await api.get<{ progress: ProgressMap }>('/scores');
        setProgress(result.progress || {});
      } catch { /* ignore */ }
    })();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    listContent({ ...filters, groupSeries: true, page, pageSize: PAGE_SIZE })
      .then((response) => {
        if (cancelled) return;
        setItems(response.items);
        setFacets(response.facets);
        setTotal(response.total ?? response.items.length);
        setTotalPages(response.totalPages ?? 1);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load content');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filters, page]);

  const sortedItems = useMemo(() => {
    const order: Record<PracticeStatus, number> = { new: 0, 'in-progress': 1, completed: 2 };
    return [...items].sort((a, b) => order[practiceStatus(a, progress[a.id])] - order[practiceStatus(b, progress[b.id])]);
  }, [items, progress]);

  return (
    <div>
      <h2 className="text-2xl font-bold text-fg">Content Browser ({total})</h2>
      <p className="mt-2 text-fg-muted">
        Browse German speaking content by level, topic and rights. Select an item to
        start a speaking practice session.
      </p>

      <FilterPanel filters={filters} facets={facets} total={total} onChange={setFilters} />

      {loading && (
        <div className="flex items-center justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
          <span className="ml-3 text-fg-muted">Loading content...</span>
        </div>
      )}

      {!loading && error && (
        <div className="rounded-md bg-danger-soft p-4 text-sm text-danger-strong">
          <p className="font-medium">Error loading content</p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="text-center py-16 text-fg-subtle">
          <p className="text-lg font-medium">No content found</p>
          <p className="mt-1 text-sm">Try adjusting your level, topic or rights filters.</p>
        </div>
      )}

      {!loading && !error && items.length > 0 && (<>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {sortedItems.map((item) =>
            item.series ? (
              <SeriesCard key={item.id} item={item} onClick={() => navigate(`/series/${encodeURIComponent(item.series!.id)}`)} />
            ) : (
              <ContentCard key={item.id} item={item} progress={progress[item.id]} onClick={() => navigate(`/player/${item.id}`)} />
            ),
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-4 mt-6">
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page <= 1}
              className="px-4 py-2 rounded-lg bg-surface-2 disabled:opacity-40 hover:bg-surface-3 font-medium"
            >
              ← Previous
            </button>
            <span className="text-sm text-fg-muted">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage(Math.min(totalPages, page + 1))}
              disabled={page >= totalPages}
              className="px-4 py-2 rounded-lg bg-surface-2 disabled:opacity-40 hover:bg-surface-3 font-medium"
            >
              Next →
            </button>
          </div>
        )}
      </>)}
    </div>
  );
}

export default ContentBrowser;
