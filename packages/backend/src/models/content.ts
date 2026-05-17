import { z } from "zod/v4";

/**
 * Enum values for content metadata fields.
 */
export const TopicEnum = z.enum(["political", "science", "daily", "travel", "food", "sports", "culture", "technology"]);
export const DifficultyEnum = z.enum(["beginner", "intermediate", "advanced"]);
export const MediaTypeEnum = z.enum(["video", "audio-with-image"]);
export const LicenseEnum = z.enum([
  "owned",
  "cc-educational",
  "public-domain",
  "personal-use-only",
]);

/**
 * Schema for a single word within a content segment.
 */
export const WordSchema = z.object({
  german: z.string().min(1),
  english: z.string().min(1),
  startTime: z.number().int().nonnegative(),
  endTime: z.number().int().nonnegative(),
});

export type Word = z.infer<typeof WordSchema>;

/**
 * Schema for a content segment (one subtitle/speaking unit within a content item).
 * Stored in DynamoDB with PK: "CONTENT#{contentId}", SK: "SEG#{segmentIndex}".
 */
export const ContentSegmentSchema = z.object({
  PK: z.string().min(1),
  SK: z.string().min(1),
  germanText: z.string().min(1),
  englishTranslation: z.string().min(1),
  startTime: z.number().int().nonnegative(),
  endTime: z.number().int().nonnegative(),
  words: z.array(WordSchema),
});

export type ContentSegment = z.infer<typeof ContentSegmentSchema>;

/**
 * Schema for a content item's metadata record.
 * Stored in DynamoDB with PK: "CONTENT#{id}", SK: "META".
 */
export const ContentItemSchema = z.object({
  PK: z.string().min(1),
  SK: z.literal("META"),
  title: z.string().min(1),
  topic: TopicEnum,
  difficulty: DifficultyEnum,
  mediaType: MediaTypeEnum,
  mediaUrl: z.string().min(1),
  coverImageUrl: z.string().min(1),
  license: LicenseEnum,
  sourceAttribution: z.string(),
  monetizable: z.boolean(),
  totalSegments: z.number().int().nonnegative(),
  maxScore: z.number().nonnegative(),
  createdAt: z.iso.datetime(),
});

export type ContentItem = z.infer<typeof ContentItemSchema>;
