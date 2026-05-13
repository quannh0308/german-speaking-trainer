import { z } from "zod/v4";

/**
 * Schema for a vocabulary matching exercise.
 */
export const VocabularyExerciseSchema = z.object({
  type: z.literal("vocabulary"),
  question: z.string(),
  germanWord: z.string(),
  options: z.array(z.string()),
  correctAnswer: z.string(),
});

export type VocabularyExercise = z.infer<typeof VocabularyExerciseSchema>;

/**
 * Schema for a fill-in-the-blank exercise.
 */
export const FillBlankExerciseSchema = z.object({
  type: z.literal("fill-blank"),
  sentence: z.string(),
  blank: z.string(),
  options: z.array(z.string()),
  correctAnswer: z.string(),
});

export type FillBlankExercise = z.infer<typeof FillBlankExerciseSchema>;

/**
 * Schema for a listening comprehension exercise.
 */
export const ListeningExerciseSchema = z.object({
  type: z.literal("listening"),
  germanWord: z.string(),
  options: z.array(z.string()),
  correctAnswer: z.string(),
});

export type ListeningExercise = z.infer<typeof ListeningExerciseSchema>;

/**
 * Discriminated union of all exercise types.
 */
export const ExerciseSchema = z.discriminatedUnion("type", [
  VocabularyExerciseSchema,
  FillBlankExerciseSchema,
  ListeningExerciseSchema,
]);

export type Exercise = z.infer<typeof ExerciseSchema>;

/**
 * Schema for a single submitted answer from the frontend.
 */
export const SubmittedAnswerSchema = z.object({
  exerciseIndex: z.number().int().nonnegative(),
  answer: z.string(),
});

export type SubmittedAnswer = z.infer<typeof SubmittedAnswerSchema>;

/**
 * Schema for a graded exercise result.
 */
export const ExerciseResultSchema = z.object({
  exerciseIndex: z.number().int().nonnegative(),
  submittedAnswer: z.string(),
  correctAnswer: z.string(),
  isCorrect: z.boolean(),
});

export type ExerciseResult = z.infer<typeof ExerciseResultSchema>;

/**
 * Schema for the DynamoDB exercise set record.
 */
export const ExerciseSetSchema = z.object({
  PK: z.string().min(1),
  SK: z.string().min(1),
  exerciseId: z.string().min(1),
  sessionId: z.string().min(1),
  exercises: z.array(ExerciseSchema),
  results: z.array(ExerciseResultSchema).optional(),
  createdAt: z.iso.datetime(),
  submittedAt: z.iso.datetime().optional(),
});

export type ExerciseSet = z.infer<typeof ExerciseSetSchema>;

/**
 * Request schema for POST /exercises/generate.
 */
export const GenerateExercisesRequestSchema = z.object({
  sessionId: z.string().min(1),
  vocabulary: z.array(
    z.object({
      german: z.string().min(1),
      english: z.string().optional(),
    }),
  ),
});

export type GenerateExercisesRequest = z.infer<typeof GenerateExercisesRequestSchema>;

/**
 * Request schema for POST /exercises/{id}/submit.
 */
export const SubmitAnswersRequestSchema = z.object({
  answers: z.array(SubmittedAnswerSchema),
});

export type SubmitAnswersRequest = z.infer<typeof SubmitAnswersRequestSchema>;
