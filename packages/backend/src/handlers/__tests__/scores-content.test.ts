import { describe, it, expect, vi, beforeEach } from "vitest";
import type { APIGatewayProxyEvent, Context } from "aws-lambda";

// Mock the dynamodb module
vi.mock("../../utils/dynamodb.js", () => ({
  docClient: { send: vi.fn() },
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

import { handler } from "../scores-content.js";
import { docClient } from "../../utils/dynamodb.js";

const mockSend = vi.mocked(docClient.send);

function makeEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
  return {
    httpMethod: "GET",
    path: "/scores/content/test-content-id",
    pathParameters: null,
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

describe("scores-content handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with session history for a content item", async () => {
    mockSend.mockResolvedValueOnce({
      Items: [
        {
          PK: "USER#default-user",
          SK: "SCORE#CONTENT#content-1#SESSION#session-abc",
          totalScore: 85,
          maxScore: 100,
          segmentScores: [
            { segmentIndex: 0, score: 45, maxScore: 50 },
            { segmentIndex: 1, score: 40, maxScore: 50 },
          ],
          completedAt: "2024-01-15T10:00:00Z",
        },
        {
          PK: "USER#default-user",
          SK: "SCORE#CONTENT#content-1#SESSION#session-def",
          totalScore: 70,
          maxScore: 100,
          segmentScores: [
            { segmentIndex: 0, score: 35, maxScore: 50 },
            { segmentIndex: 1, score: 35, maxScore: 50 },
          ],
          completedAt: "2024-01-14T09:00:00Z",
        },
      ],
    } as never);

    const event = makeEvent({
      pathParameters: { contentId: "content-1" },
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result).toBeDefined();
    expect(result!.statusCode).toBe(200);

    const body = JSON.parse(result!.body);
    expect(body.contentId).toBe("content-1");
    expect(body.sessions).toHaveLength(2);
    expect(body.sessions[0]).toEqual({
      sessionId: "session-abc",
      totalScore: 85,
      maxScore: 100,
      segmentScores: [
        { segmentIndex: 0, score: 45, maxScore: 50 },
        { segmentIndex: 1, score: 40, maxScore: 50 },
      ],
      completedAt: "2024-01-15T10:00:00Z",
    });
  });

  it("returns 400 when contentId is missing", async () => {
    const event = makeEvent({ pathParameters: null });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Missing contentId");
  });

  it("returns empty sessions array when no scores exist", async () => {
    mockSend.mockResolvedValueOnce({ Items: [] } as never);

    const event = makeEvent({
      pathParameters: { contentId: "content-no-scores" },
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(200);
    const body = JSON.parse(result!.body);
    expect(body.contentId).toBe("content-no-scores");
    expect(body.sessions).toEqual([]);
  });

  it("returns 500 on DynamoDB error", async () => {
    mockSend.mockRejectedValueOnce(new Error("DynamoDB connection failed"));

    const event = makeEvent({
      pathParameters: { contentId: "content-1" },
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });
});
