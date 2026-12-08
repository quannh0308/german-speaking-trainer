import type { ContentDetail, ContentItem } from '@german-trainer/shared';
import { api } from './api';

// --- Interfaces ---

export interface ContentFilters {
  topic?: string;
  difficulty?: string;
  page?: number;
  pageSize?: number;
}

export interface ContentListResponse {
  items: ContentItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages?: number;
}

// --- API Methods ---

/**
 * List content items with optional filtering by topic, difficulty, and pagination.
 */
export async function listContent(filters?: ContentFilters): Promise<ContentListResponse> {
  const params = new URLSearchParams();

  if (filters?.topic) {
    params.set('topic', filters.topic);
  }
  if (filters?.difficulty) {
    params.set('difficulty', filters.difficulty);
  }
  if (filters?.page !== undefined) {
    params.set('page', String(filters.page));
  }
  if (filters?.pageSize !== undefined) {
    params.set('pageSize', String(filters.pageSize));
  }

  const query = params.toString();
  const path = query ? `/content?${query}` : '/content';

  return api.get<ContentListResponse>(path);
}

/**
 * Get a full content item by ID, including segments with transcripts and translations.
 */
export async function getContent(id: string): Promise<ContentDetail> {
  return api.get<ContentDetail>(`/content/${encodeURIComponent(id)}`);
}
