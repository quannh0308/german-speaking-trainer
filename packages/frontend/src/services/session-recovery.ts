const STORAGE_KEY = 'session_recovery';

export interface SavedSessionState {
  contentId: string;
  segmentIndex: number;
  scores: Record<number, { score: number; maxScore: number }>;
  savedAt: string;
}

export function saveSessionState(state: SavedSessionState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function getSavedSessionState(contentId: string): SavedSessionState | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const state: SavedSessionState = JSON.parse(raw);
    if (state.contentId !== contentId) return null;
    return state;
  } catch {
    return null;
  }
}

export function clearSessionState(): void {
  localStorage.removeItem(STORAGE_KEY);
}
