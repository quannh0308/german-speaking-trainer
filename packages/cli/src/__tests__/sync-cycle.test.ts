import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, mkdir, writeFile, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";

// --- In-memory mock stores ---

const dynamoStore = new Map<string, Map<string, Record<string, unknown>>>();
const s3Store = new Map<string, Map<string, Buffer>>();

/**
 * Helper: generate a composite key for DynamoDB records (PK + SK).
 */
function dynamoKey(record: Record<string, unknown>): string {
  return `${record.PK}||${record.SK}`;
}

/**
 * Helper: compute MD5 hex of a buffer.
 */
function md5(data: Buffer): string {
  return createHash("md5").update(data).digest("hex");
}

// --- Hoisted mocks ---

const { mockDocClientSend, mockS3ClientSend } = vi.hoisted(() => ({
  mockDocClientSend: vi.fn(),
  mockS3ClientSend: vi.fn(),
}));

vi.mock("../utils/aws-clients.js", () => ({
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

import { setProjectRoot, resetProjectRootCache } from "../utils/local-store.js";
import { pushDynamoDBRecords, pushS3Objects } from "../commands/sync-push.js";
import { pullDynamoDBRecords, pullS3Objects } from "../commands/sync-pull.js";
import type { SyncPushOptions } from "../commands/sync-push.js";
import type { SyncPullOptions } from "../commands/sync-pull.js";

// --- Mock implementation helpers ---

/**
 * Sets up mockDocClientSend to behave like a real DynamoDB:
 * - BatchWriteCommand → stores records in dynamoStore
 * - ScanCommand → returns records from dynamoStore
 */
function setupDynamoMock(): void {
  mockDocClientSend.mockImplementation((command: { input: Record<string, unknown>; constructor: { name: string } }) => {
    const commandName = command.constructor.name;

    if (commandName === "BatchWriteCommand") {
      const requestItems = command.input.RequestItems as Record<
        string,
        Array<{ PutRequest: { Item: Record<string, unknown> } }>
      >;
      for (const [tableName, requests] of Object.entries(requestItems)) {
        if (!dynamoStore.has(tableName)) {
          dynamoStore.set(tableName, new Map());
        }
        const table = dynamoStore.get(tableName)!;
        for (const req of requests) {
          const item = req.PutRequest.Item;
          table.set(dynamoKey(item), item);
        }
      }
      return Promise.resolve({ UnprocessedItems: {} });
    }

    if (commandName === "ScanCommand") {
      const tableName = command.input.TableName as string;
      const table = dynamoStore.get(tableName);
      const items = table ? Array.from(table.values()) : [];
      return Promise.resolve({ Items: items, LastEvaluatedKey: undefined });
    }

    return Promise.resolve({});
  });
}

/**
 * Sets up mockS3ClientSend to behave like a real S3:
 * - PutObjectCommand → stores data in s3Store
 * - GetObjectCommand → returns data from s3Store
 * - ListObjectsV2Command → lists keys from s3Store
 * - HeadObjectCommand → returns ETag (MD5 of stored data)
 */
function setupS3Mock(): void {
  mockS3ClientSend.mockImplementation((command: { input: Record<string, unknown>; constructor: { name: string } }) => {
    const commandName = command.constructor.name;

    if (commandName === "PutObjectCommand") {
      const bucket = command.input.Bucket as string;
      const key = command.input.Key as string;
      const body = command.input.Body as Buffer;
      if (!s3Store.has(bucket)) {
        s3Store.set(bucket, new Map());
      }
      s3Store.get(bucket)!.set(key, Buffer.from(body));
      return Promise.resolve({});
    }

    if (commandName === "GetObjectCommand") {
      const bucket = command.input.Bucket as string;
      const key = command.input.Key as string;
      const bucketData = s3Store.get(bucket);
      const data = bucketData?.get(key);
      if (!data) {
        return Promise.reject(new Error("NoSuchKey"));
      }
      return Promise.resolve({
        Body: {
          async *[Symbol.asyncIterator]() {
            yield data;
          },
        },
      });
    }

    if (commandName === "ListObjectsV2Command") {
      const bucket = command.input.Bucket as string;
      const bucketData = s3Store.get(bucket);
      const contents = bucketData
        ? Array.from(bucketData.entries()).map(([key, data]) => ({
            Key: key,
            ETag: `"${md5(data)}"`,
          }))
        : [];
      return Promise.resolve({ Contents: contents, IsTruncated: false });
    }

    if (commandName === "HeadObjectCommand") {
      const bucket = command.input.Bucket as string;
      const key = command.input.Key as string;
      const bucketData = s3Store.get(bucket);
      const data = bucketData?.get(key);
      if (!data) {
        return Promise.reject(new Error("NotFound"));
      }
      return Promise.resolve({ ETag: `"${md5(data)}"` });
    }

    return Promise.resolve({});
  });
}

// --- Test setup ---

describe("sync-cycle integration tests", () => {
  let tempDir: string;

  const pushOptions: SyncPushOptions = { incremental: true, force: false };
  const pullOptions: SyncPullOptions = { incremental: false, force: true };

  beforeEach(async () => {
    vi.clearAllMocks();
    resetProjectRootCache();
    dynamoStore.clear();
    s3Store.clear();

    tempDir = await mkdtemp(join(tmpdir(), "sync-cycle-"));
    await mkdir(join(tempDir, "data"), { recursive: true });
    await writeFile(
      join(tempDir, "package.json"),
      JSON.stringify({ name: "test-project" }),
    );

    setupDynamoMock();
    setupS3Mock();
  });

  afterEach(async () => {
    resetProjectRootCache();
    await rm(tempDir, { recursive: true, force: true });
  });

  // ─── 5.1: Full sync cycle ───────────────────────────────────────────

  describe("5.1 — full push → pull round-trip", () => {
    it("pushes local data to mock AWS, then pulls to a new directory and verifies identical content", async () => {
      // --- Setup source directory with sample data ---
      const sourceDir = join(tempDir, "source");
      await mkdir(join(sourceDir, "data", "content"), { recursive: true });
      await mkdir(join(sourceDir, "data", "content", "media"), { recursive: true });
      await mkdir(join(sourceDir, "data", "scores", "sessions"), { recursive: true });
      await mkdir(join(sourceDir, "data", "scores", "weekly"), { recursive: true });
      await mkdir(join(sourceDir, "data", "exercises"), { recursive: true });
      await mkdir(join(sourceDir, "data", "translations"), { recursive: true });
      await mkdir(join(sourceDir, "data", "recordings"), { recursive: true });
      await mkdir(join(sourceDir, "data", "tts-cache"), { recursive: true });
      await writeFile(
        join(sourceDir, "package.json"),
        JSON.stringify({ name: "test-project" }),
      );

      // Content JSON
      const contentData = [
        { PK: "CONTENT#abc123", SK: "META", title: "Guten Morgen", topic: "daily" },
        { PK: "CONTENT#abc123", SK: "SEG#0", germanText: "Hallo Welt", startTime: 0, endTime: 3000 },
      ];
      await writeFile(
        join(sourceDir, "data", "content", "abc123.json"),
        JSON.stringify(contentData, null, 2) + "\n",
      );

      // Score JSON
      const scoreData = { PK: "USER#user1", SK: "SCORE#CONTENT#abc123#SESSION#sess1", totalScore: 85 };
      await writeFile(
        join(sourceDir, "data", "scores", "sessions", "sess1.json"),
        JSON.stringify(scoreData, null, 2) + "\n",
      );

      // Binary media file
      const audioData = Buffer.from("fake-mp3-audio-data-for-testing");
      await writeFile(join(sourceDir, "data", "content", "media", "clip1.mp3"), audioData);

      // --- Push from source ---
      setProjectRoot(sourceDir);
      const pushDynamoResult = await pushDynamoDBRecords(pushOptions);
      const pushS3Result = await pushS3Objects({ ...pushOptions, incremental: false, force: true });

      // Verify data arrived in mock stores
      expect(pushDynamoResult.recordsWritten).toBe(3); // 2 content + 1 score
      expect(pushS3Result.objectsUploaded).toBe(1);

      expect(dynamoStore.get("GermanTrainer-Content")!.size).toBe(2);
      expect(dynamoStore.get("GermanTrainer-Scores")!.size).toBe(1);
      expect(s3Store.get("germantrainer-media")!.get("clip1.mp3")).toEqual(audioData);

      // --- Pull to a new destination directory ---
      const destDir = join(tempDir, "dest");
      await mkdir(join(destDir, "data"), { recursive: true });
      await writeFile(
        join(destDir, "package.json"),
        JSON.stringify({ name: "test-project" }),
      );

      resetProjectRootCache();
      setProjectRoot(destDir);
      await pullDynamoDBRecords(pullOptions);
      await pullS3Objects(pullOptions);

      // --- Verify pulled content matches source ---
      // Content JSON
      const pulledContent = JSON.parse(
        await readFile(join(destDir, "data", "content", "abc123.json"), "utf-8"),
      );
      expect(pulledContent).toHaveLength(2);
      expect(pulledContent[0].title).toBe("Guten Morgen");
      expect(pulledContent[1].germanText).toBe("Hallo Welt");

      // Score JSON
      const pulledScore = JSON.parse(
        await readFile(join(destDir, "data", "scores", "sessions", "sess1.json"), "utf-8"),
      );
      expect(pulledScore.totalScore).toBe(85);

      // Binary media file
      const pulledAudio = await readFile(join(destDir, "data", "content", "media", "clip1.mp3"));
      expect(pulledAudio).toEqual(audioData);
    });
  });

  // ─── 5.2: Edge cases ────────────────────────────────────────────────

  describe("5.2 — edge cases", () => {
    it("handles empty local store: push with no data produces no errors and no writes", async () => {
      // Create empty data directories
      await mkdir(join(tempDir, "data", "content"), { recursive: true });
      await mkdir(join(tempDir, "data", "content", "media"), { recursive: true });
      await mkdir(join(tempDir, "data", "scores", "sessions"), { recursive: true });
      await mkdir(join(tempDir, "data", "scores", "weekly"), { recursive: true });
      await mkdir(join(tempDir, "data", "exercises"), { recursive: true });
      await mkdir(join(tempDir, "data", "translations"), { recursive: true });
      await mkdir(join(tempDir, "data", "recordings"), { recursive: true });
      await mkdir(join(tempDir, "data", "tts-cache"), { recursive: true });

      setProjectRoot(tempDir);

      const dynamoResult = await pushDynamoDBRecords(pushOptions);
      const s3Result = await pushS3Objects({ ...pushOptions, incremental: false, force: true });

      expect(dynamoResult.tablesWritten).toBe(0);
      expect(dynamoResult.recordsWritten).toBe(0);
      expect(s3Result.objectsUploaded).toBe(0);
      expect(s3Result.bucketsWritten).toBe(0);

      // Mock stores should be empty
      expect(dynamoStore.size).toBe(0);
      expect(s3Store.size).toBe(0);
    });

    it("handles large files: push and pull a 1MB binary file", async () => {
      await mkdir(join(tempDir, "data", "content", "media"), { recursive: true });
      await mkdir(join(tempDir, "data", "content"), { recursive: true });
      await mkdir(join(tempDir, "data", "scores", "sessions"), { recursive: true });
      await mkdir(join(tempDir, "data", "scores", "weekly"), { recursive: true });
      await mkdir(join(tempDir, "data", "exercises"), { recursive: true });
      await mkdir(join(tempDir, "data", "translations"), { recursive: true });
      await mkdir(join(tempDir, "data", "recordings"), { recursive: true });
      await mkdir(join(tempDir, "data", "tts-cache"), { recursive: true });

      // Create a 1MB buffer with random-ish data
      const largeBuffer = Buffer.alloc(1024 * 1024);
      for (let i = 0; i < largeBuffer.length; i++) {
        largeBuffer[i] = i % 256;
      }
      await writeFile(join(tempDir, "data", "content", "media", "large-file.mp3"), largeBuffer);

      setProjectRoot(tempDir);

      // Push
      const pushResult = await pushS3Objects({ ...pushOptions, incremental: false, force: true });
      expect(pushResult.objectsUploaded).toBe(1);

      // Verify in mock store
      const stored = s3Store.get("germantrainer-media")!.get("large-file.mp3")!;
      expect(stored.length).toBe(1024 * 1024);
      expect(stored).toEqual(largeBuffer);

      // Pull to a new directory
      const pullDir = join(tempDir, "pull-large");
      await mkdir(join(pullDir, "data"), { recursive: true });
      await writeFile(
        join(pullDir, "package.json"),
        JSON.stringify({ name: "test-project" }),
      );

      resetProjectRootCache();
      setProjectRoot(pullDir);
      await pullS3Objects(pullOptions);

      // Verify pulled file is identical
      const pulledLarge = await readFile(join(pullDir, "data", "content", "media", "large-file.mp3"));
      expect(pulledLarge).toEqual(largeBuffer);
    });

    it("handles special characters in filenames: spaces, unicode, dashes, dots", async () => {
      await mkdir(join(tempDir, "data", "content", "media"), { recursive: true });
      await mkdir(join(tempDir, "data", "content"), { recursive: true });
      await mkdir(join(tempDir, "data", "scores", "sessions"), { recursive: true });
      await mkdir(join(tempDir, "data", "scores", "weekly"), { recursive: true });
      await mkdir(join(tempDir, "data", "exercises"), { recursive: true });
      await mkdir(join(tempDir, "data", "translations"), { recursive: true });
      await mkdir(join(tempDir, "data", "recordings"), { recursive: true });
      await mkdir(join(tempDir, "data", "tts-cache"), { recursive: true });

      // Files with special characters
      const specialFiles = [
        { name: "file with spaces.mp3", data: Buffer.from("spaces-data") },
        { name: "über-straße.mp3", data: Buffer.from("unicode-data") },
        { name: "file-with-dashes.mp3", data: Buffer.from("dashes-data") },
        { name: "file.multiple.dots.mp3", data: Buffer.from("dots-data") },
      ];

      for (const { name, data } of specialFiles) {
        await writeFile(join(tempDir, "data", "content", "media", name), data);
      }

      setProjectRoot(tempDir);

      // Push
      const pushResult = await pushS3Objects({ ...pushOptions, incremental: false, force: true });
      expect(pushResult.objectsUploaded).toBe(4);

      // Verify all files are in the mock store
      const mediaBucket = s3Store.get("germantrainer-media")!;
      expect(mediaBucket.get("file with spaces.mp3")).toEqual(Buffer.from("spaces-data"));
      expect(mediaBucket.get("über-straße.mp3")).toEqual(Buffer.from("unicode-data"));
      expect(mediaBucket.get("file-with-dashes.mp3")).toEqual(Buffer.from("dashes-data"));
      expect(mediaBucket.get("file.multiple.dots.mp3")).toEqual(Buffer.from("dots-data"));

      // Pull to a new directory
      const pullDir = join(tempDir, "pull-special");
      await mkdir(join(pullDir, "data"), { recursive: true });
      await writeFile(
        join(pullDir, "package.json"),
        JSON.stringify({ name: "test-project" }),
      );

      resetProjectRootCache();
      setProjectRoot(pullDir);
      await pullS3Objects(pullOptions);

      // Verify all pulled files match
      for (const { name, data } of specialFiles) {
        const pulled = await readFile(join(pullDir, "data", "content", "media", name));
        expect(pulled).toEqual(data);
      }
    });
  });

  // ─── 5.3: Idempotency ──────────────────────────────────────────────

  describe("5.3 — idempotency", () => {
    it("running sync-push twice produces no duplicate DynamoDB records", async () => {
      await mkdir(join(tempDir, "data", "content"), { recursive: true });
      await mkdir(join(tempDir, "data", "scores", "sessions"), { recursive: true });
      await mkdir(join(tempDir, "data", "scores", "weekly"), { recursive: true });
      await mkdir(join(tempDir, "data", "exercises"), { recursive: true });
      await mkdir(join(tempDir, "data", "translations"), { recursive: true });

      // Write some content
      await writeFile(
        join(tempDir, "data", "content", "item1.json"),
        JSON.stringify([
          { PK: "CONTENT#item1", SK: "META", title: "Test Item" },
          { PK: "CONTENT#item1", SK: "SEG#0", germanText: "Hallo" },
        ]),
      );

      setProjectRoot(tempDir);

      // First push
      const result1 = await pushDynamoDBRecords(pushOptions);
      expect(result1.recordsWritten).toBe(2);

      // Second push (same data)
      const result2 = await pushDynamoDBRecords(pushOptions);
      expect(result2.recordsWritten).toBe(2);

      // Verify no duplicates — DynamoDB uses PK+SK as key, so same records overwrite
      const contentTable = dynamoStore.get("GermanTrainer-Content")!;
      expect(contentTable.size).toBe(2); // Still only 2 records, not 4
    });

    it("running sync-push twice with incremental mode skips unchanged S3 files", async () => {
      await mkdir(join(tempDir, "data", "content", "media"), { recursive: true });
      await mkdir(join(tempDir, "data", "content"), { recursive: true });
      await mkdir(join(tempDir, "data", "scores", "sessions"), { recursive: true });
      await mkdir(join(tempDir, "data", "scores", "weekly"), { recursive: true });
      await mkdir(join(tempDir, "data", "exercises"), { recursive: true });
      await mkdir(join(tempDir, "data", "translations"), { recursive: true });
      await mkdir(join(tempDir, "data", "recordings"), { recursive: true });
      await mkdir(join(tempDir, "data", "tts-cache"), { recursive: true });

      const fileData = Buffer.from("test-audio-content");
      await writeFile(join(tempDir, "data", "content", "media", "audio.mp3"), fileData);

      setProjectRoot(tempDir);

      // First push (force mode to ensure upload)
      const result1 = await pushS3Objects({ ...pushOptions, incremental: false, force: true });
      expect(result1.objectsUploaded).toBe(1);
      expect(result1.objectsSkipped).toBe(0);

      // Second push (incremental mode — should skip since ETag matches)
      const result2 = await pushS3Objects({ ...pushOptions, incremental: true, force: false });
      expect(result2.objectsSkipped).toBe(1);
      expect(result2.objectsUploaded).toBe(0);

      // Verify the mock store still has exactly one copy
      const mediaBucket = s3Store.get("germantrainer-media")!;
      expect(mediaBucket.size).toBe(1);
      expect(mediaBucket.get("audio.mp3")).toEqual(fileData);
    });
  });
});
