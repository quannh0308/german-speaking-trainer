import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  extractVideoThumbnail,
  buildImagePrompt,
  parseImageResponse,
  generateCoverImage,
  extractThumbnail,
} from "../thumbnail.js";

// Mock child_process.execFile
vi.mock("node:child_process", () => ({
  execFile: vi.fn(),
}));

// Mock fs/promises.writeFile
vi.mock("node:fs/promises", () => ({
  writeFile: vi.fn().mockResolvedValue(undefined),
}));

// Mock audio-extract (getAudioDuration)
vi.mock("../audio-extract.js", () => ({
  getAudioDuration: vi.fn(),
}));

// Mock aws-clients
vi.mock("../aws-clients.js", () => ({
  getRegion: vi.fn().mockReturnValue("us-east-1"),
}));

// Mock Bedrock client
const mockBedrockSend = vi.fn();
vi.mock("@aws-sdk/client-bedrock-runtime", () => {
  return {
    BedrockRuntimeClient: class {
      send = mockBedrockSend;
    },
    InvokeModelCommand: vi.fn(),
  };
});

import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { getAudioDuration } from "../audio-extract.js";

const mockExecFile = vi.mocked(execFile);
const mockGetAudioDuration = vi.mocked(getAudioDuration);

describe("thumbnail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("buildImagePrompt", () => {
    it("builds prompt with political topic context", () => {
      const prompt = buildImagePrompt("political", "Bundestag Speech 2024");

      expect(prompt).toContain("German language learning");
      expect(prompt).toContain("Bundestag Speech 2024");
      expect(prompt).toContain("German parliament building");
      expect(prompt).toContain("photorealistic");
    });

    it("builds prompt with science topic context", () => {
      const prompt = buildImagePrompt("science", "Quantum Physics Lecture");

      expect(prompt).toContain("Quantum Physics Lecture");
      expect(prompt).toContain("laboratory");
      expect(prompt).toContain("scientific research");
    });

    it("builds prompt with daily topic context", () => {
      const prompt = buildImagePrompt("daily", "At the Café");

      expect(prompt).toContain("At the Café");
      expect(prompt).toContain("German city street");
      expect(prompt).toContain("café");
    });

    it("uses fallback context for unknown topics", () => {
      const prompt = buildImagePrompt("unknown", "Some Title");

      expect(prompt).toContain("German culture, educational setting");
      expect(prompt).toContain("Some Title");
    });
  });

  describe("parseImageResponse", () => {
    it("parses valid response with base64 image data", () => {
      const fakeBase64 = Buffer.from("fake image data").toString("base64");
      const responseBody = JSON.stringify({ images: [fakeBase64] });

      const result = parseImageResponse(responseBody);

      expect(result).toBeInstanceOf(Buffer);
      expect(result.toString()).toBe("fake image data");
    });

    it("throws on invalid JSON", () => {
      expect(() => parseImageResponse("not json")).toThrow(
        "Failed to parse Bedrock image response as JSON",
      );
    });

    it("throws when response is not an object", () => {
      expect(() => parseImageResponse('"just a string"')).toThrow(
        "Bedrock image response is not a valid object",
      );
    });

    it("throws when images array is missing", () => {
      expect(() => parseImageResponse(JSON.stringify({}))).toThrow(
        "missing 'images' array or it is empty",
      );
    });

    it("throws when images array is empty", () => {
      expect(() => parseImageResponse(JSON.stringify({ images: [] }))).toThrow(
        "missing 'images' array or it is empty",
      );
    });
  });

  describe("extractVideoThumbnail", () => {
    it("extracts frame at 10% of video duration", async () => {
      mockGetAudioDuration.mockResolvedValue(100000); // 100 seconds

      mockExecFile.mockImplementation((_cmd, _args, _opts, callback) => {
        (callback as Function)(null, "", "");
        return undefined as any;
      });

      const result = await extractVideoThumbnail("/path/to/video.mp4", "/output");

      expect(result).toBe("/output/thumbnail.jpg");
      expect(mockGetAudioDuration).toHaveBeenCalledWith("/path/to/video.mp4");
      expect(mockExecFile).toHaveBeenCalledWith(
        "ffmpeg",
        [
          "-ss",
          "10.000", // 10% of 100 seconds
          "-i",
          "/path/to/video.mp4",
          "-vframes",
          "1",
          "-q:v",
          "2",
          "-y",
          "/output/thumbnail.jpg",
        ],
        { maxBuffer: 10 * 1024 * 1024 },
        expect.any(Function),
      );
    });

    it("rejects when ffmpeg fails", async () => {
      mockGetAudioDuration.mockResolvedValue(60000);

      mockExecFile.mockImplementation((_cmd, _args, _opts, callback) => {
        (callback as Function)(new Error("ffmpeg error"), "", "Could not open input");
        return undefined as any;
      });

      await expect(
        extractVideoThumbnail("/path/to/video.mp4", "/output"),
      ).rejects.toThrow("ffmpeg thumbnail extraction failed: Could not open input");
    });

    it("uses error.message when stderr is empty", async () => {
      mockGetAudioDuration.mockResolvedValue(60000);

      mockExecFile.mockImplementation((_cmd, _args, _opts, callback) => {
        (callback as Function)(new Error("spawn ffmpeg ENOENT"), "", "");
        return undefined as any;
      });

      await expect(
        extractVideoThumbnail("/path/to/video.mp4", "/output"),
      ).rejects.toThrow("ffmpeg thumbnail extraction failed: spawn ffmpeg ENOENT");
    });
  });

  describe("generateCoverImage", () => {
    it("invokes Bedrock and writes image to output directory", async () => {
      const fakeBase64 = Buffer.from("generated image").toString("base64");
      const mockResponse = {
        body: new TextEncoder().encode(JSON.stringify({ images: [fakeBase64] })),
      };

      mockBedrockSend.mockResolvedValue(mockResponse);

      const result = await generateCoverImage("political", "Test Title", "/output");

      expect(result).toBe("/output/thumbnail.jpg");
      expect(mockBedrockSend).toHaveBeenCalled();
      expect(writeFile).toHaveBeenCalledWith(
        "/output/thumbnail.jpg",
        expect.any(Buffer),
      );
    });
  });

  describe("extractThumbnail", () => {
    it("calls extractVideoThumbnail for video files", async () => {
      mockGetAudioDuration.mockResolvedValue(120000);

      mockExecFile.mockImplementation((_cmd, _args, _opts, callback) => {
        (callback as Function)(null, "", "");
        return undefined as any;
      });

      const result = await extractThumbnail({
        filePath: "/path/to/video.mp4",
        outputDir: "/output",
        isVideo: true,
        topic: "political",
        title: "Test Video",
      });

      expect(result).toBe("/output/thumbnail.jpg");
      expect(mockGetAudioDuration).toHaveBeenCalledWith("/path/to/video.mp4");
    });

    it("calls generateCoverImage for audio-only files", async () => {
      const fakeBase64 = Buffer.from("cover image").toString("base64");
      const mockResponse = {
        body: new TextEncoder().encode(JSON.stringify({ images: [fakeBase64] })),
      };

      mockBedrockSend.mockResolvedValue(mockResponse);

      const result = await extractThumbnail({
        filePath: "/path/to/audio.mp3",
        outputDir: "/output",
        isVideo: false,
        topic: "science",
        title: "Physics Lecture",
      });

      expect(result).toBe("/output/thumbnail.jpg");
      expect(mockBedrockSend).toHaveBeenCalled();
    });
  });
});
