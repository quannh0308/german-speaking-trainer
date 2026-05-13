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

import { handler } from "../exercises-get.js";
import { docClient } from "../../utils/dynamodb.js";

const mockSend = vi.mocked(docClient.send);

function makeEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
  return {
    httpMethod: "GET",
    path: "/exercises/abc-123",
    pathParameters: { id: "abc-123" },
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

describe("exercises-get handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with exercise set data", async () => {
    const exerciseItem = {
      PK: "EXERCISE#abc-123",
      SK: "META",
      exerciseId: "abc-123",
      sessionId: "session-456",
      exercises: [
        {
          type: "vocabulary",
          question: "What is the English translation?",
          germanWord: "Hund",
          options: ["Dog", "Cat", "Bird", "Fish"],
          correctAnswer: "Dog",
        },
      ],
      results: [
        {
          exerciseIndex: 0,
          submittedAnswer: "Dog",
          correctAnswer: "Dog",
          isCorrect: true,
        },
      ],
      createdAt: "2024-01-15T10:00:00.000Z",
    };

    mockSend.mockResolvedValueOnce({ Item: exerciseItem } as never);

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result!.statusCode).toBe(200);
    const body = JSON.parse(result!.body);
    expect(body.exerciseId).toBe("abc-123");
    expect(body.sessionId).toBe("session-456");
    expect(body.exercises).toHaveLength(1);
    expect(body.exercises[0].type).toBe("vocabulary");
    expect(body.results).toHaveLength(1);
    expect(body.results[0].isCorrect).toBe(true);
    expect(body.createdAt).toBe("2024-01-15T10:00:00.000Z");
  });

  it("returns 400 when exercise ID is missing", async () => {
    const event = makeEvent({ pathParameters: null });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("exercise ID");
  });

  it("returns 404 when exercise set not found", async () => {
    mockSend.mockResolvedValueOnce({ Item: undefined } as never);

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result!.statusCode).toBe(404);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("not found");
  });

  it("returns 500 on DynamoDB error", async () => {
    mockSend.mockRejectedValueOnce(new Error("DynamoDB connection failed"));

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });
});
