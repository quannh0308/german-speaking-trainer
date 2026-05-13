import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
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
import { pushDynamoDBRecords, pushS3Objects } from "../sync-push.js";
import type { SyncPushOptions } from "../sync-push.js";

describe("sync-push", () => {
  let tempDir: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    resetProjectRootCache();

    // Create a temp directory with the expected structure
    tempDir = await mkdtemp(join(tmpdir(), "sync-push-test-"));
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

  const defaultOptions: SyncPushOptions = {
    incremental: true,
    force: false,
  };

  // --- DynamoDB Push Tests ---

  describe("pushDynamoDBRecords", () => {
    it("pushes content JSON files to DynamoDB via BatchWriteCommand", async () => {
      // Create content JSON files locally
      const contentDir = join(tempDir, "data", "content");
      await mkdir(contentDir, { recursive: true });
      await writeFile(
        join(contentDir, "abc123.json"),
        JSON.stringify([
          { PK: "CONTENT#abc123", SK: "META", title: "Guten Morgen" },
          { PK: "CONTENT#abc123", SK: "SEG#0", germanText: "Hallo Welt" },
        ]),
      );

      // Mock successful BatchWrite responses
      mockDocClientSend.mockResolvedValue({ UnprocessedItems: {} });

      const result = await pushDynamoDBRecords(defaultOptions);

      expect(result.tablesWritten).toBe(1);
      expect(result.recordsWritten).toBe(2);

      // Verify BatchWriteCommand was called with correct table and records
      expect(mockDocClientSend).toHaveBeenCalled();
      const call = mockDocClientSend.mock.calls[0][0];
      expect(call.input.RequestItems["GermanTrainer-Content"]).toBeDefined();
      expect(call.input.RequestItems["GermanTrainer-Content"]).toHaveLength(2);
      expect(call.input.RequestItems["GermanTrainer-Content"][0].PutRequest.Item.title).toBe(
        "Guten Morgen",
      );
    });

    it("pushes score files (sessions, weekly, cumulative) to DynamoDB", async () => {
      const scoresDir = join(tempDir, "data", "scores");
      const sessionsDir = join(scoresDir, "sessions");
      const weeklyDir = join(scoresDir, "weekly");
      await mkdir(sessionsDir, { recursive: true });
      await mkdir(weeklyDir, { recursive: true });

      // Session score
      await writeFile(
        join(sessionsDir, "sess1.json"),
        JSON.stringify({ PK: "USER#user1", SK: "SCORE#sess1", totalScore: 85 }),
      );

      // Weekly score
      await writeFile(
        join(weeklyDir, "2024-W03.json"),
        JSON.stringify({ PK: "USER#user1", SK: "SUMMARY#WEEKLY#2024-W03", weeklyScore: 200 }),
      );

      // Cumulative score
      await writeFile(
        join(scoresDir, "cumulative.json"),
        JSON.stringify({ PK: "USER#user1", SK: "SUMMARY#CUMULATIVE", totalScore: 1500 }),
      );

      mockDocClientSend.mockResolvedValue({ UnprocessedItems: {} });

      const result = await pushDynamoDBRecords(defaultOptions);

      expect(result.tablesWritten).toBe(1);
      expect(result.recordsWritten).toBe(3);

      // Verify the records were sent to the Scores table
      const call = mockDocClientSend.mock.calls[0][0];
      expect(call.input.RequestItems["GermanTrainer-Scores"]).toBeDefined();
      expect(call.input.RequestItems["GermanTrainer-Scores"]).toHaveLength(3);
    });

    it("pushes exercise files to DynamoDB", async () => {
      const exercisesDir = join(tempDir, "data", "exercises");
      await mkdir(exercisesDir, { recursive: true });

      await writeFile(
        join(exercisesDir, "ex1.json"),
        JSON.stringify({ PK: "EXERCISE#ex1", SK: "META", type: "vocabulary" }),
      );
      await writeFile(
        join(exercisesDir, "ex2.json"),
        JSON.stringify({ PK: "EXERCISE#ex2", SK: "META", type: "fill-blank" }),
      );

      mockDocClientSend.mockResolvedValue({ UnprocessedItems: {} });

      const result = await pushDynamoDBRecords(defaultOptions);

      expect(result.tablesWritten).toBe(1);
      expect(result.recordsWritten).toBe(2);

      const call = mockDocClientSend.mock.calls[0][0];
      expect(call.input.RequestItems["GermanTrainer-Exercises"]).toBeDefined();
      expect(call.input.RequestItems["GermanTrainer-Exercises"]).toHaveLength(2);
    });

    it("pushes translations cache.json to DynamoDB", async () => {
      const translationsDir = join(tempDir, "data", "translations");
      await mkdir(translationsDir, { recursive: true });

      await writeFile(
        join(translationsDir, "cache.json"),
        JSON.stringify([
          { PK: "TRANS#hallo", SK: "EN", translation: "hello" },
          { PK: "TRANS#welt", SK: "EN", translation: "world" },
        ]),
      );

      mockDocClientSend.mockResolvedValue({ UnprocessedItems: {} });

      const result = await pushDynamoDBRecords(defaultOptions);

      expect(result.tablesWritten).toBe(1);
      expect(result.recordsWritten).toBe(2);

      const call = mockDocClientSend.mock.calls[0][0];
      expect(call.input.RequestItems["GermanTrainer-Translations"]).toBeDefined();
      expect(call.input.RequestItems["GermanTrainer-Translations"]).toHaveLength(2);
    });

    it("handles empty local store (no files) with no writes", async () => {
      // Ensure data directories exist but are empty
      await mkdir(join(tempDir, "data", "content"), { recursive: true });
      await mkdir(join(tempDir, "data", "scores", "sessions"), { recursive: true });
      await mkdir(join(tempDir, "data", "scores", "weekly"), { recursive: true });
      await mkdir(join(tempDir, "data", "exercises"), { recursive: true });
      await mkdir(join(tempDir, "data", "translations"), { recursive: true });

      const result = await pushDynamoDBRecords(defaultOptions);

      expect(result.tablesWritten).toBe(0);
      expect(result.recordsWritten).toBe(0);
      expect(mockDocClientSend).not.toHaveBeenCalled();
    });

    it("calls progress callback with correct counts", async () => {
      const contentDir = join(tempDir, "data", "content");
      await mkdir(contentDir, { recursive: true });
      await writeFile(
        join(contentDir, "c1.json"),
        JSON.stringify([{ PK: "CONTENT#c1", SK: "META", title: "Content 1" }]),
      );

      const exercisesDir = join(tempDir, "data", "exercises");
      await mkdir(exercisesDir, { recursive: true });
      await writeFile(
        join(exercisesDir, "ex1.json"),
        JSON.stringify({ PK: "EXERCISE#ex1", SK: "META", type: "vocab" }),
      );

      mockDocClientSend.mockResolvedValue({ UnprocessedItems: {} });

      const progressCalls: Array<[number, number]> = [];
      const onProgress = (current: number, total: number) => {
        progressCalls.push([current, total]);
      };

      await pushDynamoDBRecords(defaultOptions, onProgress);

      // Progress should be called with total = 2 (1 content + 1 exercise)
      expect(progressCalls.length).toBeGreaterThan(0);
      // Final progress call should show all records written
      const lastCall = progressCalls[progressCalls.length - 1];
      expect(lastCall[0]).toBe(2);
      expect(lastCall[1]).toBe(2);
    });

    it("splits >25 records into multiple BatchWrite calls", async () => {
      const contentDir = join(tempDir, "data", "content");
      await mkdir(contentDir, { recursive: true });

      // Create 30 records (exceeds batch size of 25)
      const records = Array.from({ length: 30 }, (_, i) => ({
        PK: `CONTENT#item${i}`,
        SK: "META",
        title: `Item ${i}`,
      }));
      await writeFile(join(contentDir, "bulk.json"), JSON.stringify(records));

      mockDocClientSend.mockResolvedValue({ UnprocessedItems: {} });

      const result = await pushDynamoDBRecords(defaultOptions);

      expect(result.recordsWritten).toBe(30);
      // Should have been called twice: batch of 25 + batch of 5
      expect(mockDocClientSend).toHaveBeenCalledTimes(2);

      const firstCall = mockDocClientSend.mock.calls[0][0];
      expect(firstCall.input.RequestItems["GermanTrainer-Content"]).toHaveLength(25);

      const secondCall = mockDocClientSend.mock.calls[1][0];
      expect(secondCall.input.RequestItems["GermanTrainer-Content"]).toHaveLength(5);
    });
  });

  // --- S3 Push Tests ---

  describe("pushS3Objects", () => {
    it("uploads binary files to S3 with correct bucket/key/body", async () => {
      // Create binary files in media directory
      const mediaDir = join(tempDir, "data", "content", "media");
      await mkdir(mediaDir, { recursive: true });
      const audioData = Buffer.from("fake-audio-data");
      await writeFile(join(mediaDir, "clip1.mp3"), audioData);

      // Mock S3 send for PutObjectCommand
      mockS3ClientSend.mockResolvedValue({});

      const result = await pushS3Objects({ ...defaultOptions, incremental: false, force: true });

      expect(result.objectsUploaded).toBe(1);
      expect(result.bucketsWritten).toBe(1);

      // Verify PutObjectCommand was called with correct params
      expect(mockS3ClientSend).toHaveBeenCalledTimes(1);
      const call = mockS3ClientSend.mock.calls[0][0];
      expect(call.input.Bucket).toBe("germantrainer-media");
      expect(call.input.Key).toBe("clip1.mp3");
      expect(Buffer.from(call.input.Body)).toEqual(audioData);
    });

    it("skips files in incremental mode when ETag matches local hash", async () => {
      // Create a local binary file
      const mediaDir = join(tempDir, "data", "content", "media");
      await mkdir(mediaDir, { recursive: true });
      const fileContent = Buffer.from("existing-content");
      const md5Hash = createHash("md5").update(fileContent).digest("hex");
      await writeFile(join(mediaDir, "existing.mp3"), fileContent);

      // Mock HeadObjectCommand returning matching ETag
      mockS3ClientSend.mockResolvedValueOnce({
        ETag: `"${md5Hash}"`,
      });

      const result = await pushS3Objects({ ...defaultOptions, incremental: true, force: false });

      expect(result.objectsSkipped).toBe(1);
      expect(result.objectsUploaded).toBe(0);

      // Only HeadObject should have been called, no PutObject
      expect(mockS3ClientSend).toHaveBeenCalledTimes(1);
      const call = mockS3ClientSend.mock.calls[0][0];
      expect(call.input.Bucket).toBe("germantrainer-media");
      expect(call.input.Key).toBe("existing.mp3");
    });

    it("uploads all files in force mode regardless of ETag match", async () => {
      // Create a local binary file
      const mediaDir = join(tempDir, "data", "content", "media");
      await mkdir(mediaDir, { recursive: true });
      const fileContent = Buffer.from("existing-content");
      await writeFile(join(mediaDir, "existing.mp3"), fileContent);

      // Mock PutObjectCommand
      mockS3ClientSend.mockResolvedValue({});

      const result = await pushS3Objects({ ...defaultOptions, incremental: false, force: true });

      expect(result.objectsUploaded).toBe(1);
      expect(result.objectsSkipped).toBe(0);

      // PutObject should have been called directly (no HeadObject check)
      expect(mockS3ClientSend).toHaveBeenCalledTimes(1);
      const call = mockS3ClientSend.mock.calls[0][0];
      expect(call.input.Bucket).toBe("germantrainer-media");
      expect(call.input.Key).toBe("existing.mp3");
      expect(call.input.Body).toBeDefined();
    });

    it("calls progress callback with correct counts", async () => {
      const mediaDir = join(tempDir, "data", "content", "media");
      await mkdir(mediaDir, { recursive: true });
      await writeFile(join(mediaDir, "a.mp3"), Buffer.from("data-a"));
      await writeFile(join(mediaDir, "b.mp3"), Buffer.from("data-b"));

      // Mock PutObjectCommand for both files
      mockS3ClientSend.mockResolvedValue({});

      const progressCalls: Array<[number, number]> = [];
      const onProgress = (current: number, total: number) => {
        progressCalls.push([current, total]);
      };

      await pushS3Objects({ ...defaultOptions, incremental: false, force: true }, onProgress);

      // Should be called once per object (2 objects)
      expect(progressCalls).toHaveLength(2);
      expect(progressCalls[0][1]).toBe(2); // total is 2
      expect(progressCalls[1]).toEqual([2, 2]); // final: 2/2
    });

    it("handles empty directories (no binary files) with no uploads", async () => {
      // Create empty directories
      await mkdir(join(tempDir, "data", "content", "media"), { recursive: true });
      await mkdir(join(tempDir, "data", "recordings"), { recursive: true });
      await mkdir(join(tempDir, "data", "tts-cache"), { recursive: true });

      const result = await pushS3Objects({ ...defaultOptions, incremental: false, force: true });

      expect(result.bucketsWritten).toBe(0);
      expect(result.objectsUploaded).toBe(0);
      expect(result.objectsSkipped).toBe(0);
      expect(mockS3ClientSend).not.toHaveBeenCalled();
    });
  });
});
