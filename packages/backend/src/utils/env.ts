import { z } from "zod/v4";

/**
 * Schema for required environment variables.
 * All values must be non-empty strings.
 */
const envSchema = z.object({
  CONTENT_TABLE_NAME: z.string().min(1),
  SCORES_TABLE_NAME: z.string().min(1),
  EXERCISES_TABLE_NAME: z.string().min(1),
  TRANSLATIONS_TABLE_NAME: z.string().min(1),
  DRILLS_TABLE_NAME: z.string().min(1),
  MEDIA_BUCKET_NAME: z.string().min(1),
  AUDIO_CACHE_BUCKET_NAME: z.string().min(1),
  RECORDINGS_BUCKET_NAME: z.string().min(1),
  SYNC_BUCKET_NAME: z.string().min(1),
  SYNC_QUEUE_URL: z.string().min(1),
  AWS_REGION: z.string().min(1),
  ALLOWED_ORIGIN: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | undefined;

/**
 * Parse and validate environment variables at Lambda cold start.
 * Results are cached so subsequent calls return the same object
 * without re-parsing.
 *
 * Throws a descriptive error if any required variable is missing or empty.
 */
export function getEnv(): Env {
  if (cachedEnv) {
    return cachedEnv;
  }

  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(
      `Missing or invalid environment variables:\n${issues}`,
    );
  }

  cachedEnv = result.data;
  return cachedEnv;
}
