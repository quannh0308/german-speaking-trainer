import { CEFR_LEVELS, DIFFICULTY_LEVELS, RIGHTS, TOPICS } from './content';
import type { CefrLevel, ContentItem, Rights } from './content';

export interface ContentFilters {
  topics?: string[];
  cefr?: CefrLevel[];
  rights?: Rights;
  series?: string;
  groupSeries?: boolean;
  /** Legacy single-facet filter, still accepted by GET /content. */
  difficulty?: string[];
  page?: number;
  pageSize?: number;
}

export interface ContentFacets {
  topic: Record<string, number>;
  cefr: Record<CefrLevel, number>;
  rights: Record<Rights, number>;
}

export interface ContentQueryResult {
  items: ContentItem[];
  total: number;
  facets: ContentFacets;
}

export const TOPIC_LABELS: Record<string, string> = {
  speeches: 'Echte Reden',
  conversations: 'Alltagsgespräche',
  fun: 'Spaß & Geschichten',
  fairytales: 'Märchen',
  daily: 'Daily Life',
  political: 'Political',
  science: 'Science',
  travel: 'Travel',
  food: 'Food',
  sports: 'Sports',
  culture: 'Culture',
  technology: 'Technology',
};

export function topicLabel(topic: string): string {
  return TOPIC_LABELS[topic] ?? topic.charAt(0).toUpperCase() + topic.slice(1);
}

function splitList(value: string | null): string[] {
  if (!value) return [];
  return [...new Set(value.split(',').map((v) => v.trim()).filter(Boolean))];
}

export function filtersToQuery(filters: ContentFilters): URLSearchParams {
  const q = new URLSearchParams();
  if (filters.topics?.length) q.set('topic', filters.topics.join(','));
  if (filters.cefr?.length) q.set('cefr', filters.cefr.join(','));
  if (filters.rights) q.set('rights', filters.rights);
  if (filters.difficulty?.length) q.set('difficulty', filters.difficulty.join(','));
  if (filters.series) q.set('series', filters.series);
  if (filters.groupSeries) q.set('groupSeries', 'true');
  if (filters.page !== undefined && filters.page !== 1) q.set('page', String(filters.page));
  if (filters.pageSize !== undefined) q.set('pageSize', String(filters.pageSize));
  return q;
}

/** Parses query params without validating values; see validateFilters. */
export function filtersFromQuery(query: URLSearchParams): ContentFilters {
  const filters: ContentFilters = {};
  const topics = splitList(query.get('topic'));
  if (topics.length) filters.topics = topics;
  const cefr = splitList(query.get('cefr')?.toUpperCase() ?? null);
  if (cefr.length) filters.cefr = cefr as CefrLevel[];
  const rights = query.get('rights');
  if (rights) filters.rights = rights as Rights;
  const difficulty = splitList(query.get('difficulty'));
  if (difficulty.length) filters.difficulty = difficulty;
  const series = query.get('series');
  if (series) filters.series = series;
  if (query.get('groupSeries') === 'true') filters.groupSeries = true;
  const page = query.get('page');
  if (page !== null) filters.page = Number(page);
  const pageSize = query.get('pageSize');
  if (pageSize !== null) filters.pageSize = Number(pageSize);
  return filters;
}

/** Returns an error message naming the allowed values, or null when every value is known. */
export function validateFilters(filters: ContentFilters, knownTopics: readonly string[] = TOPICS): string | null {
  const allowedTopics = [...new Set([...TOPICS, ...knownTopics])];
  const badTopic = filters.topics?.find((t) => !allowedTopics.includes(t));
  if (badTopic) return `Invalid topic "${badTopic}". Must be one of: ${allowedTopics.join(', ')}`;
  const badCefr = filters.cefr?.find((c) => !(CEFR_LEVELS as readonly string[]).includes(c));
  if (badCefr) return `Invalid cefr "${badCefr}". Must be one of: ${CEFR_LEVELS.join(', ')}`;
  if (filters.rights && !(RIGHTS as readonly string[]).includes(filters.rights)) {
    return `Invalid rights "${filters.rights}". Must be one of: ${RIGHTS.join(', ')}`;
  }
  const badDifficulty = filters.difficulty?.find((d) => !(DIFFICULTY_LEVELS as readonly string[]).includes(d));
  if (badDifficulty) return `Invalid difficulty "${badDifficulty}". Must be one of: ${DIFFICULTY_LEVELS.join(', ')}`;
  return null;
}

export function rightsOf(item: ContentItem): Rights {
  return item.monetizable ? 'own' : 'personal';
}

function collapseSeries(items: ContentItem[]): ContentItem[] {
  const groups = new Map<string, ContentItem[]>();
  const out: ContentItem[] = [];
  for (const item of items) {
    if (!item.series) {
      out.push(item);
      continue;
    }
    const parts = groups.get(item.series.id);
    if (parts) parts.push(item);
    else {
      groups.set(item.series.id, [item]);
      out.push(item);
    }
  }
  return out.map((item) => {
    if (!item.series) return item;
    const parts = groups.get(item.series.id)!;
    const first = parts.reduce((a, b) => (Number(b.series!.part) < Number(a.series!.part) ? b : a));
    const seriesDurationSec = parts.reduce((sum, p) => sum + (Number(p.durationSec) || 0), 0);
    return { ...first, seriesDurationSec };
  });
}

type Facet = 'topic' | 'cefr' | 'rights';

function matches(item: ContentItem, filters: ContentFilters, skip?: Facet): boolean {
  if (skip !== 'topic' && filters.topics?.length && !filters.topics.includes(item.topic)) return false;
  if (skip !== 'cefr' && filters.cefr?.length && !(item.cefr && filters.cefr.includes(item.cefr))) return false;
  if (skip !== 'rights' && filters.rights && rightsOf(item) !== filters.rights) return false;
  return true;
}

function countBy<K extends string>(items: ContentItem[], keys: readonly K[], keyOf: (i: ContentItem) => string | undefined) {
  const counts = Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
  for (const item of items) {
    const k = keyOf(item);
    if (k !== undefined && k in counts) counts[k as K] += 1;
  }
  return counts;
}

/**
 * Filters, sorts and counts a catalogue of META items. OR within a facet, AND across facets;
 * each facet's counts apply only the other facets' filters.
 */
export function applyContentQuery(all: ContentItem[], filters: ContentFilters): ContentQueryResult {
  let base = all;
  if (filters.difficulty?.length) base = base.filter((i) => filters.difficulty!.includes(i.difficulty));
  if (filters.series) {
    base = base
      .filter((i) => i.series?.id === filters.series)
      .sort((a, b) => Number(a.series!.part) - Number(b.series!.part));
  } else {
    base = [...base].sort((a, b) => String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')));
    if (filters.groupSeries) base = collapseSeries(base);
  }

  const topicKeys = [...new Set([...TOPICS, ...all.map((i) => i.topic)])];
  const facets: ContentFacets = {
    topic: countBy(base.filter((i) => matches(i, filters, 'topic')), topicKeys, (i) => i.topic),
    cefr: countBy(base.filter((i) => matches(i, filters, 'cefr')), CEFR_LEVELS, (i) => i.cefr),
    rights: countBy(base.filter((i) => matches(i, filters, 'rights')), RIGHTS, rightsOf),
  };
  const items = base.filter((i) => matches(i, filters));
  return { items, total: items.length, facets };
}
