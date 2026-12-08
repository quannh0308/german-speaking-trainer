export type GrammarQuestionType = 'article-choice' | 'fill-blank' | 'conjugation' | 'sentence-builder';

export interface GrammarQuestion {
  type: GrammarQuestionType;
  prompt: string;
  options?: string[];
  answer: string | string[];
  explanation?: string;
}

export interface GrammarDrill {
  id: string;
  title: string;
  topic: string;
  level: string;
  questions: GrammarQuestion[];
}
