import { describe, it, expect, vi, beforeEach } from "vitest";
import type { APIGatewayProxyEvent, Context } from "aws-lambda";

// Mock the translation cache service
vi.mock("../../services/translation-cache.js", () => ({
  getCachedTranslation: vi.fn(),
  cacheTranslation: vi.fn(),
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

import { handler } from "../translate.js";
import { getCachedTranslation, cacheTranslation } from "../../services/translation-cache.js";

const mockGetCachedTranslation = vi.mocked(getCachedTranslation);
const mockCacheTranslation = vi.mocked(cacheTranslation);

function makeEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
  return {
    httpMethod: "POST",
    path: "/translate",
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

describe("translate handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with cached translation when cache hit", async () => {
    const cachedResult = {
      text: "Hallo",
      translation: "Hello",
      partOfSpeech: "interjection",
      exampleUsage: "Hallo, wie geht es dir?",
    };

    mockGetCachedTranslation.mockResolvedValueOnce(cachedResult);

    const event = makeEvent({ body: JSON.stringify({ text: "Hallo" }) });
    const result = await handler(event, mockContext, mockCallback);

    expect(result).toBeDefined();
    expect(result!.statusCode).toBe(200);

    const body = JSON.parse(result!.body);
    expect(body).toEqual(cachedResult);
    expect(mockGetCachedTranslation).toHaveBeenCalledWith("Hallo");
    expect(mockBedrockSend).not.toHaveBeenCalled();
  });

  it("returns 200 with fresh translation from Bedrock when cache miss", async () => {
    mockGetCachedTranslation.mockResolvedValueOnce(null);

    const bedrockResponseBody = JSON.stringify({
      content: [
        {
          type: "text",
          text: '{ "translation": "Good morning", "partOfSpeech": "phrase", "exampleUsage": "Guten Morgen, wie geht es Ihnen?" }',
        },
      ],
    });

    mockBedrockSend.mockResolvedValueOnce({
      body: new TextEncoder().encode(bedrockResponseBody),
    });

    mockCacheTranslation.mockResolvedValueOnce(undefined);

    const event = makeEvent({ body: JSON.stringify({ text: "Guten Morgen" }) });
    const result = await handler(event, mockContext, mockCallback);

    expect(result).toBeDefined();
    expect(result!.statusCode).toBe(200);

    const body = JSON.parse(result!.body);
    expect(body.text).toBe("Guten Morgen");
    expect(body.translation).toBe("Good morning");
    expect(body.partOfSpeech).toBe("phrase");
    expect(body.exampleUsage).toBe("Guten Morgen, wie geht es Ihnen?");
    expect(mockCacheTranslation).toHaveBeenCalled();
  });

  it("returns 400 when body is missing", async () => {
    const event = makeEvent({ body: null });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Request body is required");
  });

  it("returns 400 when text is missing", async () => {
    const event = makeEvent({ body: JSON.stringify({ context: "some context" }) });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("text");
  });

  it("returns 500 on Bedrock error", async () => {
    mockGetCachedTranslation.mockResolvedValueOnce(null);
    mockBedrockSend.mockRejectedValueOnce(new Error("Bedrock service unavailable"));

    const event = makeEvent({ body: JSON.stringify({ text: "Hallo" }) });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });
});
