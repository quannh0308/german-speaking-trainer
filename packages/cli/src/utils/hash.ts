import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";

/**
 * Hash utilities for comparing local files with S3 ETags.
 *
 * S3 uses MD5 for ETags on single-part uploads. For multipart uploads,
 * the ETag has a `-N` suffix (e.g., "abc123-5") and cannot be compared
 * with a simple MD5 hash.
 */

/**
 * Computes the MD5 hash of a file using streaming reads.
 * Returns the hash as a lowercase hex string.
 */
export async function computeMD5(filePath: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const hash = createHash("md5");
    const stream = createReadStream(filePath);

    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", (err) => reject(err));
  });
}

/**
 * Computes the SHA256 hash of a file using streaming reads.
 * Returns the hash as a lowercase hex string.
 */
export async function computeSHA256(filePath: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(filePath);

    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", (err) => reject(err));
  });
}

/**
 * Compares a local file's MD5 hash with an S3 ETag.
 *
 * S3 ETags are quoted (e.g., `"d41d8cd98f00b204e9800998ecf8427e"`),
 * so quotes are stripped before comparison.
 *
 * For multipart uploads, ETags have a `-N` suffix (e.g., `"abc123-5"`).
 * In that case, comparison is not possible and this returns `false`
 * (the file must be re-downloaded).
 */
export async function matchesETag(filePath: string, etag: string): Promise<boolean> {
  // Strip surrounding quotes from the ETag
  const stripped = etag.replace(/^"/, "").replace(/"$/, "");

  // Multipart upload ETags contain a dash followed by the part count
  if (stripped.includes("-")) {
    return false;
  }

  const localHash = await computeMD5(filePath);
  return localHash === stripped;
}

/**
 * Computes the MD5 hash from a Buffer (useful for in-memory data).
 * Returns the hash as a lowercase hex string.
 */
export function computeMD5FromBuffer(buffer: Buffer): string {
  return createHash("md5").update(buffer).digest("hex");
}
