/**
 * Shared constants for the German Speaking Trainer application.
 */

import type { LicenseType } from './types';

/** Available topic categories for content items. */
export const TOPIC_CATEGORIES = ['political', 'science', 'daily'] as const;

/** Available difficulty levels for content items. */
export const DIFFICULTY_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;

/** License definitions mapping each LicenseType to its properties. */
export const LICENSE_DEFINITIONS: Record<
  LicenseType,
  { description: string; monetizable: boolean }
> = {
  owned: {
    description: 'Content you created or AI-generated',
    monetizable: true,
  },
  'cc-educational': {
    description: 'Creative Commons licensed for educational use',
    monetizable: false,
  },
  'public-domain': {
    description: 'Public domain content (e.g., Bundestag proceedings)',
    monetizable: true,
  },
  'personal-use-only': {
    description: 'Third-party content for personal educational use only',
    monetizable: false,
  },
};
