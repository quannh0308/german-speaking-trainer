export const TOPICS = ['political', 'science', 'daily', 'travel', 'food', 'sports', 'culture', 'technology'] as const;
export type Topic = (typeof TOPICS)[number];

export const DIFFICULTY_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number];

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
