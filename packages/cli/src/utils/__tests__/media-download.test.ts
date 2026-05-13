import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  isYouTubeUrl,
  isVideoSource,
  resolveLocalFile,
  downloadMedia,
  downloadFromUrl,
  downloadFromYouTube,
} from "../media-download.js";

describe("media-download", () => {
  describe("isYouTubeUrl", () => {
    it("returns true for youtube.com URLs", () => {
      expect(isYouTubeUrl("https://www.youtube.com/watch?v=abc123")).toBe(true);
    });

    it("returns true for youtu.be short URLs", () => {
      expect(isYouTubeUrl("https://youtu.be/abc123")).toBe(true);
    });

    it("returns false for non-YouTube URLs", () => {
      expect(isYouTubeUrl("https://example.com/video.mp4")).toBe(false);
    });

    it("returns false for URLs containing youtube in path but not domain", () => {
      expect(isYouTubeUrl("https://example.com/youtube-clone")).toBe(false);
    });
  });

  describe("isVideoSource", () => {
    it("returns true for .mp4 files", () => {
      expect(isVideoSource("/path/to/video.mp4")).toBe(true);
    });

    it("returns true for .webm files", () => {
      expect(isVideoSource("/path/to/video.webm")).toBe(true);
    });

    it("returns true for .mkv files", () => {
      expect(isVideoSource("/path/to/video.mkv")).toBe(true);
    });

    it("returns true for YouTube URLs", () => {
      expect(isVideoSource("https://youtube.com/watch?v=abc")).toBe(true);
    });

    it("returns false for .mp3 files", () => {
      expect(isVideoSource("/path/to/audio.mp3")).toBe(false);
    });

    it("returns false for non-video URLs", () => {
      expect(isVideoSource("https://example.com/audio.mp3")).toBe(false);
    });

    it("is case-insensitive for extensions", () => {
      expect(isVideoSource("/path/to/video.MP4")).toBe(true);
    });
  });

  describe("resolveLocalFile", () => {
    let tempDir: string;

    beforeEach(async () => {
      tempDir = await mkdtemp(join(tmpdir(), "media-dl-test-"));
    });

    afterEach(async () => {
      await rm(tempDir, { recursive: true, force: true });
    });

    it("returns the file path when file exists", async () => {
      const filePath = join(tempDir, "test.mp4");
      await writeFile(filePath, "fake video content");

      expect(resolveLocalFile(filePath)).toBe(filePath);
    });

    it("throws when file does not exist", () => {
      expect(() => resolveLocalFile("/nonexistent/file.mp4")).toThrow("File not found");
    });
  });

  describe("downloadMedia", () => {
    let tempDir: string;

    beforeEach(async () => {
      tempDir = await mkdtemp(join(tmpdir(), "media-dl-test-"));
    });

    afterEach(async () => {
      await rm(tempDir, { recursive: true, force: true });
    });

    it("resolves local file when isLocalFile is true", async () => {
      const filePath = join(tempDir, "local-video.mp4");
      await writeFile(filePath, "fake video content");

      const result = await downloadMedia(filePath, tempDir, { isLocalFile: true });

      expect(result.filePath).toBe(filePath);
      expect(result.isVideo).toBe(true);
    });

    it("resolves local audio file correctly", async () => {
      const filePath = join(tempDir, "local-audio.mp3");
      await writeFile(filePath, "fake audio content");

      const result = await downloadMedia(filePath, tempDir, { isLocalFile: true });

      expect(result.filePath).toBe(filePath);
      expect(result.isVideo).toBe(false);
    });

    it("throws for non-existent local file", async () => {
      await expect(
        downloadMedia("/nonexistent/file.mp4", tempDir, { isLocalFile: true })
      ).rejects.toThrow("File not found");
    });
  });

  describe("downloadFromUrl", () => {
    let tempDir: string;

    beforeEach(async () => {
      tempDir = await mkdtemp(join(tmpdir(), "media-dl-test-"));
    });

    afterEach(async () => {
      vi.restoreAllMocks();
      await rm(tempDir, { recursive: true, force: true });
    });

    it("downloads file from a direct URL", async () => {
      const fakeBody = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("fake file content"));
          controller.close();
        },
      });

      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          statusText: "OK",
          body: fakeBody,
          headers: new Headers({ "content-type": "video/mp4" }),
        })
      );

      const result = await downloadFromUrl("https://example.com/video.mp4", tempDir);

      expect(result).toContain("video.mp4");
    });

    it("throws on HTTP error response", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: false,
          status: 404,
          statusText: "Not Found",
          body: null,
          headers: new Headers(),
        })
      );

      await expect(downloadFromUrl("https://example.com/missing.mp4", tempDir)).rejects.toThrow(
        "HTTP 404"
      );
    });

    it("throws on empty response body", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          statusText: "OK",
          body: null,
          headers: new Headers(),
        })
      );

      await expect(downloadFromUrl("https://example.com/empty.mp4", tempDir)).rejects.toThrow(
        "empty response body"
      );
    });

    it("uses Content-Disposition header for filename", async () => {
      const fakeBody = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("content"));
          controller.close();
        },
      });

      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          statusText: "OK",
          body: fakeBody,
          headers: new Headers({
            "content-disposition": 'attachment; filename="my-video.mp4"',
          }),
        })
      );

      const result = await downloadFromUrl("https://example.com/download?id=123", tempDir);

      expect(result).toContain("my-video.mp4");
    });
  });
});
