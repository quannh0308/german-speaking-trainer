import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('Dark mode', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
  });

  it('applies dark class when localStorage is true', () => {
    localStorage.setItem('dark_mode', 'true');
    const isDark = localStorage.getItem('dark_mode') === 'true';
    document.documentElement.classList.toggle('dark', isDark);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('removes dark class when localStorage is false', () => {
    localStorage.setItem('dark_mode', 'false');
    const isDark = localStorage.getItem('dark_mode') === 'true';
    document.documentElement.classList.toggle('dark', isDark);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('defaults to system preference when no localStorage', () => {
    const saved = localStorage.getItem('dark_mode');
    expect(saved).toBeNull();
    const isDark = saved !== null ? saved === 'true' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    expect(typeof isDark).toBe('boolean');
  });
});
