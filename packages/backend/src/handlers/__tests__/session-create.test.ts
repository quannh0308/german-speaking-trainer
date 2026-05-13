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

import { handler } from "../session-create.js";
import { docClient } from "../../utils/dynamodb.js";

const mockSend = vi.mocked(docClient.send);

function makeEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
  return {
    httpMethod: "POST",
    path: "/sessions",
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

describe("session-create handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 201 with session ID on valid request", async () => {
    mockSend.mockResolvedValueOnce({} as never);

    const event = makeEvent({
      body: JSON.stringify({ contentId: "content-123" }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result).toBeDefined();
    expect(result!.statusCode).toBe(201);

    const body = JSON.parse(result!.body);
    expect(body.sessionId).toBeDefined();
    expect(body.contentId).toBe("content-123");
    expect(body.status).toBe("active");
    expect(body.createdAt).toBeDefined();
  });

  it("returns 400 when body is missing", async () => {
    const event = makeEvent({ body: null });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Request body is required");
  });

  it("returns 400 when contentId is missing", async () => {
    const event = makeEvent({
      body: JSON.stringify({ userId: "user-1" }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("contentId is required");
  });

  it("returns 400 for invalid JSON", async () => {
    const event = makeEvent({ body: "not valid json{" });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Invalid JSON");
  });

  it("returns 500 on DynamoDB error", async () => {
    mockSend.mockRejectedValueOnce(new Error("DynamoDB connection failed"));

    const event = makeEvent({
      body: JSON.stringify({ contentId: "content-123" }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });
});
