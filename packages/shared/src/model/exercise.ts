export interface VocabularyExercise {
  type: 'vocabulary';
  question: string;
  germanWord: string;
  options: string[];
  correctAnswer: string;
}

export interface FillBlankExercise {
  type: 'fill-blank';
  sentence: string;
  blank: string;
  options: string[];
  correctAnswer: string;
}

export interface ListeningExercise {
  type: 'listening';
  germanWord: string;
  options: string[];
  correctAnswer: string;
}

export type Exercise = VocabularyExercise | FillBlankExercise | ListeningExercise;

export interface VocabularyItem {
  german: string;
  english?: string;
}

export interface SubmittedAnswer {
  exerciseIndex: number;
  answer: string;
}

export interface ExerciseResult {
  exerciseIndex: number;
  submittedAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
}

export interface ExerciseSetRecord {
  exerciseId: string;
  sessionId: string;
  exercises: Exercise[];
  createdAt: string;
  results?: ExerciseResult[];
  correct?: number;
  incorrect?: number;
  submittedAt?: string;
}

export interface GenerateExercisesRequest {
  sessionId: string;
  vocabulary: VocabularyItem[];
}

export interface SubmitAnswersRequest {
  answers: SubmittedAnswer[];
}
