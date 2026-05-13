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

// Mock the transcribe service
vi.mock("../../services/transcribe.js", () => ({
  transcribeAudio: vi.fn(),
}));

// Mock the bedrock scoring service
vi.mock("../../services/bedrock-scoring.js", () => ({
  scoreWithBedrock: vi.fn(),
}));

// Mock the scoring engine
vi.mock("../../services/scoring-engine.js", () => ({
  calculateSegmentScore: vi.fn(),
}));

import { handler } from "../session-analyze.js";
import { docClient } from "../../utils/dynamodb.js";
import { transcribeAudio } from "../../services/transcribe.js";
import { scoreWithBedrock } from "../../services/bedrock-scoring.js";
import { calculateSegmentScore } from "../../services/scoring-engine.js";

const mockSend = vi.mocked(docClient.send);
const mockTranscribeAudio = vi.mocked(transcribeAudio);
const mockScoreWithBedrock = vi.mocked(scoreWithBedrock);
const mockCalculateSegmentScore = vi.mocked(calculateSegmentScore);

function makeEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
  return {
    httpMethod: "POST",
    path: "/sessions/session-123/analyze",
    pathParameters: { id: "session-123" },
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

describe("session-analyze handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with analysis results on valid request", async () => {
    mockTranscribeAudio.mockResolvedValueOnce({
      transcribedText: "Guten Morgen",
      confidence: 0.95,
    });

    mockScoreWithBedrock.mockResolvedValueOnce({
      wordScores: [
        { expected: "Guten", spoken: "Guten", score: 1.0, feedback: "Correct" },
        { expected: "Morgen", spoken: "Morgen", score: 1.0, feedback: "Correct" },
      ],
      overallScore: 1.0,
    });

    mockCalculateSegmentScore.mockReturnValueOnce({
      segmentIndex: 0,
      score: 11,
      maxScore: 11,
      wordScores: [
        { expected: "Guten", spoken: "Guten", score: 1.0, feedback: "Correct" },
        { expected: "Morgen", spoken: "Morgen", score: 1.0, feedback: "Correct" },
      ],
    });

    mockSend.mockResolvedValueOnce({} as never);

    const event = makeEvent({
      body: JSON.stringify({ segmentIndex: 0, expectedText: "Guten Morgen" }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result).toBeDefined();
    expect(result!.statusCode).toBe(200);

    const body = JSON.parse(result!.body);
    expect(body.segmentIndex).toBe(0);
    expect(body.transcribedText).toBe("Guten Morgen");
    expect(body.score).toBe(11);
    expect(body.maxScore).toBe(11);
    expect(body.wordScores).toHaveLength(2);
  });

  it("returns 400 when session ID is missing", async () => {
    const event = makeEvent({
      pathParameters: { id: "" },
      body: JSON.stringify({ segmentIndex: 0, expectedText: "Hallo" }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Session ID is required");
  });

  it("returns 400 when body is missing", async () => {
    const event = makeEvent({ body: null });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Request body is required");
  });

  it("returns 400 when segmentIndex is missing", async () => {
    const event = makeEvent({
      body: JSON.stringify({ expectedText: "Hallo" }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("segmentIndex is required");
  });

  it("returns 400 when expectedText is missing", async () => {
    const event = makeEvent({
      body: JSON.stringify({ segmentIndex: 0 }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("expectedText is required");
  });

  it("returns 500 on service error", async () => {
    mockTranscribeAudio.mockRejectedValueOnce(new Error("Transcribe service unavailable"));

    const event = makeEvent({
      body: JSON.stringify({ segmentIndex: 0, expectedText: "Hallo" }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });
});
