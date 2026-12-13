import { describe, it, expect, vi, beforeEach } from "vitest";
import type { APIGatewayProxyEvent, APIGatewayProxyResult, Context } from "aws-lambda";

vi.mock("../../utils/dynamodb.js", () => ({ docClient: { send: vi.fn() } }));
vi.mock("../../utils/env.js", () => ({
  getEnv: vi.fn(() => ({ SCORES_TABLE_NAME: "scores", RECORDINGS_BUCKET_NAME: "recordings", AWS_REGION: "us-east-1" })),
}));
vi.mock("../../services/sagemaker-scoring.js", () => ({ scorePronunciation: vi.fn() }));
vi.mock("../../services/transcribe-streaming.js", () => ({ transcribeStreaming: vi.fn() }));
vi.mock("../../services/transcribe.js", () => ({ transcribeAudio: vi.fn() }));

import { handler } from "../session-analyze.js";
import { docClient } from "../../utils/dynamodb.js";
import { scorePronunciation } from "../../services/sagemaker-scoring.js";

function event(body: unknown): APIGatewayProxyEvent {
  return {
    httpMethod: "POST",
    path: "/sessions/s-1/analyze",
    pathParameters: { id: "s-1" },
    queryStringParameters: null,
    headers: {},
    multiValueHeaders: {},
    multiValueQueryStringParameters: null,
    isBase64Encoded: false,
    body: JSON.stringify(body),
    stageVariables: null,
    requestContext: {} as APIGatewayProxyEvent["requestContext"],
    resource: "",
  };
}

describe("session-analyze with the phoneme scorer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(docClient.send).mockResolvedValue({} as never);
  });

  it("passes sound-level results, the aligned spoken word and the scorer feedback to the client", async () => {
    vi.mocked(scorePronunciation).mockResolvedValue({
      transcribedText: "Die Wissensaft",
      overallScore: 0.77,
      words: [
        { word: "Die", wordScore: 1, spoken: "Die", feedback: "all sounds correct", expectedIpa: "diː", heardIpa: "diː",
          phonemes: [{ phoneme: "d", score: 1, status: "ok", heard: "d" }, { phoneme: "iː", score: 1, status: "ok", heard: "iː" }] },
        { word: "Wissenschaft", wordScore: 0.55, spoken: "Wissensaft", feedback: "/ʃ/ sounded like /s/", expectedIpa: "vɪsənʃaft",
          heardIpa: "vɪsənsaft", phonemes: [{ phoneme: "ʃ", score: 0.1, status: "wrong", heard: "s" }] },
      ],
    });

    const res = (await handler(event({ segmentIndex: 0, expectedText: "Die Wissenschaft" }), {} as Context, () => {})) as APIGatewayProxyResult;
    const body = JSON.parse(res.body);

    expect(res.statusCode).toBe(200);
    expect(body.scoringMethod).toBe("sagemaker");
    expect(body.wordScores[1]).toMatchObject({
      expected: "Wissenschaft",
      spoken: "Wissensaft",
      score: 0.55,
      feedback: "/ʃ/ sounded like /s/",
      expectedIpa: "vɪsənʃaft",
      heardIpa: "vɪsənsaft",
      phonemes: [{ phoneme: "ʃ", score: 0.1, status: "wrong", heard: "s" }],
    });
    expect(body.score).toBeCloseTo(0.77 * 15, 5);
    expect(body.maxScore).toBe(15);
  });
});
