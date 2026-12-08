/**
 * Shared TypeScript types for the German Speaking Trainer application.
 */

/** License classification for content items. */
export type LicenseType =
  | 'owned'
  | 'cc-educational'
  | 'public-domain'
  | 'personal-use-only';

/** A single word within a content segment, with timing and translation. */
export interface Word {
  german: string;
  english: string;
  startTime: number; // ms
  endTime: number; // ms
}

/** A segment of content with German text, translation, timing, and word-level data. */
export interface ContentSegment {
  segmentIndex: number;
  germanText: string;
  englishTranslation: string;
  startTime: number; // ms
  endTime: number; // ms
  words: Word[];
  /** S3 key scenes/<contentId>/seg-<n>.jpg; the API returns a presigned URL. */
  imageUrl?: string;
}

/** A single piece of learning content with metadata, licensing, and segments. */
export interface ContentItem {
  id: string;
  title: string;
  topic: string;
  difficulty: string;
  mediaType: 'video' | 'audio-with-image';
  mediaUrl: string;
  coverImageUrl: string;
  /** S3 key video/<contentId>.mp4; the API returns a presigned URL. */
  videoUrl?: string;
  license: LicenseType;
  sourceAttribution: string;
  monetizable: boolean;
  totalSegments: number;
  maxScore: number;
  createdAt: string; // ISO 8601
  segments: ContentSegment[];
}

/** Pronunciation score for a completed speaking session. */
export interface Score {
  contentId: string;
  sessionId: string;
  segmentScores: Array<{
    segmentIndex: number;
    score: number;
    maxScore: number;
  }>;
  totalScore: number;
  maxScore: number;
  completedAt: string;
}

/** A speaking practice session for a content item. */
export interface Session {
  id: string;
  contentId: string;
  startedAt: string;
  completedAt?: string;
  segmentRecordings: Array<{
    segmentIndex: number;
    recordingUrl: string;
    score?: number;
  }>;
}

/** A follow-up exercise generated after a speaking session. */
export interface Exercise {
  id: string;
  sessionId: string;
  type: 'vocabulary' | 'fill-blank' | 'listening';
  question: string;
  options: string[];
  correctAnswer: string;
  learnerAnswer?: string;
  isCorrect?: boolean;
}
