import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const client = new S3Client({
  region: process.env.AWS_REGION || "us-east-1",
});

export const s3Client = client;

/** Default expiration for presigned GET URLs: 1 hour (3600 seconds) */
const DEFAULT_GET_EXPIRES_IN = 3600;

/**
 * GET links are signed at the start of a fixed window, so every request in the
 * same window gets the identical URL and the browser can reuse its cached file.
 */
const SIGNING_WINDOW_SECONDS = 3600;

/** Default expiration for presigned PUT URLs: 15 minutes (900 seconds) */
const DEFAULT_PUT_EXPIRES_IN = 900;

/**
 * Generate a presigned GET URL for downloading/streaming an S3 object.
 */
export async function getPresignedGetUrl(
  bucket: string,
  key: string,
  expiresIn: number = DEFAULT_GET_EXPIRES_IN,
): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
    ResponseCacheControl: `private, max-age=${SIGNING_WINDOW_SECONDS}`,
  });
  const windowMs = SIGNING_WINDOW_SECONDS * 1000;
  const signingDate = new Date(Math.floor(Date.now() / windowMs) * windowMs);
  return getSignedUrl(client, command, { expiresIn: expiresIn + SIGNING_WINDOW_SECONDS, signingDate });
}

/**
 * Generate a presigned PUT URL for uploading an object to S3.
 */
export async function getPresignedPutUrl(
  bucket: string,
  key: string,
  contentType?: string,
  expiresIn: number = DEFAULT_PUT_EXPIRES_IN,
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ...(contentType && { ContentType: contentType }),
  });
  return getSignedUrl(client, command, { expiresIn });
}
