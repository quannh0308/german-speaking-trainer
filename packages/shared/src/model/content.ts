export const TOPICS = ['political', 'science', 'daily', 'travel', 'food', 'sports', 'culture', 'technology', 'speeches', 'conversations', 'fun', 'fairytales'] as const;
export type Topic = (typeof TOPICS)[number];

export const DIFFICULTY_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number];

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

/** own = monetizable content, personal = personal-use-only third-party content. */
export const RIGHTS = ['own', 'personal'] as const;
export type Rights = (typeof RIGHTS)[number];

export const LICENSE_TYPES = ['owned', 'cc-educational', 'public-domain', 'personal-use-only'] as const;
export type LicenseType = (typeof LICENSE_TYPES)[number];

export const MEDIA_TYPES = ['video', 'audio-with-image'] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

export interface Word {
  german: string;
  english: string;
  startTime: number;
  endTime: number;
}

export interface ContentSegment {
  germanText: string;
  englishTranslation: string;
  startTime: number;
  endTime: number;
  words: Word[];
  imageUrl?: string;
  audioUrl?: string;
  /** Set on dialog lessons: who says this line, and the Polly voice that speaks it. */
  speaker?: string;
  voiceId?: string;
}

export interface ContentItem {
  id: string;
  title: string;
  englishTitle?: string;
  topic: string;
  difficulty: string;
  mediaType: MediaType;
  mediaUrl: string;
  coverImageUrl: string;
  videoUrl?: string;
  /** Set on lessons cut from one real recording; part/parts give the chapter order. */
  series?: { id: string; title: string; speaker: string; date: string; part: number; parts: number };
  /** Summed duration of all parts; set only on a collapsed series item (groupSeries). */
  seriesDurationSec?: number;
  cefr?: CefrLevel;
  durationSec?: number;
  license: LicenseType;
  sourceAttribution: string;
  monetizable: boolean;
  totalSegments: number;
  maxScore: number;
  createdAt: string;
}

export interface ContentDetail extends ContentItem {
  segments: ContentSegment[];
}
