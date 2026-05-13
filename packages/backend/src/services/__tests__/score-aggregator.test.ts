import { describe, it, expect, vi, beforeEach } from "vitest";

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

import { getCurrentISOWeek, aggregateSessionScore } from "../score-aggregator.js";
import { docClient } from "../../utils/dynamodb.js";

const mockSend = vi.mocked(docClient.send);

describe("getCurrentISOWeek", () => {
  it("returns correct ISO week for a known date (2024-01-15 = W03)", () => {
    const date = new Date("2024-01-15T12:00:00Z");
    expect(getCurrentISOWeek(date)).toBe("2024-W03");
  });

  it("handles year boundary where Dec 30 falls in next year's W01", () => {
    // 2024-12-30 is a Monday. The Thursday of that week is 2025-01-02,
    // which belongs to ISO year 2025, making this 2025-W01.
    const date = new Date("2024-12-30T12:00:00Z");
    expect(getCurrentISOWeek(date)).toBe("2025-W01");
  });

  it("returns correct ISO week for mid-year date", () => {
    // 2024-06-15 is a Saturday. Thursday of that week is June 13.
    // Week number: Jan 1 is Monday → W01 starts Jan 1.
    // June 13 is day 165 of 2024. (165 / 7) + 1 ≈ week 24
    const date = new Date("2024-06-15T12:00:00Z");
    expect(getCurrentISOWeek(date)).toBe("2024-W24");
  });
});

describe("aggregateSessionScore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("stores session score and updates cumulative and weekly summaries", async () => {
    mockSend.mockResolvedValue({} as never);

    const segmentScores = [
      { segmentIndex: 0, score: 8, maxScore: 11 },
      { segmentIndex: 1, score: 15, maxScore: 17 },
    ];

    const result = await aggregateSessionScore(
      "user-1",
      "content-abc",
      "session-xyz",
      segmentScores,
    );

    expect(result.totalScore).toBe(23);
    expect(result.maxScore).toBe(28);

    // Should have made 3 DynamoDB calls: PutCommand + 2 UpdateCommands
    expect(mockSend).toHaveBeenCalledTimes(3);
  });

  it("calculates correct totals from segment scores", async () => {
    mockSend.mockResolvedValue({} as never);

    const segmentScores = [
      { segmentIndex: 0, score: 5, maxScore: 5 },
      { segmentIndex: 1, score: 3, maxScore: 10 },
      { segmentIndex: 2, score: 0, maxScore: 8 },
    ];

    const result = await aggregateSessionScore(
      "user-2",
      "content-def",
      "session-abc",
      segmentScores,
    );

    expect(result.totalScore).toBe(8);
    expect(result.maxScore).toBe(23);
  });

  it("handles empty segment scores array", async () => {
    mockSend.mockResolvedValue({} as never);

    const result = await aggregateSessionScore(
      "user-3",
      "content-ghi",
      "session-empty",
      [],
    );

    expect(result.totalScore).toBe(0);
    expect(result.maxScore).toBe(0);
    expect(mockSend).toHaveBeenCalledTimes(3);
  });
});
