export interface ExamQuestion {
  id: string;
  type: string;
  audioText?: string;
  question?: string;
  text?: string;
  options?: string[];
  correctAnswer?: number;
  instruction?: string;
  fields?: { label: string; key: string; placeholder: string }[];
  keywords?: string[];
  minSentences?: number;
  expectedTopics?: string[];
  exampleAnswer?: string;
  points: number;
}

export interface ExamSection {
  id: string;
  name: string;
  nameEn: string;
  questions: ExamQuestion[];
}

export interface Exam {
  id: string;
  level: string;
  title: string;
  timeLimit: number;
  sections: ExamSection[];
}

export interface ExamAttempt {
  examId: string;
  score: number;
  maxScore: number;
  sections: { id: string; score: number; maxScore: number }[];
  completedAt: string;
  passed: boolean;
}
