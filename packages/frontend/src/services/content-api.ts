import { filtersToQuery } from '@german-trainer/shared';
import type { ContentDetail, ContentFacets, ContentFilters, ContentItem } from '@german-trainer/shared';
import { api } from './api';

export type { ContentFilters } from '@german-trainer/shared';

export interface ContentListResponse {
  items: ContentItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages?: number;
  facets?: ContentFacets;
}

/**
 * List content items with optional faceted filters (topic, cefr, rights, series) and pagination.
 */
export async function listContent(filters?: ContentFilters): Promise<ContentListResponse> {
  const query = filtersToQuery(filters ?? {}).toString();
  return api.get<ContentListResponse>(query ? `/content?${query}` : '/content');
}

/**
 * Get a full content item by ID, including segments with transcripts and translations.
 */
export async function getContent(id: string): Promise<ContentDetail> {
  return api.get<ContentDetail>(`/content/${encodeURIComponent(id)}`);
}
