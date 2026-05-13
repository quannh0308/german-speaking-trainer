import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";

// --- Hoisted mocks ---

const { mockDocClientSend, mockS3ClientSend } = vi.hoisted(() => ({
  mockDocClientSend: vi.fn(),
  mockS3ClientSend: vi.fn(),
}));

vi.mock("../../utils/aws-clients.js", () => ({
  createDocumentClient: () => ({ send: mockDocClientSend }),
  createS3Client: () => ({ send: mockS3ClientSend }),
  getAllTableNames: () => ({
    content: "GermanTrainer-Content",
    scores: "GermanTrainer-Scores",
    exercises: "GermanTrainer-Exercises",
    translations: "GermanTrainer-Translations",
  }),
  getAllBucketNames: () => ({
    media: "germantrainer-media",
    recordings: "germantrainer-recordings",
    ttsCache: "germantrainer-audio-cache",
  }),
  getMediaBucketName: () => "germantrainer-media",
  getRecordingsBucketName: () => "germantrainer-recordings",
  getTtsCacheBucketName: () => "germantrainer-audio-cache",
}));

import { setProjectRoot, resetProjectRootCache } from "../../utils/local-store.js";
import { pullDynamoDBRecords, pullS3Objects } from "../sync-pull.js";
import type { SyncPullOptions } from "../sync-pull.js";

describe("sync-pull", () => {
  let tempDir: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    resetProjectRootCache();

    // Create a temp directory with the expected structure
    tempDir = await mkdtemp(join(tmpdir(), "sync-pull-test-"));
    await mkdir(join(tempDir, "data"), { recursive: true });

    // Create a minimal package.json so findProjectRoot works
    await writeFile(
      join(tempDir, "package.json"),
      JSON.stringify({ name: "test-project" }),
    );

    setProjectRoot(tempDir);
  });

  afterEach(async () => {
    resetProjectRootCache();
    await rm(tempDir, { recursive: true, force: true });
  });

  const defaultOptions: SyncPullOptions = {
    incremental: true,
    force: false,
  };

  // --- DynamoDB Pull Tests ---

  describe("pullDynamoDBRecords", () => {
    it("writes Content records grouped by PK to JSON files", async () => {
      // Mock scan responses for each table
      mockDocClientSend
        // Content table scan
        .mockResolvedValueOnce({
          Items: [
            { PK: "CONTENT#abc123", SK: "META", title: "Guten Morgen", topic: "daily" },
            { PK: "CONTENT#abc123", SK: "SEG#0", germanText: "Hallo Welt" },
            { PK: "CONTENT#def456", SK: "META", title: "Politik", topic: "political" },
          ],
          LastEvaluatedKey: undefined,
        })
        // Scores table scan
        .mockResolvedValueOnce({
          Items: [
            {
              PK: "USER#user1",
              SK: "SCORE#CONTENT#abc123#SESSION#sess1",
              totalScore: 85,
            },
          ],
          LastEvaluatedKey: undefined,
        })
        // Exercises table scan
        .mockResolvedValueOnce({
          Items: [
            { PK: "EXERCISE#ex1", SK: "META", type: "vocabulary" },
          ],
          LastEvaluatedKey: undefined,
        })
        // Translations table scan
        .mockResolvedValueOnce({
          Items: [
            { PK: "TRANS#hallo", SK: "EN", translation: "hello" },
          ],
          LastEvaluatedKey: undefined,
        });

      const result = await pullDynamoDBRecords(defaultOptions);

      expect(result.tablesScanned).toBe(4);
      expect(result.recordsWritten).toBeGreaterThan(0);

      // Verify content files were written grouped by PK
      const contentDir = join(tempDir, "data", "content");
      const abc123Content = JSON.parse(
        await readFile(join(contentDir, "abc123.json"), "utf-8"),
      );
      expect(abc123Content).toHaveLength(2); // META + SEG#0
      expect(abc123Content[0].title).toBe("Guten Morgen");
      expect(abc123Content[1].germanText).toBe("Hallo Welt");

      const def456Content = JSON.parse(
        await readFile(join(contentDir, "def456.json"), "utf-8"),
      );
      expect(def456Content).toHaveLength(1);
      expect(def456Content[0].title).toBe("Politik");
    });

    it("writes Score records to sessions and weekly directories", async () => {
      mockDocClientSend
        // Content table - empty
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined })
        // Scores table
        .mockResolvedValueOnce({
          Items: [
            {
              PK: "USER#user1",
              SK: "SCORE#CONTENT#abc123#SESSION#sess1",
              totalScore: 85,
            },
            {
              PK: "USER#user1",
              SK: "SUMMARY#WEEKLY#2024-W03",
              weeklyScore: 200,
            },
            {
              PK: "USER#user1",
              SK: "SUMMARY#CUMULATIVE",
              totalScore: 1500,
            },
          ],
          LastEvaluatedKey: undefined,
        })
        // Exercises table - empty
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined })
        // Translations table - empty
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined });

      const result = await pullDynamoDBRecords(defaultOptions);

      expect(result.tablesScanned).toBe(4);

      // Verify session score file
      const sessionsDir = join(tempDir, "data", "scores", "sessions");
      const sessionScore = JSON.parse(
        await readFile(join(sessionsDir, "sess1.json"), "utf-8"),
      );
      expect(sessionScore.totalScore).toBe(85);

      // Verify weekly summary file
      const weeklyDir = join(tempDir, "data", "scores", "weekly");
      const weeklyScore = JSON.parse(
        await readFile(join(weeklyDir, "2024-W03.json"), "utf-8"),
      );
      expect(weeklyScore.weeklyScore).toBe(200);

      // Verify cumulative summary file
      const scoresDir = join(tempDir, "data", "scores");
      const cumulative = JSON.parse(
        await readFile(join(scoresDir, "cumulative.json"), "utf-8"),
      );
      expect(cumulative.totalScore).toBe(1500);
    });

    it("handles pagination (multiple pages of results)", async () => {
      // Content table - page 1
      mockDocClientSend
        .mockResolvedValueOnce({
          Items: [
            { PK: "CONTENT#page1", SK: "META", title: "Page 1 Content" },
          ],
          LastEvaluatedKey: { PK: "CONTENT#page1", SK: "META" },
        })
        // Content table - page 2
        .mockResolvedValueOnce({
          Items: [
            { PK: "CONTENT#page2", SK: "META", title: "Page 2 Content" },
          ],
          LastEvaluatedKey: undefined,
        })
        // Scores table - empty
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined })
        // Exercises table - empty
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined })
        // Translations table - empty
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined });

      const result = await pullDynamoDBRecords(defaultOptions);

      expect(result.tablesScanned).toBe(4);

      // Both pages should have been written
      const contentDir = join(tempDir, "data", "content");
      const page1 = JSON.parse(
        await readFile(join(contentDir, "page1.json"), "utf-8"),
      );
      expect(page1[0].title).toBe("Page 1 Content");

      const page2 = JSON.parse(
        await readFile(join(contentDir, "page2.json"), "utf-8"),
      );
      expect(page2[0].title).toBe("Page 2 Content");
    });

    it("handles empty tables (no records)", async () => {
      mockDocClientSend
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined })
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined })
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined })
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined });

      const result = await pullDynamoDBRecords(defaultOptions);

      expect(result.tablesScanned).toBe(4);
      expect(result.recordsWritten).toBe(0);
    });

    it("calls progress callback with correct counts", async () => {
      mockDocClientSend
        .mockResolvedValueOnce({
          Items: [
            { PK: "CONTENT#c1", SK: "META", title: "Content 1" },
          ],
          LastEvaluatedKey: undefined,
        })
        .mockResolvedValueOnce({
          Items: [
            { PK: "USER#u1", SK: "SCORE#CONTENT#c1#SESSION#s1", totalScore: 50 },
          ],
          LastEvaluatedKey: undefined,
        })
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined })
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined });

      const progressCalls: Array<[number, number]> = [];
      const onProgress = (current: number, total: number) => {
        progressCalls.push([current, total]);
      };

      await pullDynamoDBRecords(defaultOptions, onProgress);

      // Should be called once per table (4 tables)
      expect(progressCalls).toHaveLength(4);
      // Total should be 2 (1 content record + 1 score record)
      expect(progressCalls[0][1]).toBe(2);
      // Final call should show all records written
      expect(progressCalls[progressCalls.length - 1][1]).toBe(2);
    });

    it("writes Exercise records as individual JSON files", async () => {
      mockDocClientSend
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined })
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined })
        .mockResolvedValueOnce({
          Items: [
            { PK: "EXERCISE#ex1", SK: "META", type: "vocabulary", question: "What is 'Hund'?" },
            { PK: "EXERCISE#ex2", SK: "META", type: "fill-blank", question: "Ich ___ Deutsch" },
          ],
          LastEvaluatedKey: undefined,
        })
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined });

      const result = await pullDynamoDBRecords(defaultOptions);

      const exercisesDir = join(tempDir, "data", "exercises");
      const ex1 = JSON.parse(
        await readFile(join(exercisesDir, "ex1.json"), "utf-8"),
      );
      expect(ex1.type).toBe("vocabulary");

      const ex2 = JSON.parse(
        await readFile(join(exercisesDir, "ex2.json"), "utf-8"),
      );
      expect(ex2.type).toBe("fill-blank");
    });

    it("writes Translation records as a single cache.json file", async () => {
      mockDocClientSend
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined })
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined })
        .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined })
        .mockResolvedValueOnce({
          Items: [
            { PK: "TRANS#hallo", SK: "EN", translation: "hello" },
            { PK: "TRANS#welt", SK: "EN", translation: "world" },
          ],
          LastEvaluatedKey: undefined,
        });

      await pullDynamoDBRecords(defaultOptions);

      const translationsDir = join(tempDir, "data", "translations");
      const cache = JSON.parse(
        await readFile(join(translationsDir, "cache.json"), "utf-8"),
      );
      expect(cache).toHaveLength(2);
      expect(cache[0].translation).toBe("hello");
      expect(cache[1].translation).toBe("world");
    });
  });

  // --- S3 Pull Tests ---

  describe("pullS3Objects", () => {
    it("downloads S3 objects to correct local paths", async () => {
      // Mock ListObjectsV2 for each bucket
      mockS3ClientSend
        // media bucket listing
        .mockResolvedValueOnce({
          Contents: [
            { Key: "audio/clip1.mp3", ETag: '"abc123"' },
          ],
          IsTruncated: false,
        })
        // recordings bucket listing
        .mockResolvedValueOnce({
          Contents: [
            { Key: "session1/seg-0.webm", ETag: '"def456"' },
          ],
          IsTruncated: false,
        })
        // ttsCache bucket listing
        .mockResolvedValueOnce({
          Contents: [],
          IsTruncated: false,
        })
        // GetObject for media/audio/clip1.mp3
        .mockResolvedValueOnce({
          Body: createMockStream(Buffer.from("fake-audio-data")),
        })
        // GetObject for recordings/session1/seg-0.webm
        .mockResolvedValueOnce({
          Body: createMockStream(Buffer.from("fake-recording-data")),
        });

      const result = await pullS3Objects(defaultOptions);

      expect(result.bucketsScanned).toBe(3);
      expect(result.objectsDownloaded).toBe(2);
      expect(result.objectsSkipped).toBe(0);

      // Verify files were written to correct paths
      const mediaFile = await readFile(
        join(tempDir, "data", "content", "media", "audio", "clip1.mp3"),
      );
      expect(mediaFile.toString()).toBe("fake-audio-data");

      const recordingFile = await readFile(
        join(tempDir, "data", "recordings", "session1", "seg-0.webm"),
      );
      expect(recordingFile.toString()).toBe("fake-recording-data");
    });

    it("handles paginated S3 listings", async () => {
      mockS3ClientSend
        // media bucket - page 1
        .mockResolvedValueOnce({
          Contents: [
            { Key: "file1.mp3", ETag: '"aaa"' },
          ],
          IsTruncated: true,
          NextContinuationToken: "token-page2",
        })
        // media bucket - page 2
        .mockResolvedValueOnce({
          Contents: [
            { Key: "file2.mp3", ETag: '"bbb"' },
          ],
          IsTruncated: false,
        })
        // recordings bucket - empty
        .mockResolvedValueOnce({ Contents: [], IsTruncated: false })
        // ttsCache bucket - empty
        .mockResolvedValueOnce({ Contents: [], IsTruncated: false })
        // GetObject for file1.mp3
        .mockResolvedValueOnce({
          Body: createMockStream(Buffer.from("data1")),
        })
        // GetObject for file2.mp3
        .mockResolvedValueOnce({
          Body: createMockStream(Buffer.from("data2")),
        });

      const result = await pullS3Objects(defaultOptions);

      expect(result.objectsDownloaded).toBe(2);

      const file1 = await readFile(
        join(tempDir, "data", "content", "media", "file1.mp3"),
      );
      expect(file1.toString()).toBe("data1");

      const file2 = await readFile(
        join(tempDir, "data", "content", "media", "file2.mp3"),
      );
      expect(file2.toString()).toBe("data2");
    });

    it("skips unchanged files in incremental mode (matching ETag)", async () => {
      // Pre-create a local file with known content
      const fileContent = Buffer.from("existing-content");
      const md5Hash = createHash("md5").update(fileContent).digest("hex");

      const mediaDir = join(tempDir, "data", "content", "media");
      await mkdir(mediaDir, { recursive: true });
      await writeFile(join(mediaDir, "existing.mp3"), fileContent);

      mockS3ClientSend
        // media bucket listing - file with matching ETag
        .mockResolvedValueOnce({
          Contents: [
            { Key: "existing.mp3", ETag: `"${md5Hash}"` },
          ],
          IsTruncated: false,
        })
        // recordings bucket - empty
        .mockResolvedValueOnce({ Contents: [], IsTruncated: false })
        // ttsCache bucket - empty
        .mockResolvedValueOnce({ Contents: [], IsTruncated: false });

      const result = await pullS3Objects({
        ...defaultOptions,
        incremental: true,
        force: false,
      });

      expect(result.objectsSkipped).toBe(1);
      expect(result.objectsDownloaded).toBe(0);

      // Verify the file was NOT re-downloaded (no GetObject call)
      // Only 3 calls: ListObjectsV2 for each bucket
      expect(mockS3ClientSend).toHaveBeenCalledTimes(3);
    });

    it("downloads all files in force mode even if they match", async () => {
      // Pre-create a local file with known content
      const fileContent = Buffer.from("existing-content");
      const md5Hash = createHash("md5").update(fileContent).digest("hex");

      const mediaDir = join(tempDir, "data", "content", "media");
      await mkdir(mediaDir, { recursive: true });
      await writeFile(join(mediaDir, "existing.mp3"), fileContent);

      mockS3ClientSend
        // media bucket listing
        .mockResolvedValueOnce({
          Contents: [
            { Key: "existing.mp3", ETag: `"${md5Hash}"` },
          ],
          IsTruncated: false,
        })
        // recordings bucket - empty
        .mockResolvedValueOnce({ Contents: [], IsTruncated: false })
        // ttsCache bucket - empty
        .mockResolvedValueOnce({ Contents: [], IsTruncated: false })
        // GetObject for existing.mp3 (force re-download)
        .mockResolvedValueOnce({
          Body: createMockStream(Buffer.from("new-content")),
        });

      const result = await pullS3Objects({
        ...defaultOptions,
        incremental: true,
        force: true,
      });

      expect(result.objectsDownloaded).toBe(1);
      expect(result.objectsSkipped).toBe(0);

      // Verify file was overwritten
      const updatedFile = await readFile(join(mediaDir, "existing.mp3"));
      expect(updatedFile.toString()).toBe("new-content");
    });

    it("calls progress callback with correct counts", async () => {
      mockS3ClientSend
        // media bucket listing
        .mockResolvedValueOnce({
          Contents: [
            { Key: "a.mp3", ETag: '"aaa"' },
            { Key: "b.mp3", ETag: '"bbb"' },
          ],
          IsTruncated: false,
        })
        // recordings bucket - empty
        .mockResolvedValueOnce({ Contents: [], IsTruncated: false })
        // ttsCache bucket - empty
        .mockResolvedValueOnce({ Contents: [], IsTruncated: false })
        // GetObject for a.mp3
        .mockResolvedValueOnce({
          Body: createMockStream(Buffer.from("data-a")),
        })
        // GetObject for b.mp3
        .mockResolvedValueOnce({
          Body: createMockStream(Buffer.from("data-b")),
        });

      const progressCalls: Array<[number, number]> = [];
      const onProgress = (current: number, total: number) => {
        progressCalls.push([current, total]);
      };

      await pullS3Objects(defaultOptions, onProgress);

      // Should be called once per object (2 objects)
      expect(progressCalls).toHaveLength(2);
      // Total should be 2
      expect(progressCalls[0]).toEqual([1, 2]);
      expect(progressCalls[1]).toEqual([2, 2]);
    });

    it("handles empty buckets (no objects)", async () => {
      mockS3ClientSend
        .mockResolvedValueOnce({ Contents: [], IsTruncated: false })
        .mockResolvedValueOnce({ Contents: [], IsTruncated: false })
        .mockResolvedValueOnce({ Contents: [], IsTruncated: false });

      const result = await pullS3Objects(defaultOptions);

      expect(result.bucketsScanned).toBe(3);
      expect(result.objectsDownloaded).toBe(0);
      expect(result.objectsSkipped).toBe(0);
    });
  });
});

// --- Helper ---

/**
 * Creates a mock async iterable stream from a Buffer,
 * simulating the S3 GetObject response Body.
 */
function createMockStream(data: Buffer) {
  return {
    async *[Symbol.asyncIterator]() {
      yield data;
    },
  };
}
