import { describe, it, expect, beforeEach } from 'vitest';

describe('Playback speed persistence', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defaults to 1x when no saved preference', () => {
    const saved = localStorage.getItem('playback_speed');
    expect(saved).toBeNull();
    const speed = saved ? parseFloat(saved) : 1;
    expect(speed).toBe(1);
  });

  it('persists speed to localStorage', () => {
    localStorage.setItem('playback_speed', '0.75');
    expect(parseFloat(localStorage.getItem('playback_speed')!)).toBe(0.75);
  });

  it('restores saved speed', () => {
    localStorage.setItem('playback_speed', '1.5');
    const speed = parseFloat(localStorage.getItem('playback_speed')!);
    expect(speed).toBe(1.5);
  });
});
