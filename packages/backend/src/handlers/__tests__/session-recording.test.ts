import { describe, it, expect, vi, beforeEach } from "vitest";
import type { APIGatewayProxyEvent, Context } from "aws-lambda";

// Mock the s3 module
vi.mock("../../utils/s3.js", () => ({
  getPresignedPutUrl: vi.fn(),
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

import { handler } from "../session-recording.js";
import { getPresignedPutUrl } from "../../utils/s3.js";

const mockGetPresignedPutUrl = vi.mocked(getPresignedPutUrl);

function makeEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
  return {
    httpMethod: "POST",
    path: "/sessions/session-123/recordings",
    pathParameters: { id: "session-123" },
    queryStringParameters: null,
    headers: {},
    multiValueHeaders: {},
    multiValueQueryStringParameters: null,
    isBase64Encoded: false,
    body: null,
    stageVariables: null,
    requestContext: { authorizer: { claims: { sub: "test-user-123" } } } as unknown as APIGatewayProxyEvent["requestContext"],
    resource: "",
    ...overrides,
  };
}

const mockContext = {} as Context;
const mockCallback = () => {};

describe("session-recording handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with upload URL on valid request", async () => {
    mockGetPresignedPutUrl.mockResolvedValueOnce("https://s3.amazonaws.com/presigned-url");

    const event = makeEvent({
      body: JSON.stringify({ segmentIndex: 0 }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result).toBeDefined();
    expect(result!.statusCode).toBe(200);

    const body = JSON.parse(result!.body);
    expect(body.uploadUrl).toBe("https://s3.amazonaws.com/presigned-url");
    expect(body.key).toBe("recordings/session-123/seg-0.webm");
    expect(body.expiresIn).toBe(900);
  });

  it("returns 400 when session ID is missing", async () => {
    const event = makeEvent({
      pathParameters: { id: "" },
      body: JSON.stringify({ segmentIndex: 0 }),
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
      body: JSON.stringify({ contentType: "audio/webm" }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("segmentIndex is required");
  });

  it("returns 400 for negative segmentIndex", async () => {
    const event = makeEvent({
      body: JSON.stringify({ segmentIndex: -1 }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("non-negative integer");
  });

  it("returns 500 on S3 error", async () => {
    mockGetPresignedPutUrl.mockRejectedValueOnce(new Error("S3 presign failed"));

    const event = makeEvent({
      body: JSON.stringify({ segmentIndex: 0 }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });
});
