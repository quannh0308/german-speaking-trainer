export const SENTENCE_ROLES = ['subject', 'verb', 'accusative', 'dative', 'time', 'place', 'other'] as const;
export type SentenceRole = (typeof SENTENCE_ROLES)[number];

export const PERSONS = ['ich', 'du', 'er/sie/es', 'wir', 'ihr', 'sie/Sie'] as const;
export type Person = (typeof PERSONS)[number];

export interface GrammarReview {
  version: 2;
  rule: { title: string; summary: string; example: string; exampleEnglish: string };
  sentences: Array<{ german: string; english: string; parts: Array<{ text: string; role: SentenceRole }>; note: string }>;
  verbs: Array<{ infinitive: string; english: string; irregular: boolean; forms: Record<Person, string> }>;
  mistakes: Array<{ wrong: string; right: string; why: string }>;
}

export type DrillExerciseType = 'multiple_choice' | 'fill_blank' | 'word_order' | 'match_pairs';

export interface DrillExercise {
  type: DrillExerciseType;
  question: string;
  options?: string[] | Array<{ left: string; right: string }>;
  correctAnswer: string;
  hint: string;
  explanation: string;
}

export interface DrillAnswer {
  exerciseIndex: number;
  answer: string;
  attempts: number;
}

export interface DrillExerciseScore {
  index: number;
  score: number;
  maxScore: number;
}
