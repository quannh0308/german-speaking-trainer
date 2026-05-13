import { describe, it, expect } from "vitest";
import {
  isYouTubeUrl,
  getYouTubeWarning,
  importFromYouTube,
} from "../youtube-importer.js";

describe("youtube-importer", () => {
  // --- isYouTubeUrl ---

  describe("isYouTubeUrl", () => {
    it("returns true for youtube.com URLs", () => {
      expect(isYouTubeUrl("https://www.youtube.com/watch?v=abc123")).toBe(true);
      expect(isYouTubeUrl("https://youtube.com/watch?v=xyz")).toBe(true);
    });

    it("returns true for youtu.be short URLs", () => {
      expect(isYouTubeUrl("https://youtu.be/abc123")).toBe(true);
    });

    it("returns true for youtube.com channel URLs", () => {
      expect(isYouTubeUrl("https://www.youtube.com/@DeutscheWelle")).toBe(true);
      expect(isYouTubeUrl("https://www.youtube.com/c/DWDeutsch")).toBe(true);
    });

    it("returns false for non-YouTube URLs", () => {
      expect(isYouTubeUrl("https://www.dw.com/de/article")).toBe(false);
      expect(isYouTubeUrl("https://www.bundestag.de/mediathek")).toBe(false);
      expect(isYouTubeUrl("https://example.com")).toBe(false);
    });

    it("returns false for empty or invalid strings", () => {
      expect(isYouTubeUrl("")).toBe(false);
      expect(isYouTubeUrl("not-a-url")).toBe(false);
    });
  });

  // --- getYouTubeWarning ---

  describe("getYouTubeWarning", () => {
    it("returns a non-commercial use warning message", () => {
      const warning = getYouTubeWarning();
      expect(warning).toContain("personal educational use only");
      expect(warning).toContain("NOT licensed for commercial redistribution");
    });

    it("includes a warning emoji", () => {
      const warning = getYouTubeWarning();
      expect(warning).toContain("⚠️");
    });
  });

  // --- importFromYouTube ---

  describe("importFromYouTube", () => {
    it("throws if URL is not a YouTube URL", async () => {
      await expect(
        importFromYouTube("https://www.dw.com/de/article")
      ).rejects.toThrow("Not a YouTube URL");
    });

    it("returns result with personal-use-only license", async () => {
      const result = await importFromYouTube(
        "https://www.youtube.com/watch?v=abc123"
      );
      expect(result.license).toBe("personal-use-only");
    });

    it("returns the original URL as mediaUrl", async () => {
      const url = "https://www.youtube.com/watch?v=abc123";
      const result = await importFromYouTube(url);
      expect(result.mediaUrl).toBe(url);
    });

    it("includes a non-commercial use warning", async () => {
      const result = await importFromYouTube(
        "https://www.youtube.com/watch?v=abc123"
      );
      expect(result.warning).toContain("NOT licensed for commercial redistribution");
    });

    it("extracts channel from @ChannelName URL pattern", async () => {
      const result = await importFromYouTube(
        "https://www.youtube.com/@DeutscheWelle/videos"
      );
      expect(result.sourceAttribution).toBe("YouTube: DeutscheWelle");
    });

    it("extracts channel from /c/ChannelName URL pattern", async () => {
      const result = await importFromYouTube(
        "https://www.youtube.com/c/DWDeutsch/videos"
      );
      expect(result.sourceAttribution).toBe("YouTube: DWDeutsch");
    });

    it("extracts channel from /user/UserName URL pattern", async () => {
      const result = await importFromYouTube(
        "https://www.youtube.com/user/deutschewelle/videos"
      );
      expect(result.sourceAttribution).toBe("YouTube: deutschewelle");
    });

    it("extracts channel from /channel/ChannelId URL pattern", async () => {
      const result = await importFromYouTube(
        "https://www.youtube.com/channel/UC1234abcd/videos"
      );
      expect(result.sourceAttribution).toBe("YouTube: UC1234abcd");
    });

    it("uses generic YouTube attribution for watch URLs without channel", async () => {
      const result = await importFromYouTube(
        "https://www.youtube.com/watch?v=abc123"
      );
      expect(result.sourceAttribution).toBe("YouTube");
    });

    it("uses generic YouTube attribution for youtu.be short URLs", async () => {
      const result = await importFromYouTube("https://youtu.be/abc123");
      expect(result.sourceAttribution).toBe("YouTube");
    });
  });
});
