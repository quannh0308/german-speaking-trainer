import { execFile } from "node:child_process";
import { createWriteStream, existsSync } from "node:fs";
import { basename, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";

/**
 * Media download utility for the CLI import tool.
 *
 * Handles three cases:
 * 1. Local file path — validates existence and returns the path
 * 2. YouTube URLs — spawns yt-dlp to download the video as mp4
 * 3. Direct URLs — uses Node.js native fetch to download the file
 */

export interface DownloadResult {
  filePath: string;
  isVideo: boolean;
}

const VIDEO_EXTENSIONS = [".mp4", ".webm", ".mkv", ".avi", ".mov"];

/**
 * Determines whether a URL points to YouTube.
 */
export function isYouTubeUrl(url: string): boolean {
  return url.includes("youtube.com") || url.includes("youtu.be");
}

/**
 * Determines whether a file path or URL likely refers to a video file.
 */
export function isVideoSource(source: string): boolean {
  const lower = source.toLowerCase();
  if (VIDEO_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return true;
  }
  // YouTube URLs are always video
  if (isYouTubeUrl(source)) {
    return true;
  }
  return false;
}

/**
 * Downloads media from a YouTube URL using yt-dlp.
 * Preserves the full video as mp4 for overlay playback.
 */
export async function downloadFromYouTube(url: string, outputDir: string): Promise<string> {
  const outputTemplate = join(outputDir, "%(title)s.%(ext)s");

  return new Promise<string>((resolve, reject) => {
    execFile(
      "yt-dlp",
      [
        "--format",
        "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best",
        "--merge-output-format",
        "mp4",
        "--output",
        outputTemplate,
        "--print",
        "after_move:filepath",
        "--no-playlist",
        url,
      ],
      { maxBuffer: 10 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          const message = stderr?.trim() || error.message;
          reject(new Error(`yt-dlp failed: ${message}`));
          return;
        }

        const filePath = stdout.trim().split("\n").pop();
        if (!filePath || !existsSync(filePath)) {
          reject(new Error("yt-dlp did not produce an output file"));
          return;
        }

        resolve(filePath);
      }
    );
  });
}

/**
 * Downloads media from a direct URL using Node.js native fetch.
 * Streams the response body to a file in the output directory.
 */
export async function downloadFromUrl(url: string, outputDir: string): Promise<string> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Download failed: HTTP ${response.status} ${response.statusText}`);
  }

  if (!response.body) {
    throw new Error("Download failed: empty response body");
  }

  // Derive filename from URL path or Content-Disposition header
  const filename = deriveFilename(url, response.headers);
  const filePath = join(outputDir, filename);

  const nodeStream = Readable.fromWeb(response.body as import("stream/web").ReadableStream);
  const fileStream = createWriteStream(filePath);

  await pipeline(nodeStream, fileStream);

  return filePath;
}

/**
 * Derives a filename from the URL path or Content-Disposition header.
 */
function deriveFilename(url: string, headers: Headers): string {
  // Try Content-Disposition header first
  const disposition = headers.get("content-disposition");
  if (disposition) {
    const match = disposition.match(/filename="?([^";\n]+)"?/);
    if (match) {
      return sanitizeFilename(match[1].trim());
    }
  }

  // Fall back to URL path
  const urlPath = new URL(url).pathname;
  const name = basename(urlPath);

  if (name && name.includes(".")) {
    return sanitizeFilename(name);
  }

  // Default filename with timestamp
  return `download-${Date.now()}.mp4`;
}

/**
 * Sanitizes a filename by removing unsafe characters.
 */
function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 200);
}

/**
 * Validates that a local file exists and returns its path.
 */
export function resolveLocalFile(filePath: string): string {
  if (!existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }
  return filePath;
}

/**
 * Downloads or resolves media from a URL or local file path.
 *
 * - If the source is a local file path (--file), validates existence and returns it.
 * - If the source is a YouTube URL, spawns yt-dlp to download the video.
 * - If the source is any other URL, uses fetch to download the file.
 *
 * Returns the local file path and whether the source is a video.
 */
export async function downloadMedia(
  source: string,
  outputDir: string,
  options?: { isLocalFile?: boolean }
): Promise<DownloadResult> {
  // Case 1: Local file — just validate and return
  if (options?.isLocalFile) {
    const filePath = resolveLocalFile(source);
    return { filePath, isVideo: isVideoSource(filePath) };
  }

  // Case 2: YouTube URL — use yt-dlp
  if (isYouTubeUrl(source)) {
    const filePath = await downloadFromYouTube(source, outputDir);
    return { filePath, isVideo: true };
  }

  // Case 3: Direct URL — use fetch
  const filePath = await downloadFromUrl(source, outputDir);
  return { filePath, isVideo: isVideoSource(filePath) };
}
