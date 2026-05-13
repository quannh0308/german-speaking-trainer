/**
 * Bundestag content importer.
 *
 * Downloads media from the Bundestag media library (mediathek) and
 * auto-sets license to "public-domain" with Bundestag source attribution.
 *
 * German parliamentary proceedings are public domain, making them
 * suitable for language learning applications and monetizable content.
 */

// --- Types ---

export interface ImporterResult {
  mediaUrl: string;
  license: "public-domain";
  sourceAttribution: string;
  title?: string;
}

// --- URL Detection ---

/**
 * Determines whether a URL belongs to the Bundestag.
 * Matches bundestag.de domains including subdomains.
 */
export function isBundestagUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.toLowerCase();
    return hostname.includes("bundestag.de");
  } catch {
    return false;
  }
}

// --- HTML Parsing Helpers ---

/**
 * Extracts a media URL from Bundestag page HTML.
 *
 * Bundestag media pages typically embed media URLs in:
 * - HTML5 <video> or <audio> source elements
 * - og:video or og:audio meta tags
 * - Direct download links with .mp4 / .mp3 extensions
 * - data-download-url or data-src attributes on player elements
 */
function extractMediaUrlFromHtml(html: string): string | null {
  // Strategy 1: HTML5 <video> source element
  const videoSourceMatch = html.match(
    /<video[^>]*>[\s\S]*?<source[^>]+src=["']([^"']+)["']/i
  );
  if (videoSourceMatch?.[1]) {
    return videoSourceMatch[1];
  }

  // Strategy 2: HTML5 <video> src attribute directly
  const videoSrcMatch = html.match(
    /<video[^>]+src=["']([^"']+)["']/i
  );
  if (videoSrcMatch?.[1]) {
    return videoSrcMatch[1];
  }

  // Strategy 3: HTML5 <audio> source element
  const audioSourceMatch = html.match(
    /<audio[^>]*>[\s\S]*?<source[^>]+src=["']([^"']+)["']/i
  );
  if (audioSourceMatch?.[1]) {
    return audioSourceMatch[1];
  }

  // Strategy 4: HTML5 <audio> src attribute directly
  const audioSrcMatch = html.match(
    /<audio[^>]+src=["']([^"']+)["']/i
  );
  if (audioSrcMatch?.[1]) {
    return audioSrcMatch[1];
  }

  // Strategy 5: og:video meta tag
  const ogVideoMatch = html.match(
    /<meta\s+[^>]*property=["']og:video["'][^>]*content=["']([^"']+)["']/i
  );
  if (ogVideoMatch?.[1]) {
    return ogVideoMatch[1];
  }

  // Strategy 6: og:audio meta tag
  const ogAudioMatch = html.match(
    /<meta\s+[^>]*property=["']og:audio["'][^>]*content=["']([^"']+)["']/i
  );
  if (ogAudioMatch?.[1]) {
    return ogAudioMatch[1];
  }

  // Strategy 7: content attribute before property (alternate meta tag order)
  const ogVideoAlt = html.match(
    /<meta\s+[^>]*content=["']([^"']+)["'][^>]*property=["']og:video["']/i
  );
  if (ogVideoAlt?.[1]) {
    return ogVideoAlt[1];
  }

  const ogAudioAlt = html.match(
    /<meta\s+[^>]*content=["']([^"']+)["'][^>]*property=["']og:audio["']/i
  );
  if (ogAudioAlt?.[1]) {
    return ogAudioAlt[1];
  }

  // Strategy 8: data-download-url attribute (Bundestag player elements)
  const dataDownloadMatch = html.match(/data-download-url=["']([^"']+)["']/i);
  if (dataDownloadMatch?.[1]) {
    return dataDownloadMatch[1];
  }

  // Strategy 9: data-src attribute on media elements
  const dataSrcMatch = html.match(
    /<(?:video|audio|source)[^>]+data-src=["']([^"']+)["']/i
  );
  if (dataSrcMatch?.[1]) {
    return dataSrcMatch[1];
  }

  // Strategy 10: Direct media file links from Bundestag CDN
  const directMediaMatch = html.match(
    /https?:\/\/[^"'\s]*bundestag\.de[^"'\s]*\.(mp4|mp3|webm)[^"'\s]*/i
  );
  if (directMediaMatch?.[0]) {
    return directMediaMatch[0];
  }

  // Strategy 11: Any direct mp4/mp3/webm link in the page
  const anyMediaMatch = html.match(
    /["'](https?:\/\/[^"'\s]+\.(mp4|mp3|webm)(?:\?[^"'\s]*)?)["']/i
  );
  if (anyMediaMatch?.[1]) {
    return anyMediaMatch[1];
  }

  return null;
}

/**
 * Extracts the page title from HTML.
 */
function extractTitleFromHtml(html: string): string | undefined {
  // Try og:title first (more specific)
  const ogTitleMatch = html.match(
    /<meta\s+[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i
  );
  if (ogTitleMatch?.[1]) {
    return decodeHtmlEntities(ogTitleMatch[1]);
  }

  // Fall back to <title> tag
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (titleMatch?.[1]) {
    return decodeHtmlEntities(titleMatch[1].trim());
  }

  return undefined;
}

/**
 * Decodes common HTML entities in a string.
 */
function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

// --- Main Import Function ---

/**
 * Imports content from a Bundestag media library URL.
 *
 * Fetches the page HTML, extracts the media download link (video/audio),
 * and returns metadata with license pre-set to "public-domain".
 *
 * @param url - A Bundestag media page URL
 * @returns The extracted media URL and metadata
 * @throws Error if the URL is not a Bundestag URL or if media extraction fails
 */
export async function importFromBundestag(url: string): Promise<ImporterResult> {
  if (!isBundestagUrl(url)) {
    throw new Error(
      `Not a Bundestag URL: "${url}". Expected a URL containing "bundestag.de".`
    );
  }

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      `Failed to fetch Bundestag page: HTTP ${response.status} ${response.statusText}`
    );
  }

  const html = await response.text();

  const mediaUrl = extractMediaUrlFromHtml(html);
  const title = extractTitleFromHtml(html);

  if (!mediaUrl) {
    throw new Error(
      `Could not extract media download link from Bundestag page: ${url}. ` +
        "The page may not contain a playable video/audio element, or the page structure may have changed."
    );
  }

  return {
    mediaUrl,
    license: "public-domain",
    sourceAttribution: "Deutscher Bundestag",
    title,
  };
}
