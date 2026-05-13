import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { isDWUrl, importFromDW } from "../dw-importer.js";

describe("dw-importer", () => {
  // --- isDWUrl ---

  describe("isDWUrl", () => {
    it("returns true for dw.com URLs", () => {
      expect(isDWUrl("https://www.dw.com/de/nachrichten/s-1234")).toBe(true);
      expect(isDWUrl("https://learngerman.dw.com/de/lektion-1/l-123")).toBe(true);
    });

    it("returns true for dw.de URLs", () => {
      expect(isDWUrl("https://www.dw.de/some-article/a-12345")).toBe(true);
    });

    it("returns false for non-DW URLs", () => {
      expect(isDWUrl("https://www.youtube.com/watch?v=abc")).toBe(false);
      expect(isDWUrl("https://bundestag.de/mediathek")).toBe(false);
      expect(isDWUrl("https://example.com")).toBe(false);
    });

    it("returns false for invalid URLs", () => {
      expect(isDWUrl("not-a-url")).toBe(false);
      expect(isDWUrl("")).toBe(false);
    });
  });

  // --- importFromDW ---

  describe("importFromDW", () => {
    const originalFetch = globalThis.fetch;

    beforeEach(() => {
      vi.restoreAllMocks();
    });

    afterEach(() => {
      globalThis.fetch = originalFetch;
    });

    it("throws if URL is not a DW URL", async () => {
      await expect(importFromDW("https://youtube.com/watch?v=abc")).rejects.toThrow(
        "Not a Deutsche Welle URL"
      );
    });

    it("throws if fetch returns non-OK response", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        statusText: "Not Found",
      });

      await expect(importFromDW("https://www.dw.com/de/article/a-123")).rejects.toThrow(
        "Failed to fetch DW page: HTTP 404 Not Found"
      );
    });

    it("extracts media URL from og:video meta tag", async () => {
      const html = `
        <html>
        <head>
          <meta property="og:title" content="Test DW Article" />
          <meta property="og:video" content="https://tvdownloaddw-a.akamaihd.net/video.mp4" />
        </head>
        <body></body>
        </html>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      const result = await importFromDW("https://www.dw.com/de/article/a-123");

      expect(result.mediaUrl).toBe("https://tvdownloaddw-a.akamaihd.net/video.mp4");
      expect(result.license).toBe("cc-educational");
      expect(result.sourceAttribution).toBe("Deutsche Welle");
      expect(result.title).toBe("Test DW Article");
    });

    it("extracts media URL from og:audio meta tag", async () => {
      const html = `
        <html>
        <head>
          <meta property="og:title" content="Langsam gesprochene Nachrichten" />
          <meta property="og:audio" content="https://radiodownloaddw-a.akamaihd.net/news.mp3" />
        </head>
        <body></body>
        </html>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      const result = await importFromDW("https://www.dw.com/de/nachrichten/a-456");

      expect(result.mediaUrl).toBe("https://radiodownloaddw-a.akamaihd.net/news.mp3");
      expect(result.license).toBe("cc-educational");
      expect(result.title).toBe("Langsam gesprochene Nachrichten");
    });

    it("extracts media URL from data-media-url attribute", async () => {
      const html = `
        <html>
        <head><title>DW Player Page</title></head>
        <body>
          <div class="mediaItem" data-media-url="https://cdn.dw.com/media/clip.mp4"></div>
        </body>
        </html>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      const result = await importFromDW("https://www.dw.com/de/video/v-789");

      expect(result.mediaUrl).toBe("https://cdn.dw.com/media/clip.mp4");
      expect(result.title).toBe("DW Player Page");
    });

    it("extracts media URL from direct DW CDN link", async () => {
      const html = `
        <html>
        <head><title>DW Audio</title></head>
        <body>
          <a href="https://media.dw.com/audio/podcast.mp3?quality=high">Download</a>
        </body>
        </html>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      const result = await importFromDW("https://www.dw.com/de/podcast/p-100");

      expect(result.mediaUrl).toBe("https://media.dw.com/audio/podcast.mp3?quality=high");
    });

    it("extracts media URL from RSS feed enclosure", async () => {
      const rss = `<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0">
          <channel>
            <title>DW Langsam gesprochene Nachrichten</title>
            <item>
              <title>Nachrichten 2024-01-15</title>
              <enclosure url="https://rss.dw.com/audio/news-slow.mp3" type="audio/mpeg" length="5000000" />
            </item>
          </channel>
        </rss>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(rss),
      });

      const result = await importFromDW("https://rss.dw.com/xml/podcast_langsam");

      expect(result.mediaUrl).toBe("https://rss.dw.com/audio/news-slow.mp3");
      expect(result.license).toBe("cc-educational");
      expect(result.sourceAttribution).toBe("Deutsche Welle");
      expect(result.title).toBe("Nachrichten 2024-01-15");
    });

    it("extracts media URL from RSS media:content element", async () => {
      const rss = `<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
          <channel>
            <title>DW Video Feed</title>
            <item>
              <title>Top-Thema</title>
              <media:content url="https://tv.dw.com/video/topthema.mp4" type="video/mp4" />
            </item>
          </channel>
        </rss>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(rss),
      });

      const result = await importFromDW("https://rss.dw.com/xml/video_feed");

      expect(result.mediaUrl).toBe("https://tv.dw.com/video/topthema.mp4");
      expect(result.title).toBe("Top-Thema");
    });

    it("throws when no media URL can be extracted", async () => {
      const html = `
        <html>
        <head><title>DW Text Article</title></head>
        <body><p>Just text, no media.</p></body>
        </html>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      await expect(importFromDW("https://www.dw.com/de/text-only/a-999")).rejects.toThrow(
        "Could not extract media download link"
      );
    });

    it("always sets license to cc-educational and sourceAttribution to Deutsche Welle", async () => {
      const html = `
        <html>
        <head>
          <meta property="og:video" content="https://cdn.dw.com/video.mp4" />
        </head>
        <body></body>
        </html>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      const result = await importFromDW("https://www.dw.com/de/any-page/a-1");

      expect(result.license).toBe("cc-educational");
      expect(result.sourceAttribution).toBe("Deutsche Welle");
    });
  });
});
