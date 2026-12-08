import { useEffect, useState, type ReactNode } from 'react';
import { CEFR_LEVELS, TOPICS, topicLabel, type CefrLevel, type ContentFacets, type ContentFilters, type Rights } from '@german-trainer/shared';
import { LEVEL_BG, LEVEL_RING } from './CefrChip';

const TOPIC_PREVIEW = 12;

interface FilterPanelProps {
  filters: ContentFilters;
  facets?: ContentFacets;
  total: number;
  onChange: (next: ContentFilters) => void;
}

function toggle<T>(list: T[] | undefined, value: T): T[] {
  const cur = list ?? [];
  return cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
}

function Count({ n }: { n?: number }) {
  if (n === undefined) return null;
  return <span className="ml-1.5 text-[0.7rem] tabular-nums opacity-75">{n}</span>;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 md:flex-row md:items-start md:gap-4">
      <span className="text-xs font-semibold uppercase tracking-wider text-fg-subtle md:w-16 md:pt-1.5 shrink-0">{label}</span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

const PILL = 'inline-flex items-center px-3 py-1 rounded-full text-xs font-medium transition-colors disabled:opacity-35 disabled:cursor-not-allowed';
const PILL_OFF = 'bg-surface-2 text-fg-muted hover:bg-surface-3 hover:text-fg';
const PILL_ON = 'bg-accent text-accent-fg';

function FilterRows({ filters, facets, onChange }: Omit<FilterPanelProps, 'total'>) {
  const [allTopics, setAllTopics] = useState(false);
  const cefr = filters.cefr ?? [];
  const topics = filters.topics ?? [];

  const topicKeys = (facets ? Object.keys(facets.topic) : [...TOPICS])
    .sort((a, b) => {
      if (a === 'speeches') return -1;
      if (b === 'speeches') return 1;
      return (facets?.topic[b] ?? 0) - (facets?.topic[a] ?? 0) || topicLabel(a).localeCompare(topicLabel(b));
    });
  const shown = allTopics ? topicKeys : topicKeys.filter((t, i) => i < TOPIC_PREVIEW || topics.includes(t));
  const hidden = topicKeys.length - shown.length;

  const rightsOptions: Array<{ value?: Rights; label: string; count?: number }> = [
    { label: 'All', count: facets ? facets.rights.own + facets.rights.personal : undefined },
    { value: 'own', label: 'Monetizable', count: facets?.rights.own },
    { value: 'personal', label: 'Personal use', count: facets?.rights.personal },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Row label="Level">
        <button type="button" className={`${PILL} ${cefr.length === 0 ? PILL_ON : PILL_OFF}`} onClick={() => onChange({ ...filters, cefr: [], page: 1 })}>
          All
        </button>
        {CEFR_LEVELS.map((level: CefrLevel) => {
          const n = facets?.cefr[level];
          const on = cefr.includes(level);
          return (
            <button
              key={level}
              type="button"
              aria-pressed={on}
              disabled={n === 0 && !on}
              onClick={() => onChange({ ...filters, cefr: toggle(cefr, level), page: 1 })}
              className={`${PILL} ${LEVEL_BG[level]} text-level-fg font-bold ${
                on ? `ring-2 ring-offset-2 ring-offset-surface ${LEVEL_RING[level]} shadow-sm` : cefr.length ? 'opacity-50 hover:opacity-80' : 'opacity-80 hover:opacity-100'
              }`}
            >
              {level}
              <Count n={n} />
            </button>
          );
        })}
      </Row>

      <Row label="Topic">
        <button type="button" className={`${PILL} ${topics.length === 0 ? PILL_ON : PILL_OFF}`} onClick={() => onChange({ ...filters, topics: [], page: 1 })}>
          All
        </button>
        {shown.map((t) => {
          const n = facets?.topic[t];
          const on = topics.includes(t);
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              disabled={n === 0 && !on}
              onClick={() => onChange({ ...filters, topics: toggle(topics, t), page: 1 })}
              className={`${PILL} ${on ? PILL_ON : PILL_OFF}`}
            >
              {topicLabel(t)}
              <Count n={n} />
            </button>
          );
        })}
        {(hidden > 0 || allTopics) && (
          <button type="button" className={`${PILL} text-accent hover:bg-accent-soft`} onClick={() => setAllTopics((v) => !v)}>
            {allTopics ? 'Fewer' : `+${hidden} more`}
          </button>
        )}
      </Row>

      <Row label="Rights">
        <div className="inline-flex rounded-full bg-surface-2 p-0.5" role="radiogroup" aria-label="Rights">
          {rightsOptions.map((o) => {
            const on = filters.rights === o.value;
            return (
              <button
                key={o.label}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={o.count === 0 && !on}
                onClick={() => onChange({ ...filters, rights: o.value, page: 1 })}
                className={`${PILL} ${on ? 'bg-surface text-fg shadow-sm ring-1 ring-border-strong' : 'text-fg-muted hover:text-fg'}`}
              >
                {o.label}
                <Count n={o.count} />
              </button>
            );
          })}
        </div>
      </Row>
    </div>
  );
}

function ActiveChips({ filters, total, onChange }: Omit<FilterPanelProps, 'facets'>) {
  const chips: Array<{ key: string; label: string; remove: () => ContentFilters }> = [
    ...(filters.cefr ?? []).map((c) => ({ key: `c-${c}`, label: c, remove: () => ({ ...filters, cefr: filters.cefr!.filter((x) => x !== c) }) })),
    ...(filters.topics ?? []).map((t) => ({ key: `t-${t}`, label: topicLabel(t), remove: () => ({ ...filters, topics: filters.topics!.filter((x) => x !== t) }) })),
    ...(filters.rights ? [{ key: 'r', label: filters.rights === 'own' ? 'Monetizable' : 'Personal use', remove: () => ({ ...filters, rights: undefined }) }] : []),
    ...(filters.difficulty ?? []).map((d) => ({ key: `d-${d}`, label: d, remove: () => ({ ...filters, difficulty: filters.difficulty!.filter((x) => x !== d) }) })),
  ];
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-semibold text-fg tabular-nums">{total} lessons</span>
      {chips.map((c) => (
        <span key={c.key} className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-full bg-accent-soft text-accent-strong text-xs font-medium capitalize">
          {c.label}
          <button type="button" aria-label={`Remove ${c.label}`} className="h-4 w-4 grid place-items-center rounded-full hover:bg-accent hover:text-accent-fg" onClick={() => onChange({ ...c.remove(), page: 1 })}>
            ×
          </button>
        </span>
      ))}
      {chips.length > 0 && (
        <button type="button" className="text-xs font-medium text-fg-muted underline underline-offset-2 hover:text-accent" onClick={() => onChange({ page: 1 })}>
          Reset
        </button>
      )}
    </div>
  );
}

function summary(filters: ContentFilters): string {
  const parts = [
    filters.cefr?.length ? `Level: ${filters.cefr.join(', ')}` : null,
    filters.topics?.length ? filters.topics.map(topicLabel).join(', ') : null,
    filters.rights ? (filters.rights === 'own' ? 'Monetizable' : 'Personal use') : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'All levels · All topics';
}

export default function FilterPanel({ filters, facets, total, onChange }: FilterPanelProps) {
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSheetOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheetOpen]);

  return (
    <div className="mt-6 mb-6 flex flex-col gap-3">
      <div className="hidden md:block rounded-xl border border-border bg-surface p-4">
        <FilterRows filters={filters} facets={facets} onChange={onChange} />
      </div>

      <button
        type="button"
        onClick={() => setSheetOpen(true)}
        className="md:hidden flex items-center justify-between gap-2 w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm font-medium text-fg"
      >
        <span className="truncate">{summary(filters)}</span>
        <span aria-hidden="true" className="text-fg-subtle">▾</span>
      </button>

      <ActiveChips filters={filters} total={total} onChange={onChange} />

      {sheetOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label="Filters">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSheetOpen(false)} />
          <div className="relative max-h-[85vh] flex flex-col rounded-t-2xl bg-surface border-t border-border shadow-2xl">
            <div className="flex items-center justify-between px-4 pt-3 pb-2">
              <span className="mx-auto h-1 w-10 rounded-full bg-border-strong absolute left-1/2 -translate-x-1/2 top-2" aria-hidden="true" />
              <h3 className="text-base font-semibold text-fg mt-2">Filters</h3>
              <button type="button" className="mt-2 text-sm text-fg-muted hover:text-accent" onClick={() => onChange({ page: 1 })}>
                Reset
              </button>
            </div>
            <div className="overflow-y-auto px-4 pb-4">
              <FilterRows filters={filters} facets={facets} onChange={onChange} />
            </div>
            <div className="sticky bottom-0 border-t border-border bg-surface p-3">
              <button type="button" className="w-full rounded-xl bg-accent text-accent-fg py-3 text-sm font-semibold hover:bg-accent-strong" onClick={() => setSheetOpen(false)}>
                Show {total} lessons
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
