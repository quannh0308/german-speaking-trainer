import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { ContentItem, ContentProgress } from '@german-trainer/shared';
import CefrChip from '../components/CefrChip';
import { CoverImage, formatMinutes, LockIcon, practiceStatus, StatusBadge } from '../components/lesson-status';
import { listContent } from '../services/api-provider';

type ProgressMap = Record<string, ContentProgress>;

function SeriesPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [parts, setParts] = useState<ContentItem[]>([]);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
    listContent({ series: id, pageSize: 500 })
      .then((r) => { if (!cancelled) setParts(r.items); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load series'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id]);

  const series = parts[0]?.series;
  const totalSec = parts.reduce((s, p) => s + (p.durationSec ?? 0), 0);

  return (
    <div className="max-w-3xl mx-auto">
      <Link to="/" className="text-sm text-fg-muted hover:text-accent">← Content Browser</Link>

      {loading && (
        <div className="flex items-center justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
          <span className="ml-3 text-fg-muted">Loading series...</span>
        </div>
      )}

      {!loading && error && (
        <div className="mt-4 rounded-md bg-danger-soft p-4 text-sm text-danger-strong">{error}</div>
      )}

      {!loading && !error && !series && (
        <p className="mt-8 text-center text-fg-subtle">Series not found.</p>
      )}

      {!loading && series && (<>
        <h2 className="mt-3 text-2xl font-bold text-fg">{series.title}</h2>
        <p className="mt-1 text-fg-muted">
          {series.speaker} · {series.date} · {parts.length} Teile{formatMinutes(totalSec) ? ` · ${formatMinutes(totalSec)}` : ''}
        </p>
        {!parts[0].monetizable && (
          <p className="mt-1 inline-flex items-center gap-1 text-xs text-fg-subtle"><LockIcon /> Personal use · {parts[0].sourceAttribution.split('.')[0]}</p>
        )}

        <ol className="mt-6 flex flex-col gap-2">
          {parts.map((p) => {
            const prog = progress[p.id];
            const status = practiceStatus(p, prog);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/player/${p.id}`)}
                  className="group w-full flex items-center gap-3 rounded-xl border border-border bg-surface p-2 pr-4 text-left hover:border-accent hover:bg-surface-2 transition-colors"
                >
                  <span className="w-8 text-center text-lg font-bold tabular-nums text-fg-subtle group-hover:text-accent">{p.series?.part}</span>
                  <span className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-surface-3">
                    <CoverImage item={p} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-fg truncate">{p.title}</span>
                    <span className="block text-xs text-fg-subtle">
                      {p.totalSegments} sentences{formatMinutes(p.durationSec) ? ` · ${formatMinutes(p.durationSec)}` : ''}
                      {status !== 'new' && prog ? ` · ${prog.totalScore}/${p.maxScore}` : ''}
                    </span>
                  </span>
                  <CefrChip level={p.cefr} />
                  <StatusBadge status={status} className="hidden sm:inline-block" />
                </button>
              </li>
            );
          })}
        </ol>
      </>)}
    </div>
  );
}

export default SeriesPage;
