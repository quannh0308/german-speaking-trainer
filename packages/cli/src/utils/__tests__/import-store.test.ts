import { describe, it, expect, vi, beforeEach } from "vitest";
import { join } from "node:path";
import type { TranslatedImportSegment } from "../translation.js";

// --- Mocks (must be hoisted-safe) ---

vi.mock("node:fs/promises", () => ({
  copyFile: vi.fn().mockResolvedValue(undefined),
  readFile: vi.fn().mockResolvedValue(Buffer.from("fake-file-content")),
}));

vi.mock("@aws-sdk/client-s3", () => {
  class MockPutObjectCommand {
    input: any;
    constructor(input: any) {
      this.input = input;
    }
  }
  return {
    PutObjectCommand: MockPutObjectCommand,
  };
});

vi.mock("@aws-sdk/lib-dynamodb", () => {
  class MockPutCommand {
    input: any;
    constructor(input: any) {
      this.input = input;
    }
  }
  return {
    PutCommand: MockPutCommand,
  };
});

const mockS3Send = vi.fn().mockResolvedValue({});
const mockDocClientSend = vi.fn().mockResolvedValue({});

vi.mock("../aws-clients.js", () => ({
  createS3Client: vi.fn(() => ({ send: mockS3Send })),
  createDocumentClient: vi.fn(() => ({ send: mockDocClientSend })),
  getMediaBucketName: vi.fn(() => "test-media-bucket"),
  getContentTableName: vi.fn(() => "GermanTrainer-Content"),
}));

vi.mock("../local-store.js", () => ({
  writeJsonFile: vi.fn().mockResolvedValue(undefined),
  getContentDir: vi.fn().mockResolvedValue("/fake/data/content"),
  getMediaDir: vi.fn().mockResolvedValue("/fake/data/content/media"),
  ensureDir: vi.fn().mockResolvedValue(undefined),
}));

// --- Test Data ---

function makeSegments(count: number): TranslatedImportSegment[] {
  return Array.from({ length: count }, (_, i) => ({
    germanText: `Segment ${i + 1} text`,
    englishTranslation: `Segment ${i + 1} translation`,
    words: [
      { german: "Segment", english: "Segment", startTime: i * 2, endTime: i * 2 + 0.5 },
      { german: `${i + 1}`, english: `${i + 1}`, startTime: i * 2 + 0.5, endTime: i * 2 + 1.0 },
      { german: "text", english: "text", startTime: i * 2 + 1.0, endTime: i * 2 + 1.5 },
    ],
  }));
}

// --- Tests ---

describe("import-store", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockS3Send.mockResolvedValue({});
    mockDocClientSend.mockResolvedValue({});
  });

  describe("isMonetizable", () => {
    it("returns true for 'owned' license", async () => {
      const { isMonetizable } = await import("../import-store.js");
      expect(isMonetizable("owned")).toBe(true);
    });

    it("returns true for 'public-domain' license", async () => {
      const { isMonetizable } = await import("../import-store.js");
      expect(isMonetizable("public-domain")).toBe(true);
    });

    it("returns false for 'personal-use-only' license", async () => {
      const { isMonetizable } = await import("../import-store.js");
      expect(isMonetizable("personal-use-only")).toBe(false);
    });

    it("returns false for 'cc-educational' license", async () => {
      const { isMonetizable } = await import("../import-store.js");
      expect(isMonetizable("cc-educational")).toBe(false);
    });
  });

  describe("calculateMaxScore", () => {
    it("returns 0 for empty segments array", async () => {
      const { calculateMaxScore } = await import("../import-store.js");
      expect(calculateMaxScore([])).toBe(0);
    });

    it("returns character count of a single segment", async () => {
      const { calculateMaxScore } = await import("../import-store.js");
      const segments: TranslatedImportSegment[] = [
        {
          germanText: "Hallo",
          englishTranslation: "Hello",
          words: [{ german: "Hallo", english: "Hello", startTime: 0, endTime: 1 }],
        },
      ];
      expect(calculateMaxScore(segments)).toBe(5);
    });

    it("sums character counts across multiple segments", async () => {
      const { calculateMaxScore } = await import("../import-store.js");
      const segments: TranslatedImportSegment[] = [
        {
          germanText: "Hallo",
          englishTranslation: "Hello",
          words: [{ german: "Hallo", english: "Hello", startTime: 0, endTime: 1 }],
        },
        {
          germanText: "Welt",
          englishTranslation: "World",
          words: [{ german: "Welt", english: "World", startTime: 1, endTime: 2 }],
        },
      ];
      expect(calculateMaxScore(segments)).toBe(9);
    });

    it("counts spaces and punctuation in germanText", async () => {
      const { calculateMaxScore } = await import("../import-store.js");
      const segments: TranslatedImportSegment[] = [
        {
          germanText: "Wie geht es?",
          englishTranslation: "How are you?",
          words: [],
        },
      ];
      expect(calculateMaxScore(segments)).toBe(12);
    });
  });

  describe("getMediaExtension", () => {
    it("returns the file extension when present", async () => {
      const { getMediaExtension } = await import("../import-store.js");
      expect(getMediaExtension("/path/to/file.mp4", "video")).toBe(".mp4");
    });

    it("returns .mp4 fallback for video when no extension", async () => {
      const { getMediaExtension } = await import("../import-store.js");
      expect(getMediaExtension("/path/to/file", "video")).toBe(".mp4");
    });

    it("returns .mp3 fallback for audio-with-image when no extension", async () => {
      const { getMediaExtension } = await import("../import-store.js");
      expect(getMediaExtension("/path/to/file", "audio-with-image")).toBe(".mp3");
    });

    it("normalizes extension to lowercase", async () => {
      const { getMediaExtension } = await import("../import-store.js");
      expect(getMediaExtension("/path/to/file.MP4", "video")).toBe(".mp4");
    });

    it("handles .webm extension", async () => {
      const { getMediaExtension } = await import("../import-store.js");
      expect(getMediaExtension("/path/to/file.webm", "video")).toBe(".webm");
    });

    it("handles .ogg extension for audio", async () => {
      const { getMediaExtension } = await import("../import-store.js");
      expect(getMediaExtension("/path/to/file.ogg", "audio-with-image")).toBe(".ogg");
    });
  });

  describe("storeImportedContent", () => {
    it("writes local metadata JSON with correct structure", async () => {
      const { storeImportedContent } = await import("../import-store.js");
      const { writeJsonFile } = await import("../local-store.js");

      await storeImportedContent({
        contentId: "test-content-123",
        title: "Test Content Title",
        topic: "political",
        difficulty: "intermediate",
        mediaType: "video",
        license: "owned",
        sourceAttribution: "AI-generated",
        mediaFilePath: "/tmp/media/test-video.mp4",
        thumbnailPath: "/tmp/media/test-thumb.jpg",
        segments: makeSegments(2),
      });

      expect(writeJsonFile).toHaveBeenCalledTimes(1);
      const [filePath, data] = vi.mocked(writeJsonFile).mock.calls[0];
      expect(filePath).toBe(join("/fake/data/content", "test-content-123.json"));
      expect((data as any).contentItem.PK).toBe("CONTENT#test-content-123");
      expect((data as any).contentItem.SK).toBe("META");
      expect((data as any).contentItem.title).toBe("Test Content Title");
      expect((data as any).contentItem.topic).toBe("political");
      expect((data as any).contentItem.difficulty).toBe("intermediate");
    });

    it("copies media file to local media directory", async () => {
      const { storeImportedContent } = await import("../import-store.js");
      const { copyFile } = await import("node:fs/promises");

      await storeImportedContent({
        contentId: "test-content-123",
        title: "Test",
        topic: "science",
        difficulty: "beginner",
        mediaType: "video",
        license: "owned",
        sourceAttribution: "test",
        mediaFilePath: "/tmp/media/test-video.mp4",
        thumbnailPath: "/tmp/media/test-thumb.jpg",
        segments: makeSegments(1),
      });

      expect(copyFile).toHaveBeenCalledWith(
        "/tmp/media/test-video.mp4",
        join("/fake/data/content/media", "test-content-123.mp4"),
      );
    });

    it("copies thumbnail to local media directory as .jpg", async () => {
      const { storeImportedContent } = await import("../import-store.js");
      const { copyFile } = await import("node:fs/promises");

      await storeImportedContent({
        contentId: "test-content-123",
        title: "Test",
        topic: "daily",
        difficulty: "advanced",
        mediaType: "video",
        license: "owned",
        sourceAttribution: "test",
        mediaFilePath: "/tmp/media/test-video.mp4",
        thumbnailPath: "/tmp/media/test-thumb.jpg",
        segments: makeSegments(1),
      });

      expect(copyFile).toHaveBeenCalledWith(
        "/tmp/media/test-thumb.jpg",
        join("/fake/data/content/media", "test-content-123.jpg"),
      );
    });

    it("uploads media to S3 with correct key and content type", async () => {
      const { storeImportedContent } = await import("../import-store.js");
      const { PutObjectCommand } = await import("@aws-sdk/client-s3");

      await storeImportedContent({
        contentId: "test-content-123",
        title: "Test",
        topic: "political",
        difficulty: "intermediate",
        mediaType: "video",
        license: "owned",
        sourceAttribution: "test",
        mediaFilePath: "/tmp/media/test-video.mp4",
        thumbnailPath: "/tmp/media/test-thumb.jpg",
        segments: makeSegments(1),
      });

      const mediaUpload = mockS3Send.mock.calls.find(
        (call: any) =>
          call[0] instanceof PutObjectCommand &&
          call[0].input.Key === "content/test-content-123.mp4",
      );
      expect(mediaUpload).toBeDefined();
      expect(mediaUpload![0].input.Bucket).toBe("test-media-bucket");
      expect(mediaUpload![0].input.ContentType).toBe("video/mp4");
    });

    it("uploads thumbnail to S3 with correct key", async () => {
      const { storeImportedContent } = await import("../import-store.js");
      const { PutObjectCommand } = await import("@aws-sdk/client-s3");

      await storeImportedContent({
        contentId: "test-content-123",
        title: "Test",
        topic: "political",
        difficulty: "intermediate",
        mediaType: "video",
        license: "owned",
        sourceAttribution: "test",
        mediaFilePath: "/tmp/media/test-video.mp4",
        thumbnailPath: "/tmp/media/test-thumb.jpg",
        segments: makeSegments(1),
      });

      const thumbUpload = mockS3Send.mock.calls.find(
        (call: any) =>
          call[0] instanceof PutObjectCommand &&
          call[0].input.Key === "content/test-content-123.jpg",
      );
      expect(thumbUpload).toBeDefined();
      expect(thumbUpload![0].input.ContentType).toBe("image/jpeg");
    });

    it("writes ContentItem to DynamoDB with correct PK/SK", async () => {
      const { storeImportedContent } = await import("../import-store.js");
      const { PutCommand } = await import("@aws-sdk/lib-dynamodb");

      await storeImportedContent({
        contentId: "test-content-123",
        title: "Test",
        topic: "political",
        difficulty: "intermediate",
        mediaType: "video",
        license: "owned",
        sourceAttribution: "test",
        mediaFilePath: "/tmp/media/test-video.mp4",
        thumbnailPath: "/tmp/media/test-thumb.jpg",
        segments: makeSegments(1),
      });

      const contentItemWrite = mockDocClientSend.mock.calls.find(
        (call: any) =>
          call[0] instanceof PutCommand &&
          call[0].input.Item?.PK === "CONTENT#test-content-123" &&
          call[0].input.Item?.SK === "META",
      );
      expect(contentItemWrite).toBeDefined();
      expect(contentItemWrite![0].input.TableName).toBe("GermanTrainer-Content");
    });

    it("writes ContentSegment records to DynamoDB with correct SK pattern", async () => {
      const { storeImportedContent } = await import("../import-store.js");
      const { PutCommand } = await import("@aws-sdk/lib-dynamodb");

      await storeImportedContent({
        contentId: "test-content-123",
        title: "Test",
        topic: "political",
        difficulty: "intermediate",
        mediaType: "video",
        license: "owned",
        sourceAttribution: "test",
        mediaFilePath: "/tmp/media/test-video.mp4",
        thumbnailPath: "/tmp/media/test-thumb.jpg",
        segments: makeSegments(2),
      });

      const segmentWrites = mockDocClientSend.mock.calls.filter(
        (call: any) =>
          call[0] instanceof PutCommand &&
          call[0].input.Item?.SK?.startsWith("SEG#"),
      );
      expect(segmentWrites).toHaveLength(2);
      expect(segmentWrites[0][0].input.Item.SK).toBe("SEG#0000");
      expect(segmentWrites[1][0].input.Item.SK).toBe("SEG#0001");
    });

    it("sets monetizable=true for owned license", async () => {
      const { storeImportedContent } = await import("../import-store.js");
      const { writeJsonFile } = await import("../local-store.js");

      await storeImportedContent({
        contentId: "test-content-123",
        title: "Test",
        topic: "political",
        difficulty: "intermediate",
        mediaType: "video",
        license: "owned",
        sourceAttribution: "test",
        mediaFilePath: "/tmp/media/test-video.mp4",
        thumbnailPath: "/tmp/media/test-thumb.jpg",
        segments: makeSegments(1),
      });

      const [, data] = vi.mocked(writeJsonFile).mock.calls[0];
      expect((data as any).contentItem.monetizable).toBe(true);
    });

    it("sets monetizable=false for personal-use-only license", async () => {
      const { storeImportedContent } = await import("../import-store.js");
      const { writeJsonFile } = await import("../local-store.js");

      await storeImportedContent({
        contentId: "test-content-123",
        title: "Test",
        topic: "political",
        difficulty: "intermediate",
        mediaType: "video",
        license: "personal-use-only",
        sourceAttribution: "YouTube",
        mediaFilePath: "/tmp/media/test-video.mp4",
        thumbnailPath: "/tmp/media/test-thumb.jpg",
        segments: makeSegments(1),
      });

      const [, data] = vi.mocked(writeJsonFile).mock.calls[0];
      expect((data as any).contentItem.monetizable).toBe(false);
    });

    it("stores sourceAttribution in metadata", async () => {
      const { storeImportedContent } = await import("../import-store.js");
      const { writeJsonFile } = await import("../local-store.js");

      await storeImportedContent({
        contentId: "test-content-123",
        title: "Test",
        topic: "political",
        difficulty: "intermediate",
        mediaType: "video",
        license: "cc-educational",
        sourceAttribution: "Deutsche Welle",
        mediaFilePath: "/tmp/media/test-video.mp4",
        thumbnailPath: "/tmp/media/test-thumb.jpg",
        segments: makeSegments(1),
      });

      const [, data] = vi.mocked(writeJsonFile).mock.calls[0];
      expect((data as any).contentItem.sourceAttribution).toBe("Deutsche Welle");
    });

    it("uses audio/mpeg content type for audio-with-image media", async () => {
      const { storeImportedContent } = await import("../import-store.js");
      const { PutObjectCommand } = await import("@aws-sdk/client-s3");

      await storeImportedContent({
        contentId: "test-content-123",
        title: "Test",
        topic: "political",
        difficulty: "intermediate",
        mediaType: "audio-with-image",
        license: "owned",
        sourceAttribution: "test",
        mediaFilePath: "/tmp/media/test-audio.mp3",
        thumbnailPath: "/tmp/media/test-thumb.jpg",
        segments: makeSegments(1),
      });

      const mediaUpload = mockS3Send.mock.calls.find(
        (call: any) =>
          call[0] instanceof PutObjectCommand &&
          call[0].input.Key === "content/test-content-123.mp3",
      );
      expect(mediaUpload).toBeDefined();
      expect(mediaUpload![0].input.ContentType).toBe("audio/mpeg");
    });

    it("ensures media directory exists before copying files", async () => {
      const { storeImportedContent } = await import("../import-store.js");
      const { ensureDir } = await import("../local-store.js");

      await storeImportedContent({
        contentId: "test-content-123",
        title: "Test",
        topic: "political",
        difficulty: "intermediate",
        mediaType: "video",
        license: "owned",
        sourceAttribution: "test",
        mediaFilePath: "/tmp/media/test-video.mp4",
        thumbnailPath: "/tmp/media/test-thumb.jpg",
        segments: makeSegments(1),
      });

      expect(ensureDir).toHaveBeenCalledWith("/fake/data/content/media");
    });

    it("calculates maxScore from segment germanText lengths", async () => {
      const { storeImportedContent } = await import("../import-store.js");
      const { writeJsonFile } = await import("../local-store.js");
      const segments = makeSegments(2);
      const expectedScore = segments.reduce((sum, s) => sum + s.germanText.length, 0);

      await storeImportedContent({
        contentId: "test-content-123",
        title: "Test",
        topic: "political",
        difficulty: "intermediate",
        mediaType: "video",
        license: "owned",
        sourceAttribution: "test",
        mediaFilePath: "/tmp/media/test-video.mp4",
        thumbnailPath: "/tmp/media/test-thumb.jpg",
        segments,
      });

      const [, data] = vi.mocked(writeJsonFile).mock.calls[0];
      expect((data as any).contentItem.maxScore).toBe(expectedScore);
    });

    it("sets totalSegments to the number of segments", async () => {
      const { storeImportedContent } = await import("../import-store.js");
      const { writeJsonFile } = await import("../local-store.js");

      await storeImportedContent({
        contentId: "test-content-123",
        title: "Test",
        topic: "political",
        difficulty: "intermediate",
        mediaType: "video",
        license: "owned",
        sourceAttribution: "test",
        mediaFilePath: "/tmp/media/test-video.mp4",
        thumbnailPath: "/tmp/media/test-thumb.jpg",
        segments: makeSegments(3),
      });

      const [, data] = vi.mocked(writeJsonFile).mock.calls[0];
      expect((data as any).contentItem.totalSegments).toBe(3);
    });
  });
});
