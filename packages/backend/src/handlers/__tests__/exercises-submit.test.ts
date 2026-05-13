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

import { handler } from "../exercises-submit.js";
import { docClient } from "../../utils/dynamodb.js";

const mockSend = vi.mocked(docClient.send);

function makeEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
  return {
    httpMethod: "POST",
    path: "/exercises/abc-123/submit",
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

describe("exercises-submit handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with graded results on valid submission", async () => {
    const exerciseSet = {
      PK: "EXERCISE#abc-123",
      SK: "META",
      exerciseId: "abc-123",
      sessionId: "session-456",
      exercises: [
        { correctAnswer: "Dog" },
        { correctAnswer: "Cat" },
        { correctAnswer: "Bird" },
      ],
    };

    // Mock GetCommand — fetch exercise set
    mockSend.mockResolvedValueOnce({ Item: exerciseSet } as never);
    // Mock UpdateCommand — store results
    mockSend.mockResolvedValueOnce({} as never);

    const event = makeEvent({
      body: JSON.stringify({
        answers: [
          { exerciseIndex: 0, answer: "Dog" },
          { exerciseIndex: 1, answer: "dog" },
          { exerciseIndex: 2, answer: "Bird" },
        ],
      }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(200);
    const body = JSON.parse(result!.body);
    expect(body.exerciseId).toBe("abc-123");
    expect(body.totalQuestions).toBe(3);
    expect(body.correct).toBe(2); // "Dog" matches, "Bird" matches
    expect(body.incorrect).toBe(1); // "dog" !== "Cat"
    expect(body.results).toHaveLength(3);
    expect(body.results[0].isCorrect).toBe(true);
    expect(body.results[1].isCorrect).toBe(false);
    expect(body.results[2].isCorrect).toBe(true);
  });

  it("returns 400 when exercise ID is missing", async () => {
    const event = makeEvent({
      pathParameters: null,
      body: JSON.stringify({
        answers: [{ exerciseIndex: 0, answer: "Dog" }],
      }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Exercise ID");
  });

  it("returns 400 when answers are missing", async () => {
    const event = makeEvent({
      body: JSON.stringify({ answers: [] }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("answers");
  });

  it("returns 404 when exercise set not found", async () => {
    // Mock GetCommand — no item found
    mockSend.mockResolvedValueOnce({ Item: undefined } as never);

    const event = makeEvent({
      body: JSON.stringify({
        answers: [{ exerciseIndex: 0, answer: "Dog" }],
      }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(404);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("not found");
  });

  it("returns 500 on DynamoDB error", async () => {
    mockSend.mockRejectedValueOnce(new Error("DynamoDB connection failed"));

    const event = makeEvent({
      body: JSON.stringify({
        answers: [{ exerciseIndex: 0, answer: "Dog" }],
      }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });
});
