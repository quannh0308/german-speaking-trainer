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

// Mock getCurrentISOWeek from score-aggregator
vi.mock("../../services/score-aggregator.js", () => ({
  getCurrentISOWeek: vi.fn(() => "2024-W03"),
}));

import { handler } from "../scores-summary.js";
import { docClient } from "../../utils/dynamodb.js";

const mockSend = vi.mocked(docClient.send);

function makeEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
  return {
    httpMethod: "GET",
    path: "/scores/summary",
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

describe("scores-summary handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with cumulative, weekly, and recent scores", async () => {
    // Mock cumulative GetCommand
    mockSend.mockResolvedValueOnce({
      Item: {
        PK: "USER#default-user",
        SK: "SUMMARY#CUMULATIVE",
        totalScore: 450,
        totalMaxScore: 600,
        contentItemsCompleted: 5,
      },
    } as never);

    // Mock weekly GetCommand
    mockSend.mockResolvedValueOnce({
      Item: {
        PK: "USER#default-user",
        SK: "SUMMARY#WEEKLY#2024-W03",
        weeklyScore: 120,
        sessionsCompleted: 3,
      },
    } as never);

    // Mock recent scores QueryCommand
    mockSend.mockResolvedValueOnce({
      Items: [
        {
          PK: "USER#default-user",
          SK: "SCORE#CONTENT#content-1#SESSION#session-abc",
          totalScore: 85,
          maxScore: 100,
          completedAt: "2024-01-15T10:00:00Z",
        },
        {
          PK: "USER#default-user",
          SK: "SCORE#CONTENT#content-2#SESSION#session-def",
          totalScore: 70,
          maxScore: 100,
          completedAt: "2024-01-14T09:00:00Z",
        },
      ],
    } as never);

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result).toBeDefined();
    expect(result!.statusCode).toBe(200);

    const body = JSON.parse(result!.body);
    expect(body.cumulative).toEqual({
      totalScore: 450,
      totalMaxScore: 600,
      contentItemsCompleted: 5,
    });
    expect(body.weekly).toEqual({
      yearWeek: "2024-W03",
      weeklyScore: 120,
      sessionsCompleted: 3,
    });
    expect(body.recentScores).toHaveLength(2);
    expect(body.recentScores[0]).toEqual({
      contentId: "content-1",
      sessionId: "session-abc",
      totalScore: 85,
      maxScore: 100,
      completedAt: "2024-01-15T10:00:00Z",
    });
  });

  it("returns default zeros when no data exists", async () => {
    // Mock cumulative GetCommand - no item
    mockSend.mockResolvedValueOnce({ Item: undefined } as never);

    // Mock weekly GetCommand - no item
    mockSend.mockResolvedValueOnce({ Item: undefined } as never);

    // Mock recent scores QueryCommand - no items
    mockSend.mockResolvedValueOnce({ Items: [] } as never);

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result).toBeDefined();
    expect(result!.statusCode).toBe(200);

    const body = JSON.parse(result!.body);
    expect(body.cumulative).toEqual({
      totalScore: 0,
      totalMaxScore: 0,
      contentItemsCompleted: 0,
    });
    expect(body.weekly).toEqual({
      yearWeek: "2024-W03",
      weeklyScore: 0,
      sessionsCompleted: 0,
    });
    expect(body.recentScores).toEqual([]);
  });

  it("returns 500 on DynamoDB error", async () => {
    mockSend.mockRejectedValueOnce(new Error("DynamoDB connection failed"));

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });
});
