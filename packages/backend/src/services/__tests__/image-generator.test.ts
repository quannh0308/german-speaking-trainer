import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the Bedrock Runtime client and S3
const { mockBedrockSend, mockS3Send } = vi.hoisted(() => ({
  mockBedrockSend: vi.fn(),
  mockS3Send: vi.fn(),
}));

vi.mock("@aws-sdk/client-bedrock-runtime", () => {
  return {
    BedrockRuntimeClient: class {
      send = mockBedrockSend;
    },
    InvokeModelCommand: class {
      input: unknown;
      constructor(input: unknown) {
        this.input = input;
      }
    },
  };
});

vi.mock("../../utils/s3.js", () => ({
  s3Client: { send: mockS3Send },
}));

vi.mock("../../utils/env.js", () => ({
  getEnv: vi.fn(() => ({
    CONTENT_TABLE_NAME: "test-content-table",
    SESSIONS_TABLE_NAME: "test-sessions-table",
    SCORES_TABLE_NAME: "test-scores-table",
    EXERCISES_TABLE_NAME: "test-exercises-table",
    TRANSLATIONS_TABLE_NAME: "test-translations-table",
    MEDIA_BUCKET_NAME: "test-media-bucket",
    RECORDINGS_BUCKET_NAME: "test-recordings-bucket",
    TTS_CACHE_BUCKET_NAME: "test-tts-bucket",
    SYNC_QUEUE_URL: "https://sqs.us-east-1.amazonaws.com/123456789/sync-queue",
    AWS_REGION: "us-east-1",
  })),
}));

import {
  buildImagePrompt,
  parseImageResponse,
  generateImage,
  storeImageInS3,
} from "../image-generator.js";

describe("image-generator", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("buildImagePrompt", () => {
    it("includes topic visual context for political topic", () => {
      const prompt = buildImagePrompt("political", "Bundestag Debate");
      expect(prompt).toContain("Bundestag");
      expect(prompt).toContain("German parliament building");
      expect(prompt).toContain("Bundestag Debate");
    });

    it("includes topic visual context for science topic", () => {
      const prompt = buildImagePrompt("science", "Quantum Computing");
      expect(prompt).toContain("laboratory");
      expect(prompt).toContain("Quantum Computing");
    });

    it("includes topic visual context for daily topic", () => {
      const prompt = buildImagePrompt("daily", "Morning Routine");
      expect(prompt).toContain("German city street");
      expect(prompt).toContain("Morning Routine");
    });

    it("includes the title in the prompt", () => {
      const prompt = buildImagePrompt("political", "European Elections");
      expect(prompt).toContain("European Elections");
    });

    it("includes optional description when provided", () => {
      const prompt = buildImagePrompt(
        "science",
        "AI Research",
        "A modern lab with robots",
      );
      expect(prompt).toContain("A modern lab with robots");
    });

    it("does not include description text when not provided", () => {
      const prompt = buildImagePrompt("daily", "Café Visit");
      expect(prompt).not.toContain("Description:");
    });

    it("uses fallback visual context for unknown topic", () => {
      const prompt = buildImagePrompt("unknown", "Some Title");
      expect(prompt).toContain("German culture");
      expect(prompt).toContain("educational setting");
    });

    it("includes photorealistic style instruction", () => {
      const prompt = buildImagePrompt("daily", "Test");
      expect(prompt).toContain("photorealistic");
    });
  });

  describe("parseImageResponse", () => {
    it("parses valid base64 response and returns a Buffer", () => {
      const imageData = Buffer.from("fake-image-data");
      const base64Image = imageData.toString("base64");
      const responseBody = JSON.stringify({ images: [base64Image] });

      const result = parseImageResponse(responseBody);

      expect(result).toBeInstanceOf(Buffer);
      expect(result.toString()).toBe("fake-image-data");
    });

    it("throws on invalid JSON", () => {
      expect(() => parseImageResponse("{ not valid json }")).toThrow(
        "Failed to parse Bedrock image generation response as JSON",
      );
    });

    it("throws when images array is missing", () => {
      const responseBody = JSON.stringify({ result: "something" });

      expect(() => parseImageResponse(responseBody)).toThrow(
        "missing 'images' array or it is empty",
      );
    });

    it("throws when images array is empty", () => {
      const responseBody = JSON.stringify({ images: [] });

      expect(() => parseImageResponse(responseBody)).toThrow(
        "missing 'images' array or it is empty",
      );
    });

    it("throws when response is not a valid object", () => {
      const responseBody = JSON.stringify(null);

      expect(() => parseImageResponse(responseBody)).toThrow(
        "not a valid object",
      );
    });

    it("throws when images array contains non-string values", () => {
      const responseBody = JSON.stringify({ images: [123] });

      expect(() => parseImageResponse(responseBody)).toThrow(
        "missing 'images' array or it is empty",
      );
    });
  });

  describe("generateImage", () => {
    it("invokes Bedrock and returns image result", async () => {
      const fakeImageData = Buffer.from("generated-image-bytes");
      const base64Image = fakeImageData.toString("base64");
      const bedrockResponse = JSON.stringify({ images: [base64Image] });

      mockBedrockSend.mockResolvedValueOnce({
        body: new TextEncoder().encode(bedrockResponse),
      });

      const result = await generateImage("political", "Bundestag Session");

      expect(result.imageBuffer).toBeInstanceOf(Buffer);
      expect(result.imageBuffer.toString()).toBe("generated-image-bytes");
      expect(result.contentType).toBe("image/jpeg");
      expect(result.prompt).toContain("Bundestag Session");
      expect(result.prompt).toContain("German parliament building");
      expect(mockBedrockSend).toHaveBeenCalledTimes(1);
    });

    it("passes optional description to prompt", async () => {
      const fakeImageData = Buffer.from("img");
      const base64Image = fakeImageData.toString("base64");
      const bedrockResponse = JSON.stringify({ images: [base64Image] });

      mockBedrockSend.mockResolvedValueOnce({
        body: new TextEncoder().encode(bedrockResponse),
      });

      const result = await generateImage(
        "science",
        "Lab Work",
        "Scientists in white coats",
      );

      expect(result.prompt).toContain("Scientists in white coats");
    });

    it("throws when Bedrock returns an error", async () => {
      mockBedrockSend.mockRejectedValueOnce(
        new Error("Bedrock service unavailable"),
      );

      await expect(
        generateImage("daily", "Morning Walk"),
      ).rejects.toThrow("Bedrock service unavailable");
    });

    it("throws when Bedrock response has invalid image data", async () => {
      const bedrockResponse = JSON.stringify({ images: [] });

      mockBedrockSend.mockResolvedValueOnce({
        body: new TextEncoder().encode(bedrockResponse),
      });

      await expect(
        generateImage("daily", "Test"),
      ).rejects.toThrow("missing 'images' array or it is empty");
    });
  });

  describe("storeImageInS3", () => {
    it("stores image with correct S3 key pattern", async () => {
      mockS3Send.mockResolvedValueOnce({});

      const imageBuffer = Buffer.from("image-data");
      const result = await storeImageInS3("content-abc", imageBuffer);

      expect(result.key).toBe("content/content-abc.jpg");
      expect(mockS3Send).toHaveBeenCalledTimes(1);

      const command = mockS3Send.mock.calls[0][0];
      expect(command.input.Bucket).toBe("test-media-bucket");
      expect(command.input.Key).toBe("content/content-abc.jpg");
      expect(command.input.Body).toEqual(imageBuffer);
      expect(command.input.ContentType).toBe("image/jpeg");
    });

    it("propagates S3 errors", async () => {
      mockS3Send.mockRejectedValueOnce(new Error("S3 access denied"));

      const imageBuffer = Buffer.from("data");
      await expect(
        storeImageInS3("content-123", imageBuffer),
      ).rejects.toThrow("S3 access denied");
    });
  });
});
