import { useEffect, useState, useCallback } from 'react';

export interface KeyboardShortcutActions {
  onPlayPause?: () => void;
  onRecord?: () => void;
  onNextSegment?: () => void;
  onPreviousSegment?: () => void;
  onEscape?: () => void;
}

export function useKeyboardShortcuts(actions: KeyboardShortcutActions) {
  const [showHelp, setShowHelp] = useState(false);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    // Disable shortcuts when focus is in an input field
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if ((e.target as HTMLElement)?.isContentEditable) return;

    switch (e.key) {
      case ' ':
        e.preventDefault();
        actions.onPlayPause?.();
        break;
      case 'r':
      case 'R':
        actions.onRecord?.();
        break;
      case 'n':
      case 'N':
        actions.onNextSegment?.();
        break;
      case 'p':
      case 'P':
        actions.onPreviousSegment?.();
        break;
      case 'Escape':
        if (showHelp) setShowHelp(false);
        else actions.onEscape?.();
        break;
      case '?':
        setShowHelp(h => !h);
        break;
    }
  }, [actions, showHelp]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  return { showHelp, setShowHelp };
}

export const SHORTCUTS = [
  { key: 'Space', description: 'Play / Pause' },
  { key: 'R', description: 'Start / Stop recording' },
  { key: 'N', description: 'Next segment' },
  { key: 'P', description: 'Previous segment' },
  { key: 'Esc', description: 'Close popover / modal' },
  { key: '?', description: 'Show this help' },
];
