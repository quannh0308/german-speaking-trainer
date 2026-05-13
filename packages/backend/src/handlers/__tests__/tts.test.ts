import { describe, it, expect, vi, beforeEach } from "vitest";
import type { APIGatewayProxyEvent, Context } from "aws-lambda";

// Mock the TTS cache service
vi.mock("../../services/tts-cache.js", () => ({
  getCachedTtsUrl: vi.fn(),
  cacheTtsAudio: vi.fn(),
}));

// Mock the Polly client
const { mockPollySend } = vi.hoisted(() => ({
  mockPollySend: vi.fn(),
}));

vi.mock("@aws-sdk/client-polly", () => {
  return {
    PollyClient: class {
      send = mockPollySend;
    },
    SynthesizeSpeechCommand: class {
      input: unknown;
      constructor(input: unknown) {
        this.input = input;
      }
    },
  };
});

import { handler } from "../tts.js";
import { getCachedTtsUrl, cacheTtsAudio } from "../../services/tts-cache.js";

const mockGetCachedTtsUrl = vi.mocked(getCachedTtsUrl);
const mockCacheTtsAudio = vi.mocked(cacheTtsAudio);

function makeEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
  return {
    httpMethod: "POST",
    path: "/tts",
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

describe("tts handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with cached audio URL when cache hit", async () => {
    mockGetCachedTtsUrl.mockResolvedValueOnce("https://s3.amazonaws.com/bucket/cached-audio.mp3");

    const event = makeEvent({ body: JSON.stringify({ text: "Hallo" }) });
    const result = await handler(event, mockContext, mockCallback);

    expect(result).toBeDefined();
    expect(result!.statusCode).toBe(200);

    const body = JSON.parse(result!.body);
    expect(body.text).toBe("Hallo");
    expect(body.audioUrl).toBe("https://s3.amazonaws.com/bucket/cached-audio.mp3");
    expect(body.cached).toBe(true);
    expect(mockGetCachedTtsUrl).toHaveBeenCalledWith("Hallo");
    expect(mockPollySend).not.toHaveBeenCalled();
  });

  it("returns 200 with fresh audio URL from Polly when cache miss", async () => {
    mockGetCachedTtsUrl.mockResolvedValueOnce(null);

    const audioData = new Uint8Array([0x49, 0x44, 0x33]);
    mockPollySend.mockResolvedValueOnce({
      AudioStream: {
        transformToByteArray: vi.fn().mockResolvedValueOnce(audioData),
      },
    });

    mockCacheTtsAudio.mockResolvedValueOnce("https://s3.amazonaws.com/bucket/new-audio.mp3");

    const event = makeEvent({ body: JSON.stringify({ text: "Guten Tag" }) });
    const result = await handler(event, mockContext, mockCallback);

    expect(result).toBeDefined();
    expect(result!.statusCode).toBe(200);

    const body = JSON.parse(result!.body);
    expect(body.text).toBe("Guten Tag");
    expect(body.audioUrl).toBe("https://s3.amazonaws.com/bucket/new-audio.mp3");
    expect(body.cached).toBe(false);
    expect(mockCacheTtsAudio).toHaveBeenCalled();
  });

  it("returns 400 when body is missing", async () => {
    const event = makeEvent({ body: null });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Request body is required");
  });

  it("returns 400 when text is missing", async () => {
    const event = makeEvent({ body: JSON.stringify({ language: "de" }) });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("text");
  });

  it("returns 500 on Polly error", async () => {
    mockGetCachedTtsUrl.mockResolvedValueOnce(null);
    mockPollySend.mockRejectedValueOnce(new Error("Polly service unavailable"));

    const event = makeEvent({ body: JSON.stringify({ text: "Hallo" }) });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });
});
