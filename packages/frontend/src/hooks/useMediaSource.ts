import { useState, useEffect, useCallback, useRef } from 'react';
import type { ContentDetail } from '@german-trainer/shared';
import { getContent } from '../services/api-provider';

/** Default presigned URL lifetime assumption: 55 minutes (refresh before 1-hour expiry) */
const DEFAULT_URL_LIFETIME_MS = 55 * 60 * 1000;

export type MediaSourceStatus = 'idle' | 'loading' | 'success' | 'error';

export interface UseMediaSourceOptions {
  /** Content item ID to fetch media for */
  contentId: string | undefined;
  /** How long before the presigned URL is considered stale (ms). Defaults to 55 minutes. */
  urlLifetimeMs?: number;
}

export interface UseMediaSourceReturn {
  /** The presigned media URL (video or audio), or empty string if not yet loaded */
  mediaUrl: string;
  /** The presigned cover image URL, or empty string if not available */
  coverImageUrl: string;
  /** Full content detail including segments, metadata, etc. */
  contentDetail: ContentDetail | null;
  /** Current loading status */
  status: MediaSourceStatus;
  /** Error message if status is 'error' */
  error: string | null;
  /** Manually refresh the presigned URL (re-fetches content detail from API) */
  refresh: () => Promise<void>;
  /** Whether the URL is considered potentially expired and should be refreshed */
  isExpired: boolean;
}

/**
 * Custom hook that fetches a content item's presigned media URL from the backend API.
 *
 * Handles:
 * - Loading states (idle, loading, success, error)
 * - URL expiration detection with automatic staleness tracking
 * - Manual refresh mechanism for expired presigned URLs
 * - Cleanup on unmount or contentId change
 *
 * Usage:
 * ```tsx
 * const { mediaUrl, coverImageUrl, contentDetail, status, error, refresh } = useMediaSource({
 *   contentId: 'abc123',
 * });
 *
 * if (status === 'loading') return <Spinner />;
 * if (status === 'error') return <ErrorMessage message={error} onRetry={refresh} />;
 *
 * return <MediaPlayer src={mediaUrl} ... />;
 * ```
 */
export function useMediaSource({
  contentId,
  urlLifetimeMs = DEFAULT_URL_LIFETIME_MS,
}: UseMediaSourceOptions): UseMediaSourceReturn {
  const [mediaUrl, setMediaUrl] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [contentDetail, setContentDetail] = useState<ContentDetail | null>(null);
  const [status, setStatus] = useState<MediaSourceStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [isExpired, setIsExpired] = useState(false);

  // Track when the URL was last fetched to detect expiration
  const fetchedAtRef = useRef<number>(0);
  // Track whether the component is still mounted
  const mountedRef = useRef(true);
  // Track the current contentId to avoid stale updates
  const currentContentIdRef = useRef(contentId);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchMediaSource = useCallback(async () => {
    if (!contentId) {
      setStatus('idle');
      setMediaUrl('');
      setCoverImageUrl('');
      setContentDetail(null);
      setError(null);
      setIsExpired(false);
      return;
    }

    currentContentIdRef.current = contentId;
    setStatus('loading');
    setError(null);
    setIsExpired(false);

    try {
      const detail = await getContent(contentId);

      // Guard against stale responses (contentId changed while fetching)
      if (!mountedRef.current || currentContentIdRef.current !== contentId) {
        return;
      }

      setContentDetail(detail);
      setMediaUrl(detail.mediaUrl ?? '');
      setCoverImageUrl(detail.coverImageUrl ?? '');
      setStatus('success');
      fetchedAtRef.current = Date.now();
    } catch (err) {
      if (!mountedRef.current || currentContentIdRef.current !== contentId) {
        return;
      }

      const message = err instanceof Error ? err.message : 'Failed to load media source';
      setError(message);
      setStatus('error');
    }
  }, [contentId]);

  // Fetch on mount and when contentId changes
  useEffect(() => {
    fetchMediaSource();
  }, [fetchMediaSource]);

  // Set up expiration timer to mark URL as stale
  useEffect(() => {
    if (status !== 'success' || !urlLifetimeMs) return;

    const timer = setTimeout(() => {
      if (mountedRef.current) {
        setIsExpired(true);
      }
    }, urlLifetimeMs);

    return () => clearTimeout(timer);
  }, [status, urlLifetimeMs, fetchedAtRef.current]);

  // Manual refresh function — re-fetches the content to get a fresh presigned URL
  const refresh = useCallback(async () => {
    await fetchMediaSource();
  }, [fetchMediaSource]);

  return {
    mediaUrl,
    coverImageUrl,
    contentDetail,
    status,
    error,
    refresh,
    isExpired,
  };
}
