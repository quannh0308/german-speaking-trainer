import { describe, it, expect } from 'vitest';
import type { ContentDetail, LicenseType, Word } from './types';
import { TOPIC_CATEGORIES, DIFFICULTY_LEVELS, LICENSE_DEFINITIONS } from './constants';

describe('shared types', () => {
  it('LicenseType values are valid', () => {
    const license: LicenseType = 'owned';
    expect(license).toBe('owned');
  });

  it('Word interface is usable', () => {
    const word: Word = { german: 'Hallo', english: 'Hello', startTime: 0, endTime: 500 };
    expect(word.german).toBe('Hallo');
    expect(word.english).toBe('Hello');
    expect(word.endTime).toBeGreaterThan(word.startTime);
  });

  it('ContentItem interface is usable', () => {
    const item: ContentDetail = {
      id: 'test-1',
      title: 'Test Content',
      topic: 'science',
      difficulty: 'beginner',
      mediaType: 'video',
      mediaUrl: 'https://example.com/video.mp4',
      coverImageUrl: 'https://example.com/cover.jpg',
      license: 'owned',
      sourceAttribution: 'Original',
      monetizable: true,
      totalSegments: 1,
      maxScore: 100,
      createdAt: '2024-01-01T00:00:00Z',
      segments: [],
    };
    expect(item.id).toBe('test-1');
    expect(item.monetizable).toBe(true);
  });
});

describe('shared constants', () => {
  it('TOPIC_CATEGORIES has expected values', () => {
    expect(TOPIC_CATEGORIES).toContain('political');
    expect(TOPIC_CATEGORIES).toContain('science');
    expect(TOPIC_CATEGORIES).toContain('daily');
  });

  it('DIFFICULTY_LEVELS has expected values', () => {
    expect(DIFFICULTY_LEVELS).toContain('beginner');
    expect(DIFFICULTY_LEVELS).toContain('intermediate');
    expect(DIFFICULTY_LEVELS).toContain('advanced');
  });

  it('LICENSE_DEFINITIONS maps all license types', () => {
    expect(LICENSE_DEFINITIONS['owned'].monetizable).toBe(true);
    expect(LICENSE_DEFINITIONS['cc-educational'].monetizable).toBe(false);
    expect(LICENSE_DEFINITIONS['public-domain'].monetizable).toBe(true);
    expect(LICENSE_DEFINITIONS['personal-use-only'].monetizable).toBe(false);
  });

  it('LICENSE_DEFINITIONS entries have descriptions', () => {
    for (const [, def] of Object.entries(LICENSE_DEFINITIONS)) {
      expect(def.description).toBeDefined();
      expect(def.description.length).toBeGreaterThan(0);
    }
  });
});
