/**
 * YouTube content importer.
 *
 * Provides metadata for YouTube video imports. The actual download is
 * handled by media-download.ts's downloadFromYouTube function (yt-dlp).
 *
 * YouTube content is auto-set to "personal-use-only" license because
 * YouTube videos are NOT licensed for commercial redistribution.
 * A warning is printed whenever this importer is used.
 */

import { isYouTubeUrl as isYouTubeUrlUtil } from "../utils/media-download.js";

// --- Types ---

export interface ImporterResult {
  mediaUrl: string;
  license: "personal-use-only";
  sourceAttribution: string;
  title?: string;
  warning: string;
}

// --- Constants ---

const NON_COMMERCIAL_WARNING =
  "⚠️ YouTube content is for personal educational use only. " +
  "It is NOT licensed for commercial redistribution.";

// --- URL Detection ---

/**
 * Determines whether a URL points to YouTube.
 * Matches youtube.com and youtu.be domains.
 *
 * Re-exports the detection logic from media-download.ts for convenience.
 */
export function isYouTubeUrl(url: string): boolean {
  return isYouTubeUrlUtil(url);
}

// --- Warning ---

/**
 * Returns the non-commercial use warning message for YouTube content.
 */
export function getYouTubeWarning(): string {
  return NON_COMMERCIAL_WARNING;
}

// --- Helpers ---

/**
 * Attempts to extract a channel name from a YouTube URL.
 *
 * Supports patterns like:
 * - youtube.com/@ChannelName/...
 * - youtube.com/c/ChannelName/...
 * - youtube.com/channel/ChannelId/...
 * - youtube.com/user/UserName/...
 *
 * Returns undefined if the channel cannot be determined from the URL alone.
 */
function extractChannelFromUrl(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname;

    // Pattern: /@ChannelName
    const atMatch = pathname.match(/^\/@([^/]+)/);
    if (atMatch?.[1]) {
      return decodeURIComponent(atMatch[1]);
    }

    // Pattern: /c/ChannelName
    const cMatch = pathname.match(/^\/c\/([^/]+)/);
    if (cMatch?.[1]) {
      return decodeURIComponent(cMatch[1]);
    }

    // Pattern: /user/UserName
    const userMatch = pathname.match(/^\/user\/([^/]+)/);
    if (userMatch?.[1]) {
      return decodeURIComponent(userMatch[1]);
    }

    // Pattern: /channel/ChannelId (less human-readable but still useful)
    const channelMatch = pathname.match(/^\/channel\/([^/]+)/);
    if (channelMatch?.[1]) {
      return channelMatch[1];
    }
  } catch {
    // Invalid URL — fall through
  }

  return undefined;
}

/**
 * Builds the source attribution string for a YouTube import.
 * If a channel can be extracted from the URL, includes it.
 */
function buildSourceAttribution(url: string): string {
  const channel = extractChannelFromUrl(url);
  if (channel) {
    return `YouTube: ${channel}`;
  }
  return "YouTube";
}

// --- Main Import Function ---

/**
 * Imports metadata for a YouTube video URL.
 *
 * This function does NOT download the video — the actual download is
 * handled by media-download.ts's downloadFromYouTube function.
 * Instead, it validates the URL, sets the correct licensing metadata,
 * and returns the result with a non-commercial use warning.
 *
 * @param url - A YouTube video URL
 * @returns Import metadata with license set to "personal-use-only"
 * @throws Error if the URL is not a YouTube URL
 */
export async function importFromYouTube(url: string): Promise<ImporterResult> {
  if (!isYouTubeUrl(url)) {
    throw new Error(
      `Not a YouTube URL: "${url}". Expected a URL containing "youtube.com" or "youtu.be".`
    );
  }

  return {
    mediaUrl: url,
    license: "personal-use-only",
    sourceAttribution: buildSourceAttribution(url),
    warning: NON_COMMERCIAL_WARNING,
  };
}
