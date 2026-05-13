import { describe, it, expect, vi, beforeEach } from "vitest";
import type { APIGatewayProxyEvent, Context } from "aws-lambda";

// Mock the dynamodb module
vi.mock("../../utils/dynamodb.js", () => ({
  docClient: { send: vi.fn() },
}));

// Mock the s3 module
vi.mock("../../utils/s3.js", () => ({
  s3Client: { send: vi.fn() },
  getPresignedGetUrl: vi.fn(),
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

// Mock the content-generator service
vi.mock("../../services/content-generator.js", () => ({
  generateContent: vi.fn(),
}));

// Mock the translation-generator service
vi.mock("../../services/translation-generator.js", () => ({
  generateTranslations: vi.fn(),
}));

// Mock the audio-generator service
vi.mock("../../services/audio-generator.js", () => ({
  generateSegmentAudio: vi.fn(),
  storeAudioInS3: vi.fn(),
}));

// Mock the image-generator service
vi.mock("../../services/image-generator.js", () => ({
  generateImage: vi.fn(),
  storeImageInS3: vi.fn(),
}));

// Mock the dual-write service
vi.mock("../../services/dual-write.js", () => ({
  sendSyncEvent: vi.fn(),
}));

import { handler } from "../content-generate.js";
import { docClient } from "../../utils/dynamodb.js";
import { generateContent } from "../../services/content-generator.js";
import { generateTranslations } from "../../services/translation-generator.js";
import { generateSegmentAudio, storeAudioInS3 } from "../../services/audio-generator.js";
import { generateImage, storeImageInS3 } from "../../services/image-generator.js";
import { sendSyncEvent } from "../../services/dual-write.js";

const mockDocSend = vi.mocked(docClient.send);
const mockGenerateContent = vi.mocked(generateContent);
const mockGenerateTranslations = vi.mocked(generateTranslations);
const mockGenerateSegmentAudio = vi.mocked(generateSegmentAudio);
const mockStoreAudioInS3 = vi.mocked(storeAudioInS3);
const mockGenerateImage = vi.mocked(generateImage);
const mockStoreImageInS3 = vi.mocked(storeImageInS3);
const mockSendSyncEvent = vi.mocked(sendSyncEvent);

function makeEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
  return {
    httpMethod: "POST",
    path: "/content/generate",
    pathParameters: null,
    queryStringParameters: null,
    headers: {},
    multiValueHeaders: {},
    multiValueQueryStringParameters: null,
    isBase64Encoded: false,
    body: JSON.stringify({ topic: "science", difficulty: "beginner" }),
    stageVariables: null,
    requestContext: {} as APIGatewayProxyEvent["requestContext"],
    resource: "",
    ...overrides,
  };
}

const mockContext = {} as Context;
const mockCallback = () => {};

describe("content-generate handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 201 with generated content on successful pipeline", async () => {
    // Mock content generation
    mockGenerateContent.mockResolvedValueOnce({
      title: "Wissenschaft heute",
      topic: "science",
      difficulty: "beginner",
      segments: [
        { germanText: "Die Sonne scheint.", words: ["Die", "Sonne", "scheint."] },
        { germanText: "Es ist warm.", words: ["Es", "ist", "warm."] },
      ],
    });

    // Mock translations
    mockGenerateTranslations.mockResolvedValueOnce({
      segments: [
        {
          germanText: "Die Sonne scheint.",
          englishTranslation: "The sun is shining.",
          words: [
            { german: "Die", english: "The", startTime: 0, endTime: 500 },
            { german: "Sonne", english: "sun", startTime: 500, endTime: 1000 },
            { german: "scheint.", english: "shines.", startTime: 1000, endTime: 1500 },
          ],
        },
        {
          germanText: "Es ist warm.",
          englishTranslation: "It is warm.",
          words: [
            { german: "Es", english: "It", startTime: 0, endTime: 500 },
            { german: "ist", english: "is", startTime: 500, endTime: 1000 },
            { german: "warm.", english: "warm.", startTime: 1000, endTime: 1500 },
          ],
        },
      ],
    });

    // Mock audio generation
    mockGenerateSegmentAudio.mockResolvedValueOnce([
      {
        segmentIndex: 0,
        audioBuffer: Buffer.from("fake-audio-0"),
        contentType: "audio/mpeg",
        wordTimings: [
          { word: "Die", startTime: 0, endTime: 200 },
          { word: "Sonne", startTime: 200, endTime: 600 },
          { word: "scheint.", startTime: 600, endTime: 1000 },
        ],
        durationMs: 1000,
      },
      {
        segmentIndex: 1,
        audioBuffer: Buffer.from("fake-audio-1"),
        contentType: "audio/mpeg",
        wordTimings: [
          { word: "Es", startTime: 0, endTime: 200 },
          { word: "ist", startTime: 200, endTime: 500 },
          { word: "warm.", startTime: 500, endTime: 800 },
        ],
        durationMs: 800,
      },
    ]);

    // Mock image generation
    mockGenerateImage.mockResolvedValueOnce({
      imageBuffer: Buffer.from("fake-image-data"),
      contentType: "image/jpeg",
      prompt: "A photorealistic cover image...",
    });

    // Mock S3 audio storage
    mockStoreAudioInS3.mockResolvedValue({ key: "content/test-id/seg-0.mp3" });

    // Mock S3 image storage
    mockStoreImageInS3.mockResolvedValueOnce({ key: "content/test-id.jpg" });

    // Mock DynamoDB puts
    mockDocSend.mockResolvedValue({} as never);

    // Mock sync events
    mockSendSyncEvent.mockResolvedValue(undefined);

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result!.statusCode).toBe(201);
    const body = JSON.parse(result!.body);

    expect(body.contentId).toBeDefined();
    expect(body.content.title).toBe("Wissenschaft heute");
    expect(body.content.topic).toBe("science");
    expect(body.content.difficulty).toBe("beginner");
    expect(body.content.license).toBe("owned");
    expect(body.content.sourceAttribution).toBe("AI-generated");
    expect(body.content.monetizable).toBe(true);
    expect(body.totalSegments).toBe(2);
    expect(body.maxScore).toBeGreaterThan(0);

    // Verify services were called
    expect(mockGenerateContent).toHaveBeenCalledWith("science", "beginner");
    expect(mockGenerateTranslations).toHaveBeenCalledTimes(1);
    expect(mockGenerateSegmentAudio).toHaveBeenCalledTimes(1);
    expect(mockGenerateImage).toHaveBeenCalledWith("science", "Wissenschaft heute");
    expect(mockStoreAudioInS3).toHaveBeenCalledTimes(2);
    expect(mockStoreImageInS3).toHaveBeenCalledTimes(1);

    // Verify DynamoDB writes: 1 META + 2 segments = 3 PutCommands
    expect(mockDocSend).toHaveBeenCalledTimes(3);

    // Verify sync events were sent
    expect(mockSendSyncEvent).toHaveBeenCalled();
  });

  it("returns 400 when request body is missing", async () => {
    const event = makeEvent({ body: null });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Request body is required");
  });

  it("returns 400 when body is invalid JSON", async () => {
    const event = makeEvent({ body: "not-json{" });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Invalid JSON");
  });

  it("returns 400 when topic is invalid", async () => {
    const event = makeEvent({ body: JSON.stringify({ topic: "cooking", difficulty: "beginner" }) });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Invalid topic");
  });

  it("returns 400 when topic is missing", async () => {
    const event = makeEvent({ body: JSON.stringify({ difficulty: "beginner" }) });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Invalid topic");
  });

  it("returns 400 when difficulty is invalid", async () => {
    const event = makeEvent({ body: JSON.stringify({ topic: "science", difficulty: "expert" }) });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Invalid difficulty");
  });

  it("returns 400 when difficulty is missing", async () => {
    const event = makeEvent({ body: JSON.stringify({ topic: "science" }) });
    const result = await handler(event, mockContext, mockCallback);

    expect(result!.statusCode).toBe(400);
    const body = JSON.parse(result!.body);
    expect(body.error).toContain("Invalid difficulty");
  });

  it("returns 500 when content generation fails", async () => {
    mockGenerateContent.mockRejectedValueOnce(new Error("Bedrock unavailable"));

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });

  it("returns 500 when translation generation fails", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      title: "Test",
      topic: "science",
      difficulty: "beginner",
      segments: [{ germanText: "Hallo Welt.", words: ["Hallo", "Welt."] }],
    });
    mockGenerateTranslations.mockRejectedValueOnce(new Error("Translation failed"));

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });

  it("returns 500 when audio generation fails", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      title: "Test",
      topic: "science",
      difficulty: "beginner",
      segments: [{ germanText: "Hallo Welt.", words: ["Hallo", "Welt."] }],
    });
    mockGenerateTranslations.mockResolvedValueOnce({
      segments: [
        {
          germanText: "Hallo Welt.",
          englishTranslation: "Hello World.",
          words: [
            { german: "Hallo", english: "Hello", startTime: 0, endTime: 500 },
            { german: "Welt.", english: "World.", startTime: 500, endTime: 1000 },
          ],
        },
      ],
    });
    mockGenerateSegmentAudio.mockRejectedValueOnce(new Error("Polly unavailable"));

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });

  it("returns 500 when DynamoDB write fails", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      title: "Test",
      topic: "science",
      difficulty: "beginner",
      segments: [{ germanText: "Hallo.", words: ["Hallo."] }],
    });
    mockGenerateTranslations.mockResolvedValueOnce({
      segments: [
        {
          germanText: "Hallo.",
          englishTranslation: "Hello.",
          words: [{ german: "Hallo.", english: "Hello.", startTime: 0, endTime: 500 }],
        },
      ],
    });
    mockGenerateSegmentAudio.mockResolvedValueOnce([
      {
        segmentIndex: 0,
        audioBuffer: Buffer.from("audio"),
        contentType: "audio/mpeg",
        wordTimings: [{ word: "Hallo.", startTime: 0, endTime: 500 }],
        durationMs: 500,
      },
    ]);
    mockGenerateImage.mockResolvedValueOnce({
      imageBuffer: Buffer.from("img"),
      contentType: "image/jpeg",
      prompt: "prompt",
    });
    mockStoreAudioInS3.mockResolvedValue({ key: "content/id/seg-0.mp3" });
    mockStoreImageInS3.mockResolvedValueOnce({ key: "content/id.jpg" });
    mockDocSend.mockRejectedValueOnce(new Error("DynamoDB write failed"));

    const result = await handler(makeEvent(), mockContext, mockCallback);

    expect(result!.statusCode).toBe(500);
    const body = JSON.parse(result!.body);
    expect(body.error).toBe("Internal server error");
  });

  it("accepts all valid topic values", async () => {
    for (const topic of ["political", "science", "daily"]) {
      vi.clearAllMocks();
      mockGenerateContent.mockResolvedValueOnce({
        title: "Test",
        topic: topic as "political" | "science" | "daily",
        difficulty: "beginner",
        segments: [{ germanText: "Test.", words: ["Test."] }],
      });
      mockGenerateTranslations.mockResolvedValueOnce({
        segments: [
          {
            germanText: "Test.",
            englishTranslation: "Test.",
            words: [{ german: "Test.", english: "Test.", startTime: 0, endTime: 500 }],
          },
        ],
      });
      mockGenerateSegmentAudio.mockResolvedValueOnce([
        {
          segmentIndex: 0,
          audioBuffer: Buffer.from("audio"),
          contentType: "audio/mpeg",
          wordTimings: [{ word: "Test.", startTime: 0, endTime: 500 }],
          durationMs: 500,
        },
      ]);
      mockGenerateImage.mockResolvedValueOnce({
        imageBuffer: Buffer.from("img"),
        contentType: "image/jpeg",
        prompt: "prompt",
      });
      mockStoreAudioInS3.mockResolvedValue({ key: "key" });
      mockStoreImageInS3.mockResolvedValueOnce({ key: "key" });
      mockDocSend.mockResolvedValue({} as never);
      mockSendSyncEvent.mockResolvedValue(undefined);

      const event = makeEvent({ body: JSON.stringify({ topic, difficulty: "beginner" }) });
      const result = await handler(event, mockContext, mockCallback);

      expect(result!.statusCode).toBe(201);
    }
  });

  it("accepts all valid difficulty values", async () => {
    for (const difficulty of ["beginner", "intermediate", "advanced"]) {
      vi.clearAllMocks();
      mockGenerateContent.mockResolvedValueOnce({
        title: "Test",
        topic: "daily",
        difficulty: difficulty as "beginner" | "intermediate" | "advanced",
        segments: [{ germanText: "Test.", words: ["Test."] }],
      });
      mockGenerateTranslations.mockResolvedValueOnce({
        segments: [
          {
            germanText: "Test.",
            englishTranslation: "Test.",
            words: [{ german: "Test.", english: "Test.", startTime: 0, endTime: 500 }],
          },
        ],
      });
      mockGenerateSegmentAudio.mockResolvedValueOnce([
        {
          segmentIndex: 0,
          audioBuffer: Buffer.from("audio"),
          contentType: "audio/mpeg",
          wordTimings: [{ word: "Test.", startTime: 0, endTime: 500 }],
          durationMs: 500,
        },
      ]);
      mockGenerateImage.mockResolvedValueOnce({
        imageBuffer: Buffer.from("img"),
        contentType: "image/jpeg",
        prompt: "prompt",
      });
      mockStoreAudioInS3.mockResolvedValue({ key: "key" });
      mockStoreImageInS3.mockResolvedValueOnce({ key: "key" });
      mockDocSend.mockResolvedValue({} as never);
      mockSendSyncEvent.mockResolvedValue(undefined);

      const event = makeEvent({ body: JSON.stringify({ topic: "daily", difficulty }) });
      const result = await handler(event, mockContext, mockCallback);

      expect(result!.statusCode).toBe(201);
    }
  });
});
