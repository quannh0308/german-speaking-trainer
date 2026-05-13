/**
 * Deutsche Welle (DW) content importer.
 *
 * Parses DW RSS feed or page URLs, extracts audio/video download links,
 * and auto-sets license to "cc-educational" with DW source attribution.
 *
 * DW provides educational German content under Creative Commons licensing,
 * making it suitable for language learning applications.
 */

// --- Types ---

export interface ImporterResult {
  mediaUrl: string;
  license: "cc-educational";
  sourceAttribution: string;
  title?: string;
}

// --- URL Detection ---

/**
 * Determines whether a URL belongs to Deutsche Welle.
 * Matches both dw.com and legacy dw.de domains.
 */
export function isDWUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.toLowerCase();
    return hostname.includes("dw.com") || hostname.includes("dw.de");
  } catch {
    return false;
  }
}

// --- HTML Parsing Helpers ---

/**
 * Extracts a media URL from DW page HTML.
 *
 * DW pages typically embed media URLs in:
 * - og:video or og:audio meta tags
 * - data-media-url attributes on player elements
 * - Direct .mp3 / .mp4 links in the page source
 */
function extractMediaUrlFromHtml(html: string): string | null {
  // Strategy 1: og:video meta tag
  const ogVideoMatch = html.match(
    /<meta\s+[^>]*property=["']og:video["'][^>]*content=["']([^"']+)["']/i
  );
  if (ogVideoMatch?.[1]) {
    return ogVideoMatch[1];
  }

  // Strategy 2: og:audio meta tag
  const ogAudioMatch = html.match(
    /<meta\s+[^>]*property=["']og:audio["'][^>]*content=["']([^"']+)["']/i
  );
  if (ogAudioMatch?.[1]) {
    return ogAudioMatch[1];
  }

  // Strategy 3: content attribute before property (alternate meta tag order)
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

  // Strategy 4: data-media-url attribute (DW player elements)
  const dataMediaMatch = html.match(/data-media-url=["']([^"']+)["']/i);
  if (dataMediaMatch?.[1]) {
    return dataMediaMatch[1];
  }

  // Strategy 5: Direct media file links (mp3/mp4) from DW CDN
  const directMediaMatch = html.match(
    /https?:\/\/[^"'\s]+\.dw\.com\/[^"'\s]+\.(mp3|mp4)[^"'\s]*/i
  );
  if (directMediaMatch?.[0]) {
    return directMediaMatch[0];
  }

  // Strategy 6: Any direct mp3/mp4 link in the page
  const anyMediaMatch = html.match(
    /["'](https?:\/\/[^"'\s]+\.(mp3|mp4)(?:\?[^"'\s]*)?)["']/i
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
 * Extracts media URL from an RSS feed XML string.
 * DW RSS feeds include enclosure elements with media URLs.
 */
function extractMediaUrlFromRss(xml: string): string | null {
  // RSS enclosure element (standard podcast/media RSS)
  const enclosureMatch = xml.match(
    /<enclosure[^>]+url=["']([^"']+)["'][^>]*(?:type=["'](?:audio|video)\/[^"']+["'])?/i
  );
  if (enclosureMatch?.[1]) {
    return enclosureMatch[1];
  }

  // media:content element (Media RSS extension)
  const mediaContentMatch = xml.match(
    /<media:content[^>]+url=["']([^"']+)["']/i
  );
  if (mediaContentMatch?.[1]) {
    return mediaContentMatch[1];
  }

  return null;
}

/**
 * Extracts the title from an RSS feed item.
 */
function extractTitleFromRss(xml: string): string | undefined {
  const titleMatch = xml.match(/<item[^>]*>[\s\S]*?<title[^>]*>(?:<!\[CDATA\[)?([^\]<]+)/i);
  if (titleMatch?.[1]) {
    return decodeHtmlEntities(titleMatch[1].trim());
  }

  // Fall back to channel title
  const channelTitle = xml.match(/<channel[^>]*>[\s\S]*?<title[^>]*>(?:<!\[CDATA\[)?([^\]<]+)/i);
  if (channelTitle?.[1]) {
    return decodeHtmlEntities(channelTitle[1].trim());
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

/**
 * Determines whether the fetched content is an RSS/XML feed.
 */
function isRssFeed(content: string): boolean {
  const trimmed = content.trimStart().slice(0, 200).toLowerCase();
  return trimmed.includes("<rss") || trimmed.includes("<feed") || trimmed.includes("<?xml");
}

// --- Main Import Function ---

/**
 * Imports content from a Deutsche Welle URL.
 *
 * Fetches the page or RSS feed, extracts the media download link,
 * and returns metadata with license pre-set to "cc-educational".
 *
 * @param url - A DW page URL or RSS feed URL
 * @returns The extracted media URL and metadata
 * @throws Error if the URL is not a DW URL or if media extraction fails
 */
export async function importFromDW(url: string): Promise<ImporterResult> {
  if (!isDWUrl(url)) {
    throw new Error(
      `Not a Deutsche Welle URL: "${url}". Expected a URL containing "dw.com" or "dw.de".`
    );
  }

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      `Failed to fetch DW page: HTTP ${response.status} ${response.statusText}`
    );
  }

  const content = await response.text();

  let mediaUrl: string | null;
  let title: string | undefined;

  if (isRssFeed(content)) {
    mediaUrl = extractMediaUrlFromRss(content);
    title = extractTitleFromRss(content);
  } else {
    mediaUrl = extractMediaUrlFromHtml(content);
    title = extractTitleFromHtml(content);
  }

  if (!mediaUrl) {
    throw new Error(
      `Could not extract media download link from DW page: ${url}. ` +
        "The page may not contain a playable audio/video element, or the page structure may have changed."
    );
  }

  return {
    mediaUrl,
    license: "cc-educational",
    sourceAttribution: "Deutsche Welle",
    title,
  };
}
