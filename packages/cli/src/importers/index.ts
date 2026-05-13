/**
 * Importer index — URL pattern detection and routing.
 *
 * Checks a URL against each source-specific importer's detection function
 * and returns the appropriate importer result with pre-set licensing metadata.
 *
 * Detection order: YouTube → Deutsche Welle → Bundestag → null
 */

import type { LicenseType } from "../commands/import-content.js";
import { isYouTubeUrl, importFromYouTube } from "./youtube-importer.js";
import { isDWUrl, importFromDW } from "./dw-importer.js";
import { isBundestagUrl, importFromBundestag } from "./bundestag-importer.js";

// --- Types ---

export interface DetectedImporter {
  source: "youtube" | "dw" | "bundestag";
  license: LicenseType;
  sourceAttribution: string;
  mediaUrl?: string;
  title?: string;
  warning?: string;
}

// --- Detection ---

/**
 * Detects which importer should handle the given URL based on URL patterns.
 *
 * Detection order:
 * 1. YouTube (youtube.com, youtu.be)
 * 2. Deutsche Welle (dw.com, dw.de)
 * 3. Bundestag (bundestag.de)
 * 4. null — no specific importer detected
 *
 * When an importer is detected, it fetches metadata (and for DW/Bundestag,
 * extracts the actual media download URL from the page).
 */
export async function detectImporter(url: string): Promise<DetectedImporter | null> {
  // 1. YouTube
  if (isYouTubeUrl(url)) {
    const result = await importFromYouTube(url);
    return {
      source: "youtube",
      license: result.license,
      sourceAttribution: result.sourceAttribution,
      mediaUrl: result.mediaUrl,
      title: result.title,
      warning: result.warning,
    };
  }

  // 2. Deutsche Welle
  if (isDWUrl(url)) {
    const result = await importFromDW(url);
    return {
      source: "dw",
      license: result.license,
      sourceAttribution: result.sourceAttribution,
      mediaUrl: result.mediaUrl,
      title: result.title,
    };
  }

  // 3. Bundestag
  if (isBundestagUrl(url)) {
    const result = await importFromBundestag(url);
    return {
      source: "bundestag",
      license: result.license,
      sourceAttribution: result.sourceAttribution,
      mediaUrl: result.mediaUrl,
      title: result.title,
    };
  }

  // No specific importer detected
  return null;
}
