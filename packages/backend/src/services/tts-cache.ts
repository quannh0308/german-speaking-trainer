/**
 * TTS cache service — checks S3 for cached Polly audio (by text hash)
 * before calling Polly, and stores new audio for reuse.
 */

import { createHash } from "crypto";
import { HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { s3Client, getPresignedGetUrl } from "../utils/s3.js";
import { getEnv } from "../utils/env.js";

/**
 * Normalize text for consistent hashing.
 * Lowercases and trims whitespace.
 */
function normalizeText(text: string): string {
  return text.toLowerCase().trim();
}

/**
 * Generate a SHA-256 hash of the normalized text for use as the S3 key.
 */
function hashText(text: string): string {
  const normalized = normalizeText(text);
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}

/**
 * Build the S3 object key for a given text hash.
 */
function buildKey(hash: string): string {
  return `${hash}.mp3`;
}

/**
 * Look up cached TTS audio by text content.
 * Returns a presigned GET URL if the audio is already cached, null otherwise.
 */
export async function getCachedTtsUrl(
  text: string,
): Promise<string | null> {
  const bucket = getEnv().AUDIO_CACHE_BUCKET_NAME;
  const hash = hashText(text);
  const key = buildKey(hash);

  try {
    await s3Client.send(
      new HeadObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );

    // Object exists — generate a presigned GET URL
    return getPresignedGetUrl(bucket, key);
  } catch (err: unknown) {
    // If the object does not exist, HeadObject throws a NotFound / 404 error
    if (isNotFoundError(err)) {
      return null;
    }
    // Re-throw unexpected errors
    throw err;
  }
}

/**
 * Store synthesized TTS audio in the S3 cache bucket.
 * Returns a presigned GET URL for the stored audio.
 */
export async function cacheTtsAudio(
  text: string,
  audioBuffer: Uint8Array,
): Promise<string> {
  const bucket = getEnv().AUDIO_CACHE_BUCKET_NAME;
  const hash = hashText(text);
  const key = buildKey(hash);

  await s3Client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: audioBuffer,
      ContentType: "audio/mpeg",
    }),
  );

  return getPresignedGetUrl(bucket, key);
}

/**
 * Check if an error is a "not found" response from S3 HeadObject.
 */
function isNotFoundError(err: unknown): boolean {
  if (typeof err !== "object" || err === null) {
    return false;
  }
  const error = err as { name?: string; $metadata?: { httpStatusCode?: number } };
  return (
    error.name === "NotFound" ||
    error.name === "NoSuchKey" ||
    error.$metadata?.httpStatusCode === 404
  );
}
