import { z } from "zod/v4";

/**
 * Request schema for POST /sessions — create a new speaking session.
 */
export const CreateSessionRequestSchema = z.object({
  contentId: z.string().min(1),
});

export type CreateSessionRequest = z.infer<typeof CreateSessionRequestSchema>;

/**
 * Request schema for POST /sessions/{id}/recordings — request a presigned upload URL.
 */
export const RecordingRequestSchema = z.object({
  segmentIndex: z.number().int().nonnegative(),
  contentType: z.string().optional(),
});

export type RecordingRequest = z.infer<typeof RecordingRequestSchema>;

/**
 * Request schema for POST /sessions/{id}/analyze — trigger speech analysis.
 */
export const AnalyzeRequestSchema = z.object({
  segmentIndex: z.number().int().nonnegative(),
  expectedText: z.string().min(1),
});

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

/**
 * Schema for a single segment analysis result stored within a session record.
 */
export const SegmentResultSchema = z.object({
  segmentIndex: z.number().int().nonnegative(),
  score: z.number().nonnegative(),
  maxScore: z.number().nonnegative(),
  transcribedText: z.string(),
  analyzedAt: z.iso.datetime(),
});

export type SegmentResult = z.infer<typeof SegmentResultSchema>;

/**
 * Session status enum.
 */
export const SessionStatusEnum = z.enum(["active", "completed"]);

export type SessionStatus = z.infer<typeof SessionStatusEnum>;

/**
 * Schema for the DynamoDB session record.
 */
export const SessionRecordSchema = z.object({
  PK: z.string().min(1),
  SK: z.string().min(1),
  sessionId: z.string().min(1),
  userId: z.string().min(1),
  contentId: z.string().min(1),
  status: SessionStatusEnum,
  createdAt: z.iso.datetime(),
  segments: z.array(SegmentResultSchema),
  updatedAt: z.iso.datetime().optional(),
});

export type SessionRecord = z.infer<typeof SessionRecordSchema>;
