export interface GrammarAnalysis {
  sentenceAnalysis: Array<{ sentence: string; structure: string; explanation: string }>;
  verbConjugation: Array<{ verb: string; infinitive: string; conjugation: Record<string, string> }>;
  nounCases: Array<{ noun: string; article: string; nominativ: string; akkusativ: string; dativ: string }>;
  keyRule: { title: string; explanation: string; example: string };
  commonMistakes: Array<{ mistake: string; correction: string; tip: string }>;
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
