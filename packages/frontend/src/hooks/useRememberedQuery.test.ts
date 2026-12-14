import { describe, it, expect, beforeEach } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderHook, act } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { useRememberedQuery } from './useRememberedQuery';

const KEY = 'test.filters';

function setup(initialPath: string) {
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(MemoryRouter, { initialEntries: [initialPath] }, children);
  return renderHook(
    () => ({ ...useRememberedQuery(KEY), location: useLocation(), navigate: useNavigate() }),
    { wrapper },
  );
}

describe('useRememberedQuery', () => {
  beforeEach(() => localStorage.clear());

  it('restores the last filters when the page opens without any', () => {
    localStorage.setItem(KEY, 'level=A1&topic=fun');
    const { result } = setup('/');
    expect(result.current.queryKey).toBe('level=A1&topic=fun');
    expect(result.current.location.search).toBe('?level=A1&topic=fun');
  });

  it('remembers filters the user picks', () => {
    const { result } = setup('/');
    act(() => result.current.setQuery(new URLSearchParams('level=B1')));
    expect(localStorage.getItem(KEY)).toBe('level=B1');
  });

  it('keeps filters cleared when the user clears them', () => {
    localStorage.setItem(KEY, 'level=A1');
    const { result } = setup('/');
    act(() => result.current.setQuery(new URLSearchParams()));
    expect(result.current.queryKey).toBe('');
    expect(localStorage.getItem(KEY)).toBe('');
  });

  it('brings filters back when a link to the bare page is clicked on the same page', () => {
    const { result } = setup('/?level=A2');
    act(() => result.current.navigate('/'));
    expect(result.current.queryKey).toBe('level=A2');
  });

  it('lets a URL with filters win over the remembered ones', () => {
    localStorage.setItem(KEY, 'level=A1');
    const { result } = setup('/?level=C1');
    expect(result.current.queryKey).toBe('level=C1');
    expect(localStorage.getItem(KEY)).toBe('level=C1');
  });
});
