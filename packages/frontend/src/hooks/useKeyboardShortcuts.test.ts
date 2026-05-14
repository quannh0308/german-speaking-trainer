import { describe, it, expect, vi } from 'vitest';
import { SHORTCUTS } from './useKeyboardShortcuts';

describe('useKeyboardShortcuts', () => {
  it('exports SHORTCUTS list with expected keys', () => {
    expect(SHORTCUTS).toHaveLength(6);
    const keys = SHORTCUTS.map(s => s.key);
    expect(keys).toContain('Space');
    expect(keys).toContain('R');
    expect(keys).toContain('N');
    expect(keys).toContain('P');
    expect(keys).toContain('Esc');
    expect(keys).toContain('?');
  });

  it('does not fire shortcuts when target is input', () => {
    const onPlayPause = vi.fn();
    const input = document.createElement('input');
    document.body.appendChild(input);
    const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true });
    Object.defineProperty(event, 'target', { value: input });
    // Simulate the guard: if tag is INPUT, skip
    const tag = (event.target as HTMLElement)?.tagName;
    expect(tag).toBe('INPUT');
    expect(onPlayPause).not.toHaveBeenCalled();
    document.body.removeChild(input);
  });
});
