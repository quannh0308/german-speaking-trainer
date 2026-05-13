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

// Mock the Bedrock Runtime client
const { mockBedrockSend } = vi.hoisted(() => ({
  mockBedrockSend: vi.fn(),
}));

vi.mock("@aws-sdk/client-bedrock-runtime", () => {
  return {
    BedrockRuntimeClient: class {
      send = mockBedrockSend;
    },
    InvokeModelCommand: class {
      input: unknown;
      constructor(input: unknown) {
        this.input = input;
      }
    },
  };
});

import { handler } from "../exercises-generate.js";
import { docClient } from "../../utils/dynamodb.js";

const mockSend = vi.mocked(docClient.send);

function makeEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
  return {
    httpMethod: "POST",
    path: "/exercises/generate",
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

describe("exercises-generate handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 201 with generated exercises on valid request", async () => {
    const exercises = [
      {
        type: "vocabulary",
        question: "What is the English translation?",
        germanWord: "Hund",
        options: ["Dog", "Cat", "Bird", "Fish"],
        correctAnswer: "Dog",
      },
      {
        type: "fill-blank",
        sentence: "Der ___ ist groß.",
        blank: "Hund",
        options: ["Hund", "Katze", "Vogel", "Fisch"],
        correctAnswer: "Hund",
      },
      {
        type: "listening",
        germanWord: "Katze",
        options: ["Katze", "Hund", "Vogel", "Fisch"],
        correctAnswer: "Katze",
      },
    ];

    const bedrockResponseBody = JSON.stringify({
      content: [
        {
          type: "text",
          text: JSON.stringify({ exercises }),
        },
      ],
    });

    mockBedrockSend.mockResolvedValueOnce({
      body: new TextEncoder().encode(bedrockResponseBody),
    });

    // Mock DynamoDB PutCommand for storing exercises
    mockSend.mockResolvedValueOnce({} as never);

    const event = makeEvent({
      body: JSON.stringify({
        sessionId: "session-123",
        vocabulary: [
          { german: "Hund", english: "Dog" },
          { german: "Katze", english: "Cat" },
        ],
      }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(201);
    const body = JSON.parse(result!.body);
    expect(body.exerciseId).toBeDefined();
    expect(body.exercises).toHaveLength(3);
    expect(body.exercises[0].type).toBe("vocabulary");
    expect(body.exercises[1].type).toBe("fill-blank");
    expect(body.exercises[2].type).toBe("listening");
  });

  it("returns 400 when body is missing", async () => {
    const event = makeEvent({ body: null });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Request body is required");
  });

  it("returns 400 when sessionId is missing", async () => {
    const event = makeEvent({
      body: JSON.stringify({
        vocabulary: [{ german: "Hund", english: "Dog" }],
      }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("sessionId");
  });

  it("returns 400 when vocabulary is empty", async () => {
    const event = makeEvent({
      body: JSON.stringify({
        sessionId: "session-123",
        vocabulary: [],
      }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("vocabulary");
  });

  it("returns 500 on Bedrock error", async () => {
    mockBedrockSend.mockRejectedValueOnce(new Error("Bedrock service unavailable"));

    const event = makeEvent({
      body: JSON.stringify({
        sessionId: "session-123",
        vocabulary: [{ german: "Hund", english: "Dog" }],
      }),
    });

    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });
});
