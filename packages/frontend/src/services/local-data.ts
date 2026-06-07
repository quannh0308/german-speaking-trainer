import type { ContentItem, ContentDetail, ContentFilters, ContentListResponse } from './content-api';

interface RawContentJson {
  contentItem: {
    PK?: string; pk?: string;
    SK?: string; sk?: string;
    id?: string;
    title: string;
    englishTitle?: string;
    topic: string;
    difficulty: string;
    mediaType: string;
    mediaUrl: string;
    coverImageUrl: string;
    license: string;
    sourceAttribution: string;
    monetizable: boolean;
    totalSegments: number;
    maxScore: number;
    createdAt: string;
  };
  segments: Array<{
    PK?: string; pk?: string;
    SK?: string; sk?: string;
    id?: string;
    germanText: string;
    englishTranslation: string;
    startTime: number;
    endTime: number;
    words: Array<{ german: string; english: string; startTime: number; endTime: number }>;
  }>;
}

const contentModules = import.meta.glob('/data/content/*.json', { eager: true }) as Record<string, { default: RawContentJson }>;

function extractId(pk: string): string {
  return pk.replace('CONTENT#', '');
}

function parseItem(raw: RawContentJson): ContentItem {
  const c = raw.contentItem;
  return {
    id: c.id || extractId(c.pk || c.PK || ''),
    title: c.title,
    englishTitle: c.englishTitle,
    topic: c.topic,
    difficulty: c.difficulty,
    mediaType: c.mediaType,
    mediaUrl: c.mediaUrl,
    coverImageUrl: c.coverImageUrl,
    license: c.license,
    sourceAttribution: c.sourceAttribution,
    monetizable: c.monetizable,
    totalSegments: c.totalSegments,
    maxScore: c.maxScore,
    createdAt: c.createdAt,
  };
}

function parseDetail(raw: RawContentJson): ContentDetail {
  return {
    ...parseItem(raw),
    segments: raw.segments.map((s) => ({
      germanText: s.germanText,
      englishTranslation: s.englishTranslation,
      startTime: s.startTime,
      endTime: s.endTime,
      words: s.words,
    })),
  };
}

function getAllRaw(): RawContentJson[] {
  return Object.values(contentModules).map((m) => m.default ?? (m as unknown as RawContentJson));
}

/**
 * List all local content items with optional filtering.
 */
export function listContent(filters?: ContentFilters): ContentListResponse {
  let items = getAllRaw().map(parseItem);

  if (filters?.topic) {
    items = items.filter((i) => i.topic === filters.topic);
  }
  if (filters?.difficulty) {
    items = items.filter((i) => i.difficulty === filters.difficulty);
  }

  const page = filters?.page ?? 1;
  const pageSize = filters?.pageSize ?? 9999;
  const start = (page - 1) * pageSize;

  return {
    items: items.slice(start, start + pageSize),
    total: items.length,
    page,
    pageSize,
  };
}

/**
 * Get full content detail by ID from local JSON files.
 */
export function getContent(id: string): ContentDetail | null {
  const raw = getAllRaw().find((r) => r.contentItem.id || extractId(r.contentItem.pk || r.contentItem.PK || '') === id);
  return raw ? parseDetail(raw) : null;
}

/**
 * Get local dev server URL for media files.
 */
export function getMediaUrl(path: string): string {
  return `/data/content/media/${path}`;
}
