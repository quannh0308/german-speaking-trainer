export type PracticeActivity = 'speaking' | 'practice' | 'srs_review' | 'grammar' | 'dictation' | 'dialog';

export interface Streak {
  current: number;
  longest: number;
  todayCount: number;
  lastActiveDate: string;
  history: string[];
}
