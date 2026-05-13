import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { isAudioFile, extractAudio, getAudioDuration } from "../audio-extract.js";

// Mock child_process.execFile
vi.mock("node:child_process", () => ({
  execFile: vi.fn(),
}));

import { execFile } from "node:child_process";

const mockExecFile = vi.mocked(execFile);

describe("audio-extract", () => {
  describe("isAudioFile", () => {
    it("returns true for .mp3 files", () => {
      expect(isAudioFile("/path/to/audio.mp3")).toBe(true);
    });

    it("returns true for .wav files", () => {
      expect(isAudioFile("/path/to/audio.wav")).toBe(true);
    });

    it("returns true for .ogg files", () => {
      expect(isAudioFile("/path/to/audio.ogg")).toBe(true);
    });

    it("returns false for .mp4 files", () => {
      expect(isAudioFile("/path/to/video.mp4")).toBe(false);
    });

    it("returns false for .webm files", () => {
      expect(isAudioFile("/path/to/video.webm")).toBe(false);
    });

    it("is case-insensitive", () => {
      expect(isAudioFile("/path/to/audio.MP3")).toBe(true);
      expect(isAudioFile("/path/to/audio.WAV")).toBe(true);
    });
  });

  describe("extractAudio", () => {
    let tempDir: string;

    beforeEach(async () => {
      tempDir = await mkdtemp(join(tmpdir(), "audio-extract-test-"));
      vi.clearAllMocks();
    });

    afterEach(async () => {
      await rm(tempDir, { recursive: true, force: true });
    });

    it("copies audio files directly without calling ffmpeg", async () => {
      const inputPath = join(tempDir, "input.mp3");
      await writeFile(inputPath, "fake audio content");

      const outputDir = join(tempDir, "output");
      const { mkdir } = await import("node:fs/promises");
      await mkdir(outputDir, { recursive: true });

      const result = await extractAudio(inputPath, outputDir);

      expect(result).toBe(join(outputDir, "input.mp3"));
      // Verify the file was copied
      const content = await readFile(result, "utf-8");
      expect(content).toBe("fake audio content");
      // ffmpeg should not have been called
      expect(mockExecFile).not.toHaveBeenCalled();
    });

    it("copies .wav files directly", async () => {
      const inputPath = join(tempDir, "input.wav");
      await writeFile(inputPath, "fake wav content");

      const outputDir = join(tempDir, "output");
      const { mkdir } = await import("node:fs/promises");
      await mkdir(outputDir, { recursive: true });

      const result = await extractAudio(inputPath, outputDir);

      expect(result).toBe(join(outputDir, "input.wav"));
      expect(mockExecFile).not.toHaveBeenCalled();
    });

    it("calls ffmpeg to extract audio from video files", async () => {
      const inputPath = join(tempDir, "video.mp4");
      const outputDir = join(tempDir, "output");

      // Mock ffmpeg success
      mockExecFile.mockImplementation((_cmd, _args, _opts, callback) => {
        (callback as Function)(null, "", "");
        return undefined as any;
      });

      const result = await extractAudio(inputPath, outputDir);

      expect(result).toBe(join(outputDir, "video.mp3"));
      expect(mockExecFile).toHaveBeenCalledWith(
        "ffmpeg",
        ["-i", inputPath, "-vn", "-acodec", "libmp3lame", "-q:a", "2", "-y", join(outputDir, "video.mp3")],
        { maxBuffer: 10 * 1024 * 1024 },
        expect.any(Function)
      );
    });

    it("rejects when ffmpeg fails", async () => {
      const inputPath = join(tempDir, "video.mp4");
      const outputDir = join(tempDir, "output");

      mockExecFile.mockImplementation((_cmd, _args, _opts, callback) => {
        (callback as Function)(new Error("ffmpeg error"), "", "No such file or directory");
        return undefined as any;
      });

      await expect(extractAudio(inputPath, outputDir)).rejects.toThrow(
        "ffmpeg audio extraction failed: No such file or directory"
      );
    });

    it("uses error.message when stderr is empty", async () => {
      const inputPath = join(tempDir, "video.mp4");
      const outputDir = join(tempDir, "output");

      mockExecFile.mockImplementation((_cmd, _args, _opts, callback) => {
        (callback as Function)(new Error("spawn ffmpeg ENOENT"), "", "");
        return undefined as any;
      });

      await expect(extractAudio(inputPath, outputDir)).rejects.toThrow(
        "ffmpeg audio extraction failed: spawn ffmpeg ENOENT"
      );
    });
  });

  describe("getAudioDuration", () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("returns duration in milliseconds", async () => {
      mockExecFile.mockImplementation((_cmd, _args, callback) => {
        (callback as Function)(null, "125.456\n", "");
        return undefined as any;
      });

      const duration = await getAudioDuration("/path/to/audio.mp3");

      expect(duration).toBe(125456);
      expect(mockExecFile).toHaveBeenCalledWith(
        "ffprobe",
        [
          "-v",
          "error",
          "-show_entries",
          "format=duration",
          "-of",
          "default=noprint_wrappers=1:nokey=1",
          "/path/to/audio.mp3",
        ],
        expect.any(Function)
      );
    });

    it("rounds duration to nearest millisecond", async () => {
      mockExecFile.mockImplementation((_cmd, _args, callback) => {
        (callback as Function)(null, "60.9997\n", "");
        return undefined as any;
      });

      const duration = await getAudioDuration("/path/to/audio.mp3");

      expect(duration).toBe(61000);
    });

    it("rejects when ffprobe fails", async () => {
      mockExecFile.mockImplementation((_cmd, _args, callback) => {
        (callback as Function)(new Error("ffprobe error"), "", "No such file");
        return undefined as any;
      });

      await expect(getAudioDuration("/path/to/audio.mp3")).rejects.toThrow(
        "ffprobe failed: No such file"
      );
    });

    it("rejects when ffprobe returns invalid output", async () => {
      mockExecFile.mockImplementation((_cmd, _args, callback) => {
        (callback as Function)(null, "N/A\n", "");
        return undefined as any;
      });

      await expect(getAudioDuration("/path/to/audio.mp3")).rejects.toThrow(
        'ffprobe returned invalid duration: "N/A"'
      );
    });
  });
});
