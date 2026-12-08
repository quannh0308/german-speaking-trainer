export type MasteryLevel = 0 | 1 | 2 | 3;

export interface VocabWord {
  german: string;
  english: string;
  contentId: string;
  firstSeen: string;
  timesReviewed: number;
  lastReviewed: string | null;
  mastery: MasteryLevel;
  context?: string;
  contextTranslation?: string;
  topic?: string;
  level?: string;
}

export interface MasteryRecord {
  mastery: MasteryLevel;
  timesReviewed: number;
  lastReviewed: string | null;
}

export interface SRSCard {
  word: string;
  interval: number;
  ease: number;
  repetitions: number;
  nextReview: string;
  lastReview: string;
}
