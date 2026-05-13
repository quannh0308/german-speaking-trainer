import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SQSEvent, Context } from "aws-lambda";

// Mock the S3 client
const { mockS3Send } = vi.hoisted(() => ({
  mockS3Send: vi.fn(),
}));

vi.mock("../../utils/s3.js", () => ({
  s3Client: { send: mockS3Send },
}));

// Mock the env module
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

import { handler } from "../sync-worker.js";

const mockContext = {} as Context;
const mockCallback = () => {};

function makeSQSEvent(records: Array<{ body: string; messageId?: string }>): SQSEvent {
  return {
    Records: records.map((r, i) => ({
      messageId: r.messageId ?? `msg-${i}`,
      receiptHandle: `receipt-${i}`,
      body: r.body,
      attributes: {
        ApproximateReceiveCount: "1",
        SentTimestamp: "1234567890",
        SenderId: "sender-1",
        ApproximateFirstReceiveTimestamp: "1234567890",
      },
      messageAttributes: {},
      md5OfBody: "abc123",
      eventSource: "aws:sqs",
      eventSourceARN: "arn:aws:sqs:us-east-1:123456789:sync-queue",
      awsRegion: "us-east-1",
    })),
  };
}

describe("sync-worker handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("processes DynamoDB write events (writes JSON to S3)", async () => {
    mockS3Send.mockResolvedValue({});

    const syncEvent = {
      type: "dynamodb-write",
      table: "test-content-table",
      key: "CONTENT#abc123",
      operation: "put",
      data: { title: "Guten Morgen", topic: "daily" },
      timestamp: "2024-01-15T12:00:00.000Z",
    };

    const sqsEvent = makeSQSEvent([{ body: JSON.stringify(syncEvent) }]);
    await handler(sqsEvent, mockContext, mockCallback);

    expect(mockS3Send).toHaveBeenCalledTimes(1);
    const command = mockS3Send.mock.calls[0][0];
    expect(command.input.Bucket).toBe("test-media-bucket");
    expect(command.input.Key).toContain("sync/content/");
    expect(command.input.ContentType).toBe("application/json");

    const body = JSON.parse(command.input.Body);
    expect(body.title).toBe("Guten Morgen");
    expect(body.topic).toBe("daily");
  });

  it("processes S3 write events (copies object)", async () => {
    mockS3Send.mockResolvedValue({});

    const syncEvent = {
      type: "s3-write",
      bucket: "test-recordings-bucket",
      key: "recordings/session-1/seg-0.webm",
      operation: "put",
      timestamp: "2024-01-15T12:30:00.000Z",
    };

    const sqsEvent = makeSQSEvent([{ body: JSON.stringify(syncEvent) }]);
    await handler(sqsEvent, mockContext, mockCallback);

    expect(mockS3Send).toHaveBeenCalledTimes(1);
    const command = mockS3Send.mock.calls[0][0];
    expect(command.input.Bucket).toBe("test-media-bucket");
    expect(command.input.Key).toBe("sync/recordings/session-1/seg-0.webm");
    expect(command.input.CopySource).toBe(
      "test-recordings-bucket/recordings/session-1/seg-0.webm",
    );
  });

  it("handles delete operations (writes tombstone)", async () => {
    mockS3Send.mockResolvedValue({});

    const syncEvent = {
      type: "dynamodb-write",
      table: "test-sessions-table",
      key: "SESSION#sess-old",
      operation: "delete",
      timestamp: "2024-01-15T14:00:00.000Z",
    };

    const sqsEvent = makeSQSEvent([{ body: JSON.stringify(syncEvent) }]);
    await handler(sqsEvent, mockContext, mockCallback);

    expect(mockS3Send).toHaveBeenCalledTimes(1);
    const command = mockS3Send.mock.calls[0][0];
    expect(command.input.Bucket).toBe("test-media-bucket");
    expect(command.input.ContentType).toBe("application/json");

    const body = JSON.parse(command.input.Body);
    expect(body._deleted).toBe(true);
    expect(body._deletedAt).toBe("2024-01-15T14:00:00.000Z");
    expect(body.key).toBe("SESSION#sess-old");
  });

  it("continues processing on per-record errors", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    // First record fails, second succeeds
    mockS3Send
      .mockRejectedValueOnce(new Error("S3 access denied"))
      .mockResolvedValueOnce({});

    const event1 = {
      type: "dynamodb-write",
      table: "test-content-table",
      key: "CONTENT#fail",
      operation: "put",
      data: { title: "Fail" },
      timestamp: "2024-01-15T12:00:00.000Z",
    };

    const event2 = {
      type: "dynamodb-write",
      table: "test-content-table",
      key: "CONTENT#success",
      operation: "put",
      data: { title: "Success" },
      timestamp: "2024-01-15T12:01:00.000Z",
    };

    const sqsEvent = makeSQSEvent([
      { body: JSON.stringify(event1), messageId: "msg-fail" },
      { body: JSON.stringify(event2), messageId: "msg-success" },
    ]);

    // Should not throw even though first record fails
    await expect(handler(sqsEvent, mockContext, mockCallback)).resolves.toBeUndefined();

    // Second record should still be processed
    expect(mockS3Send).toHaveBeenCalledTimes(2);
    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining("[sync-worker] Failed to process SQS record msg-fail"),
      expect.any(Error),
    );

    consoleSpy.mockRestore();
  });

  it("handles unknown event types gracefully", async () => {
    const consoleSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockS3Send.mockResolvedValue({});

    const syncEvent = {
      type: "unknown-type",
      key: "some-key",
      operation: "put",
      timestamp: "2024-01-15T12:00:00.000Z",
    };

    const sqsEvent = makeSQSEvent([{ body: JSON.stringify(syncEvent) }]);

    // Should not throw
    await expect(handler(sqsEvent, mockContext, mockCallback)).resolves.toBeUndefined();

    // Should not attempt any S3 operations
    expect(mockS3Send).not.toHaveBeenCalled();

    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining("[sync-worker] Unknown sync event type: unknown-type"),
    );

    consoleSpy.mockRestore();
  });
});
