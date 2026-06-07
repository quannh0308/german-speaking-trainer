import { useEffect, useMemo, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import TopicTabs from '../components/TopicTabs';
import ContentCard from '../components/ContentCard';
import { listContent } from '../services/api-provider';
import type { ContentItem } from '../services/api-provider';

type ProgressMap = Record<string, { totalScore: number; maxScore: number; segmentsCompleted: number }>;

const DIFFICULTIES = [
  { label: 'All', value: null },
  { label: 'Beginner', value: 'beginner' },
  { label: 'Intermediate', value: 'intermediate' },
  { label: 'Advanced', value: 'advanced' },
] as const;

function ContentBrowser() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedTopic = searchParams.get("topic") || null;
  const selectedDifficulty = searchParams.get("difficulty") || null;
  const page = parseInt(searchParams.get("page") || "1");
  const setPage = useCallback((p: number | ((prev: number) => number)) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      const val = typeof p === "function" ? p(parseInt(next.get("page") || "1")) : p;
      next.set("page", String(val));
      return next;
    });
  }, [setSearchParams]);
  const [items, setItems] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Fetch user progress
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

    async function fetchContent() {
      setLoading(true);
      setError(null);

      try {
        const filters: Record<string, string> = {};
        if (selectedTopic) {
          filters.topic = selectedTopic;
        }
        if (selectedDifficulty) {
          filters.difficulty = selectedDifficulty;
        }
        filters.page = String(page);
        filters.pageSize = '20';

        const response = await listContent(filters);

        if (!cancelled) {
          setItems(response.items);
          setTotal(response.total ?? response.items.length);
          setTotalPages(response.totalPages ?? 1);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Failed to load content'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchContent();

    return () => {
      cancelled = true;
    };
  }, [selectedTopic, selectedDifficulty, page]);

  type PracticeStatus = 'new' | 'in-progress' | 'completed';

  const getStatus = (item: ContentItem): PracticeStatus => {
    const p = progress[item.id];
    if (!p || p.segmentsCompleted === 0) return 'new';
    if (p.segmentsCompleted >= item.totalSegments) return 'completed';
    return 'in-progress';
  };

  const sortedItems = useMemo(() => {
    const statusOrder: Record<PracticeStatus, number> = { 'new': 0, 'in-progress': 1, 'completed': 2 };
    const status = (item: ContentItem): PracticeStatus => {
      const p = progress[item.id];
      if (!p || p.segmentsCompleted === 0) return 'new';
      if (p.segmentsCompleted >= item.totalSegments) return 'completed';
      return 'in-progress';
    };
    return [...items].sort((a, b) => statusOrder[status(a)] - statusOrder[status(b)]);
  }, [items, progress]);

  const statusBadge = (status: PracticeStatus) => {
    if (status === 'new') return <span className="absolute top-2 right-2 px-2 py-0.5 text-xs font-semibold rounded-full bg-green-100 text-green-800 z-10">New</span>;
    if (status === 'in-progress') return <span className="absolute top-2 right-2 px-2 py-0.5 text-xs font-semibold rounded-full bg-yellow-100 text-yellow-800 z-10">In Progress</span>;
    return <span className="absolute top-2 right-2 px-2 py-0.5 text-xs font-semibold rounded-full bg-blue-100 text-blue-800 z-10">Completed</span>;
  };

  return (
    <div>
      <h2 className="text-2xl font-bold text-gray-900">Content Browser ({total})</h2>
      <p className="mt-2 text-gray-600">
        Browse German speaking content by topic and difficulty. Select an item to
        start a speaking practice session.
      </p>

      {/* Topic filter tabs */}
      <div className="mt-6">
        <TopicTabs
          selectedTopic={selectedTopic}
          onTopicChange={(t: string | null) => { setSearchParams(p => { const n = new URLSearchParams(p); if (t) n.set("topic", t); else n.delete("topic"); n.set("page", "1"); return n; }); }}
        />
      </div>

      {/* Difficulty filter */}
      <div className="flex gap-2 mb-6">
        {DIFFICULTIES.map((d) => {
          const isActive = selectedDifficulty === d.value;
          return (
            <button
              key={d.label}
              type="button"
              onClick={() => { setSearchParams(p => { const n = new URLSearchParams(p); if (d.value) n.set("difficulty", d.value); else n.delete("difficulty"); n.set("page", "1"); return n; }); }}
              className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors ${
                isActive
                  ? 'bg-indigo-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {d.label}
            </button>
          );
        })}
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex items-center justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
          <span className="ml-3 text-gray-600">Loading content...</span>
        </div>
      )}

      {/* Error state */}
      {!loading && error && (
        <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">
          <p className="font-medium">Error loading content</p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && items.length === 0 && (
        <div className="text-center py-16 text-gray-500">
          <p className="text-lg font-medium">No content found</p>
          <p className="mt-1 text-sm">
            Try adjusting your topic or difficulty filters.
          </p>
        </div>
      )}

      {/* Content grid */}
      {!loading && !error && items.length > 0 && (<>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {sortedItems.map((item) => (
            <div key={item.id} className="relative">
              {statusBadge(getStatus(item))}
              <ContentCard item={item} currentScore={progress[item.id]?.totalScore} onClick={() => navigate(`/player/${item.id}`)} />
            </div>
          ))}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-4 mt-6">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-4 py-2 rounded-lg bg-gray-100 dark:bg-gray-700 disabled:opacity-40 hover:bg-gray-200 dark:hover:bg-gray-600 font-medium"
            >
              ← Previous
            </button>
            <span className="text-sm text-gray-600 dark:text-gray-400">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="px-4 py-2 rounded-lg bg-gray-100 dark:bg-gray-700 disabled:opacity-40 hover:bg-gray-200 dark:hover:bg-gray-600 font-medium"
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
