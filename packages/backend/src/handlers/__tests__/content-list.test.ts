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

vi.mock("../../utils/s3.js", () => ({
  getPresignedGetUrl: vi.fn(async (_bucket: string, key: string) => `https://signed/${key}`),
}));

import { contentPk, META_SK } from "@german-trainer/shared";
import { handler, resetContentCache } from "../content-list.js";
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

function meta(id: string, extra: Record<string, unknown> = {}) {
  return {
    pk: contentPk(id), sk: META_SK, id, title: id, topic: "daily", difficulty: "beginner",
    monetizable: true, createdAt: `2026-01-01T00:00:${id.padStart(2, "0")}Z`, ...extra,
  };
}

function part(n: number, extra: Record<string, unknown> = {}) {
  return meta(`s${n}`, {
    topic: "speeches", monetizable: false, cefr: "B2", durationSec: 100,
    series: { id: "merkel", title: "Merkel", speaker: "Angela Merkel", date: "18.03.2020", part: n, parts: 3 },
    ...extra,
  });
}

const catalogue = [
  meta("1", { cefr: "A1", topic: "daily", coverImageUrl: "covers/1.jpg" }),
  meta("2", { cefr: "A2", topic: "food" }),
  meta("3", { cefr: "B1", topic: "food", difficulty: "intermediate" }),
  meta("4", { cefr: "B1", topic: "greetings", monetizable: false }),
  part(3), part(1), part(2),
];

async function call(query: Record<string, string> | null = null, items: unknown[] = catalogue) {
  mockSend.mockResolvedValueOnce({ Items: items, LastEvaluatedKey: undefined } as never);
  for (let segment = 1; segment < 4; segment++) {
    mockSend.mockResolvedValueOnce({ Items: [], LastEvaluatedKey: undefined } as never);
  }
  const result = await handler(makeEvent({ queryStringParameters: query }), mockContext, mockCallback);
  return { status: result!.statusCode, body: JSON.parse(result!.body) };
}

describe("content-list handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSend.mockReset();
    resetContentCache();
  });

  it("returns items with default pagination, facets and presigned covers", async () => {
    const { status, body } = await call();
    expect(status).toBe(200);
    expect(body.total).toBe(7);
    expect(body.page).toBe(1);
    expect(body.pageSize).toBe(20);
    expect(body.totalPages).toBe(1);
    expect(body.items[0].coverImageUrl).toBe("https://signed/covers/1.jpg");
    expect(body.facets.rights).toEqual({ own: 3, personal: 4 });
    expect(body.facets.cefr).toEqual({ A1: 1, A2: 1, B1: 2, B2: 3, C1: 0, C2: 0 });
  });

  it("scans only CONTENT# META rows using the shared key builders", async () => {
    await call();
    const input = (mockSend.mock.calls[0][0] as { input: Record<string, unknown> }).input;
    expect(input.ExpressionAttributeValues).toEqual({ ":sk": META_SK, ":pk": "CONTENT#" });
  });

  it("scans the table in 4 parallel segments", async () => {
    await call();
    const segments = mockSend.mock.calls.map((c) => (c[0] as { input: { Segment: number; TotalSegments: number } }).input);
    expect(segments.map((s) => s.Segment).sort()).toEqual([0, 1, 2, 3]);
    expect(new Set(segments.map((s) => s.TotalSegments))).toEqual(new Set([4]));
  });

  it("filters by topic", async () => {
    const { body } = await call({ topic: "food" });
    expect(body.items.map((i: { id: string }) => i.id)).toEqual(["2", "3"]);
  });

  it("filters by difficulty (legacy)", async () => {
    const { body } = await call({ difficulty: "intermediate" });
    expect(body.items.map((i: { id: string }) => i.id)).toEqual(["3"]);
  });

  it("ORs values within a facet and ANDs across facets", async () => {
    const { body } = await call({ cefr: "A1,B1", topic: "food,daily", rights: "own" });
    expect(body.items.map((i: { id: string }) => i.id)).toEqual(["1", "3"]);
  });

  it("counts each facet without its own filter", async () => {
    const { body } = await call({ cefr: "B1", topic: "food" });
    expect(body.total).toBe(1);
    expect(body.facets.cefr).toEqual({ A1: 0, A2: 1, B1: 1, B2: 0, C1: 0, C2: 0 });
    expect(body.facets.topic.food).toBe(1);
    expect(body.facets.topic.greetings).toBe(1);
    expect(body.facets.rights).toEqual({ own: 1, personal: 0 });
  });

  it("accepts topics that exist in the catalogue", async () => {
    const { status, body } = await call({ topic: "greetings" });
    expect(status).toBe(200);
    expect(body.items.map((i: { id: string }) => i.id)).toEqual(["4"]);
  });

  it("returns a series' parts ordered by part", async () => {
    const { body } = await call({ series: "merkel" });
    expect(body.items.map((i: { series: { part: number } }) => i.series.part)).toEqual([1, 2, 3]);
  });

  it("collapses each series to its part 1 with groupSeries", async () => {
    const { body } = await call({ groupSeries: "true" });
    expect(body.total).toBe(5);
    const s = body.items.find((i: { series?: unknown }) => i.series);
    expect(s.id).toBe("s1");
    expect(s.series.parts).toBe(3);
    expect(s.seriesDurationSec).toBe(300);
    expect(body.facets.rights).toEqual({ own: 3, personal: 2 });
    expect(body.facets.topic.speeches).toBe(1);
  });

  it("slices the requested page", async () => {
    const { body } = await call({ page: "2", pageSize: "3" });
    expect(body.items).toHaveLength(3);
    expect(body.totalPages).toBe(3);
    expect(body.page).toBe(2);
  });

  it("caches the scan between requests", async () => {
    await call();
    await handler(makeEvent({ queryStringParameters: { topic: "food" } }), mockContext, mockCallback);
    expect(mockSend).toHaveBeenCalledTimes(4);
  });

  it.each([
    [{ topic: "invalid-topic" }, "Invalid topic"],
    [{ difficulty: "expert" }, "Invalid difficulty"],
    [{ cefr: "D1" }, "A1, A2, B1, B2, C1, C2"],
    [{ rights: "free" }, "own, personal"],
    [{ groupSeries: "yes" }, "Invalid groupSeries"],
    [{ pageSize: "abc" }, "Invalid pageSize"],
    [{ pageSize: "501" }, "Invalid pageSize"],
    [{ page: "0" }, "Invalid page"],
  ])("returns 400 for %j", async (query, msg) => {
    const { status, body } = await call(query);
    expect(status).toBe(400);
    expect(body.error).toContain(msg);
  });

  it("returns 500 on DynamoDB error", async () => {
    mockSend.mockRejectedValueOnce(new Error("DynamoDB connection failed"));
    const result = await handler(makeEvent(), mockContext, mockCallback);
    expect(result!.statusCode).toBe(500);
    expect(JSON.parse(result!.body).error).toBe("Internal server error");
  });
});
