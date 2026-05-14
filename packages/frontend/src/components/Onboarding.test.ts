import { describe, it, expect, beforeEach, vi } from 'vitest';
import { isOnboardingComplete, resetOnboarding } from './Onboarding';

describe('Onboarding', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('isOnboardingComplete returns false initially', () => {
    expect(isOnboardingComplete()).toBe(false);
  });

  it('isOnboardingComplete returns true after flag set', () => {
    localStorage.setItem('onboarding_complete', 'true');
    expect(isOnboardingComplete()).toBe(true);
  });

  it('resetOnboarding clears the flag', () => {
    localStorage.setItem('onboarding_complete', 'true');
    resetOnboarding();
    expect(isOnboardingComplete()).toBe(false);
  });
});
