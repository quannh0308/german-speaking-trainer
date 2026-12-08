/**
 * User State Sync - dual writes localStorage + DynamoDB.
 * DynamoDB is source of truth. localStorage is speed cache.
 * On load: fetch from DDB, merge into localStorage (DDB wins).
 * On write: write localStorage immediately + fire-and-forget PUT to DDB.
 */

import type { UserStateType } from '@german-trainer/shared';
import { api } from './api';
import { syncThemeFromCloud } from '../theme/theme';

const SYNC_PREFIX = 'synced_';

export async function syncFromCloud(stateType: UserStateType, localKey: string): Promise<void> {
  try {
    const cloudData = await api.get<unknown>(`/userstate/${stateType}`);
    if (cloudData) {
      localStorage.setItem(localKey, JSON.stringify(cloudData));
      localStorage.setItem(SYNC_PREFIX + stateType, new Date().toISOString());
    }
  } catch {
    // Offline or auth failure - use localStorage
  }
}

export function saveToCloud(stateType: UserStateType, data: unknown): void {
  // Fire and forget - don't block UI
  api.put(`/userstate/${stateType}`, data).catch(() => {});
}

export async function syncAllUserState(): Promise<void> {
  const pairs: [UserStateType, string][] = [
    ['vocabulary', 'vocabulary_bank'],
    ['streak', 'german_streak'],
    ['xp', 'german_xp'],
    ['badges', 'german_badges'],
    ['srs', 'srs-state'],
    ['progress', 'germanapp_progress'],
    ['drillprogress', 'grammar_drill_progress'],
  ];
  
  await Promise.allSettled([...pairs.map(([type, key]) => syncFromCloud(type, key)), syncThemeFromCloud()]);
}
