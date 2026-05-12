import { describe, it, expect, vi, beforeEach } from "vitest";
import type { APIGatewayProxyEvent, Context } from "aws-lambda";

// Mock the dynamodb module
vi.mock("../../utils/dynamodb.js", () => ({
  docClient: { send: vi.fn() },
}));

// Mock the s3 module
vi.mock("../../utils/s3.js", () => ({
  getPresignedGetUrl: vi.fn(),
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
    SYNC_QUEUE_URL: "https://sqs.us-east-1.amazonaws.com/123/test-queue",
    AWS_REGION: "us-east-1",
  })),
}));

import { handler } from "../content-get.js";
import { docClient } from "../../utils/dynamodb.js";
import { getPresignedGetUrl } from "../../utils/s3.js";

const mockSend = vi.mocked(docClient.send);
const mockGetPresignedGetUrl = vi.mocked(getPresignedGetUrl);

function makeEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
  return {
    httpMethod: "GET",
    path: "/content/123",
    pathParameters: { id: "123" },
    queryStringParameters: null,
    headers: {},
    multiValueHeaders: {},
    multiValueQueryStringParameters: null,
    isBase64Encoded: false,
    body: null,
    stageVariables: null,
    requestContext: {} as APIGatewayProxyEvent["requestContext"],
    resource: "",
    ...overrides,
  };
}

const mockContext = {} as Context;
const mockCallback = () => {};

describe("content-get handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns content with segments and presigned URLs", async () => {
    const metaRecord = {
      PK: "CONTENT#123",
      SK: "META",
      title: "Test Content",
      topic: "science",
      difficulty: "beginner",
      mediaUrl: "content/123/audio.mp3",
      coverImageUrl: "content/123/cover.jpg",
    };

    const segment1 = {
      PK: "CONTENT#123",
      SK: "SEG#0",
      germanText: "Hallo Welt",
      englishTranslation: "Hello World",
      startTime: 0,
      endTime: 3000,
      words: [],
    };

    const segment2 = {
      PK: "CONTENT#123",
      SK: "SEG#1",
      germanText: "Wie geht es Ihnen?",
      englishTranslation: "How are you?",
      startTime: 3000,
      endTime: 6000,
      words: [],
    };

    mockSend.mockResolvedValueOnce({ Items: [metaRecord, segment2, segment1] } as never);
    mockGetPresignedGetUrl.mockResolvedValueOnce("https://s3.example.com/audio-presigned");
    mockGetPresignedGetUrl.mockResolvedValueOnce("https://s3.example.com/cover-presigned");

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result!.statusCode).toBe(200);
    const body = JSON.parse(result!.body);

    expect(body.content.title).toBe("Test Content");
    expect(body.content.mediaUrl).toBe("https://s3.example.com/audio-presigned");
    expect(body.content.coverImageUrl).toBe("https://s3.example.com/cover-presigned");

    // Segments should be sorted by index
    expect(body.segments).toHaveLength(2);
    expect(body.segments[0].SK).toBe("SEG#0");
    expect(body.segments[1].SK).toBe("SEG#1");

    // Verify presigned URL calls
    expect(mockGetPresignedGetUrl).toHaveBeenCalledWith("test-media-bucket", "content/123/audio.mp3");
    expect(mockGetPresignedGetUrl).toHaveBeenCalledWith("test-media-bucket", "content/123/cover.jpg");
  });

  it("returns 400 when ID is missing", async () => {
    const event = makeEvent({ pathParameters: null });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Missing content ID");
  });

  it("returns 404 when content not found", async () => {
    mockSend.mockResolvedValueOnce({ Items: [] } as never);

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result!.statusCode).toBe(404);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Content not found");
  });

  it("handles content with no media URLs gracefully", async () => {
    const metaRecord = {
      PK: "CONTENT#123",
      SK: "META",
      title: "No Media Content",
      topic: "daily",
      difficulty: "intermediate",
      // No mediaUrl or coverImageUrl
    };

    mockSend.mockResolvedValueOnce({ Items: [metaRecord] } as never);

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result!.statusCode).toBe(200);
    const body = JSON.parse(result!.body);

    expect(body.content.title).toBe("No Media Content");
    expect(body.content.mediaUrl).toBeUndefined();
    expect(body.content.coverImageUrl).toBeUndefined();
    expect(body.segments).toHaveLength(0);

    // Should not call presigned URL helper when no media URLs exist
    expect(mockGetPresignedGetUrl).not.toHaveBeenCalled();
  });

  it("returns 500 on DynamoDB error", async () => {
    mockSend.mockRejectedValueOnce(new Error("DynamoDB connection failed"));

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });
});
