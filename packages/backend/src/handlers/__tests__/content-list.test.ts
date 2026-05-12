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

import { handler } from "../content-list.js";
import { docClient } from "../../utils/dynamodb.js";

const mockSend = vi.mocked(docClient.send);

function makeEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
  return {
    httpMethod: "GET",
    path: "/content",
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

describe("content-list handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns items with default pagination", async () => {
    const mockItems = [
      { PK: "CONTENT#1", SK: "META", title: "Test Item", topic: "science", difficulty: "beginner" },
      { PK: "CONTENT#2", SK: "META", title: "Another Item", topic: "daily", difficulty: "advanced" },
    ];

    mockSend.mockResolvedValueOnce({ Items: mockItems, LastEvaluatedKey: undefined } as never);

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result).toBeDefined();
    const body = JSON.parse(result!.body);
    expect(result!.statusCode).toBe(200);
    expect(body.items).toEqual(mockItems);
    expect(body.nextToken).toBeUndefined();
  });

  it("filters by topic", async () => {
    mockSend.mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined } as never);

    const event = makeEvent({ queryStringParameters: { topic: "science" } });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(200);

    const sendCall = mockSend.mock.calls[0][0] as { input: Record<string, unknown> };
    const input = sendCall.input;
    expect(input.FilterExpression).toContain("topic = :topic");
    expect((input.ExpressionAttributeValues as Record<string, unknown>)[":topic"]).toBe("science");
  });

  it("filters by difficulty", async () => {
    mockSend.mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined } as never);

    const event = makeEvent({ queryStringParameters: { difficulty: "advanced" } });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(200);

    const sendCall = mockSend.mock.calls[0][0] as { input: Record<string, unknown> };
    const input = sendCall.input;
    expect(input.FilterExpression).toContain("difficulty = :difficulty");
    expect((input.ExpressionAttributeValues as Record<string, unknown>)[":difficulty"]).toBe("advanced");
  });

  it("returns 400 for invalid topic", async () => {
    const event = makeEvent({ queryStringParameters: { topic: "invalid-topic" } });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Invalid topic");
  });

  it("returns 400 for invalid difficulty", async () => {
    const event = makeEvent({ queryStringParameters: { difficulty: "expert" } });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Invalid difficulty");
  });

  it("returns 400 for invalid limit", async () => {
    const event = makeEvent({ queryStringParameters: { limit: "abc" } });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Invalid limit");
  });

  it("returns 400 for limit exceeding max", async () => {
    const event = makeEvent({ queryStringParameters: { limit: "200" } });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Invalid limit");
  });

  it("handles pagination with nextToken", async () => {
    const lastKey = { PK: "CONTENT#5", SK: "META" };
    const nextToken = Buffer.from(JSON.stringify(lastKey)).toString("base64url");

    mockSend.mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined } as never);

    const event = makeEvent({ queryStringParameters: { nextToken } });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(200);

    const sendCall = mockSend.mock.calls[0][0] as { input: Record<string, unknown> };
    const input = sendCall.input;
    expect(input.ExclusiveStartKey).toEqual(lastKey);
  });

  it("returns nextToken when there are more results", async () => {
    const lastKey = { PK: "CONTENT#10", SK: "META" };
    mockSend.mockResolvedValueOnce({ Items: [{ PK: "CONTENT#1", SK: "META" }], LastEvaluatedKey: lastKey } as never);

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result!.statusCode).toBe(200);
    const body = JSON.parse(result!.body);
    expect(body.nextToken).toBeDefined();

    const decoded = JSON.parse(Buffer.from(body.nextToken, "base64url").toString("utf-8"));
    expect(decoded).toEqual(lastKey);
  });

  it("returns 500 on DynamoDB error", async () => {
    mockSend.mockRejectedValueOnce(new Error("DynamoDB connection failed"));

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });
});
