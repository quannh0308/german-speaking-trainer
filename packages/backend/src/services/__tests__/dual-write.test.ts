import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the SQS client
const { mockSqsSend } = vi.hoisted(() => ({
  mockSqsSend: vi.fn(),
}));

vi.mock("@aws-sdk/client-sqs", () => {
  return {
    SQSClient: class {
      send = mockSqsSend;
    },
    SendMessageCommand: class {
      input: unknown;
      constructor(input: unknown) {
        this.input = input;
      }
    },
  };
});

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

import { sendSyncEvent, type SyncEvent } from "../dual-write.js";

describe("sendSyncEvent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("successfully sends a DynamoDB write sync event to SQS", async () => {
    mockSqsSend.mockResolvedValueOnce({});

    const event: SyncEvent = {
      type: "dynamodb-write",
      table: "test-content-table",
      key: "CONTENT#abc123",
      operation: "put",
      data: { title: "Hallo Welt", topic: "daily" },
      timestamp: "2024-01-15T12:00:00.000Z",
    };

    await sendSyncEvent(event);

    expect(mockSqsSend).toHaveBeenCalledTimes(1);
    const command = mockSqsSend.mock.calls[0][0];
    expect(command.input.QueueUrl).toBe(
      "https://sqs.us-east-1.amazonaws.com/123456789/sync-queue",
    );
    expect(JSON.parse(command.input.MessageBody)).toEqual(event);
  });

  it("successfully sends an S3 write sync event to SQS", async () => {
    mockSqsSend.mockResolvedValueOnce({});

    const event: SyncEvent = {
      type: "s3-write",
      bucket: "test-media-bucket",
      key: "recordings/session-1/seg-0.webm",
      operation: "put",
      timestamp: "2024-01-15T12:30:00.000Z",
    };

    await sendSyncEvent(event);

    expect(mockSqsSend).toHaveBeenCalledTimes(1);
    const command = mockSqsSend.mock.calls[0][0];
    expect(command.input.QueueUrl).toBe(
      "https://sqs.us-east-1.amazonaws.com/123456789/sync-queue",
    );
    expect(JSON.parse(command.input.MessageBody)).toEqual(event);
  });

  it("logs error but does not throw when SQS send fails (fire-and-forget)", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockSqsSend.mockRejectedValueOnce(new Error("SQS service unavailable"));

    const event: SyncEvent = {
      type: "dynamodb-write",
      table: "test-scores-table",
      key: "USER#user1#SCORE#session-xyz",
      operation: "update",
      data: { totalScore: 42 },
      timestamp: "2024-01-15T13:00:00.000Z",
    };

    // Should not throw
    await expect(sendSyncEvent(event)).resolves.toBeUndefined();

    expect(consoleSpy).toHaveBeenCalledWith(
      "[dual-write] Failed to send sync event:",
      expect.any(Error),
    );

    consoleSpy.mockRestore();
  });

  it("sends correct message body format (JSON stringified SyncEvent)", async () => {
    mockSqsSend.mockResolvedValueOnce({});

    const event: SyncEvent = {
      type: "dynamodb-write",
      table: "test-exercises-table",
      key: "EXERCISE#ex-001",
      operation: "put",
      data: { questions: [{ type: "vocab", prompt: "Translate: Haus" }] },
      timestamp: "2024-02-01T09:00:00.000Z",
    };

    await sendSyncEvent(event);

    const command = mockSqsSend.mock.calls[0][0];
    const messageBody = command.input.MessageBody;

    // Verify it's a valid JSON string
    expect(typeof messageBody).toBe("string");

    // Verify it parses back to the original event
    const parsed = JSON.parse(messageBody);
    expect(parsed.type).toBe("dynamodb-write");
    expect(parsed.table).toBe("test-exercises-table");
    expect(parsed.key).toBe("EXERCISE#ex-001");
    expect(parsed.operation).toBe("put");
    expect(parsed.data).toEqual({ questions: [{ type: "vocab", prompt: "Translate: Haus" }] });
    expect(parsed.timestamp).toBe("2024-02-01T09:00:00.000Z");
  });
});
