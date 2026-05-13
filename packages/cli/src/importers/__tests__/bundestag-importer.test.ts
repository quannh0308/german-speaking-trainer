import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { isBundestagUrl, importFromBundestag } from "../bundestag-importer.js";

describe("bundestag-importer", () => {
  // --- isBundestagUrl ---

  describe("isBundestagUrl", () => {
    it("returns true for bundestag.de URLs", () => {
      expect(isBundestagUrl("https://www.bundestag.de/mediathek")).toBe(true);
      expect(isBundestagUrl("https://bundestag.de/dokumente/video")).toBe(true);
    });

    it("returns true for subdomain bundestag.de URLs", () => {
      expect(isBundestagUrl("https://dbtg.tv/bundestag.de/video/123")).toBe(false);
      expect(isBundestagUrl("https://mediathek.bundestag.de/video/abc")).toBe(true);
    });

    it("returns false for non-Bundestag URLs", () => {
      expect(isBundestagUrl("https://www.youtube.com/watch?v=abc")).toBe(false);
      expect(isBundestagUrl("https://www.dw.com/de/article")).toBe(false);
      expect(isBundestagUrl("https://example.com")).toBe(false);
    });

    it("returns false for invalid URLs", () => {
      expect(isBundestagUrl("not-a-url")).toBe(false);
      expect(isBundestagUrl("")).toBe(false);
    });
  });

  // --- importFromBundestag ---

  describe("importFromBundestag", () => {
    const originalFetch = globalThis.fetch;

    beforeEach(() => {
      vi.restoreAllMocks();
    });

    afterEach(() => {
      globalThis.fetch = originalFetch;
    });

    it("throws if URL is not a Bundestag URL", async () => {
      await expect(importFromBundestag("https://youtube.com/watch?v=abc")).rejects.toThrow(
        "Not a Bundestag URL"
      );
    });

    it("throws if fetch returns non-OK response", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        statusText: "Not Found",
      });

      await expect(
        importFromBundestag("https://www.bundestag.de/mediathek/video-123")
      ).rejects.toThrow("Failed to fetch Bundestag page: HTTP 404 Not Found");
    });

    it("extracts media URL from HTML5 video source element", async () => {
      const html = `
        <html>
        <head>
          <meta property="og:title" content="Plenarsitzung vom 15.01.2024" />
        </head>
        <body>
          <video controls>
            <source src="https://cldf-od.r53.cdn.tv1.eu/1000153copo/ondemand/plenary.mp4" type="video/mp4" />
          </video>
        </body>
        </html>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      const result = await importFromBundestag("https://www.bundestag.de/mediathek/video-123");

      expect(result.mediaUrl).toBe(
        "https://cldf-od.r53.cdn.tv1.eu/1000153copo/ondemand/plenary.mp4"
      );
      expect(result.license).toBe("public-domain");
      expect(result.sourceAttribution).toBe("Deutscher Bundestag");
      expect(result.title).toBe("Plenarsitzung vom 15.01.2024");
    });

    it("extracts media URL from video src attribute", async () => {
      const html = `
        <html>
        <head><title>Bundestag Debatte</title></head>
        <body>
          <video src="https://cdn.bundestag.de/media/debate.mp4" controls></video>
        </body>
        </html>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      const result = await importFromBundestag("https://www.bundestag.de/mediathek/debatte");

      expect(result.mediaUrl).toBe("https://cdn.bundestag.de/media/debate.mp4");
      expect(result.title).toBe("Bundestag Debatte");
    });

    it("extracts media URL from HTML5 audio source element", async () => {
      const html = `
        <html>
        <head><title>Anhörung Audio</title></head>
        <body>
          <audio controls>
            <source src="https://media.bundestag.de/audio/hearing.mp3" type="audio/mpeg" />
          </audio>
        </body>
        </html>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      const result = await importFromBundestag("https://www.bundestag.de/mediathek/audio-456");

      expect(result.mediaUrl).toBe("https://media.bundestag.de/audio/hearing.mp3");
      expect(result.license).toBe("public-domain");
      expect(result.title).toBe("Anhörung Audio");
    });

    it("extracts media URL from og:video meta tag", async () => {
      const html = `
        <html>
        <head>
          <meta property="og:title" content="Fragestunde" />
          <meta property="og:video" content="https://webtv.bundestag.de/player/fragestunde.mp4" />
        </head>
        <body></body>
        </html>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      const result = await importFromBundestag("https://www.bundestag.de/mediathek/frage");

      expect(result.mediaUrl).toBe("https://webtv.bundestag.de/player/fragestunde.mp4");
      expect(result.title).toBe("Fragestunde");
    });

    it("extracts media URL from data-download-url attribute", async () => {
      const html = `
        <html>
        <head><title>Download Video</title></head>
        <body>
          <div class="bt-player" data-download-url="https://static.bundestag.de/download/speech.mp4"></div>
        </body>
        </html>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      const result = await importFromBundestag("https://www.bundestag.de/mediathek/dl-789");

      expect(result.mediaUrl).toBe("https://static.bundestag.de/download/speech.mp4");
    });

    it("extracts media URL from direct Bundestag CDN link", async () => {
      const html = `
        <html>
        <head><title>Rede</title></head>
        <body>
          <a href="https://www.bundestag.de/resource/blob/rede.mp4">Download</a>
        </body>
        </html>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      const result = await importFromBundestag("https://www.bundestag.de/mediathek/rede-1");

      expect(result.mediaUrl).toBe("https://www.bundestag.de/resource/blob/rede.mp4");
    });

    it("throws when no media URL can be extracted", async () => {
      const html = `
        <html>
        <head><title>Bundestag Text Page</title></head>
        <body><p>Just text, no media.</p></body>
        </html>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      await expect(
        importFromBundestag("https://www.bundestag.de/text-only")
      ).rejects.toThrow("Could not extract media download link");
    });

    it("always sets license to public-domain and sourceAttribution to Deutscher Bundestag", async () => {
      const html = `
        <html>
        <head>
          <meta property="og:video" content="https://cdn.bundestag.de/video.mp4" />
        </head>
        <body></body>
        </html>
      `;

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      const result = await importFromBundestag("https://www.bundestag.de/any-page");

      expect(result.license).toBe("public-domain");
      expect(result.sourceAttribution).toBe("Deutscher Bundestag");
    });
  });
});
