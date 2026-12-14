import { useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

export const CONTENT_FILTERS_KEY = 'gst.contentFilters';

export function readRememberedQuery(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

export function writeRememberedQuery(key: string, query: string): void {
  try {
    localStorage.setItem(key, query);
  } catch {
    return;
  }
}

export function useRememberedQuery(key: string) {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryKey = searchParams.toString();
  const changedByUser = useRef(false);

  useEffect(() => {
    if (queryKey === '' && !changedByUser.current) {
      const saved = readRememberedQuery(key);
      if (saved) {
        setSearchParams(new URLSearchParams(saved), { replace: true });
        return;
      }
    }
    changedByUser.current = false;
    writeRememberedQuery(key, queryKey);
  }, [key, queryKey, setSearchParams]);

  const setQuery = useCallback(
    (next: URLSearchParams) => {
      changedByUser.current = true;
      setSearchParams(next);
    },
    [setSearchParams],
  );

  return { queryKey, setQuery };
}
