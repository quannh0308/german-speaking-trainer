/**
 * Bedrock scoring service — uses Amazon Bedrock (Claude) to compare
 * transcribed text against expected text and produce word-level scores.
 */

import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";

const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

const MODEL_ID = process.env.BEDROCK_MODEL_ID || "us.anthropic.claude-haiku-4-5-20251001-v1:0";

export interface WordScore {
  /** The expected word */
  expected: string;
  /** The word the learner actually spoke (or empty if missing) */
  spoken: string;
  /** Score: 1.0 = correct, 0.5 = partial, 0.0 = incorrect/missing */
  score: number;
  /** Brief feedback for this word */
  feedback: string;
}

export interface BedrockScoringResult {
  /** Per-word scoring breakdown */
  wordScores: WordScore[];
  /** Overall score from Bedrock (0-1 scale) */
  overallScore: number;
}

/**
 * Build the scoring prompt for Bedrock.
 */
function buildScoringPrompt(
  transcribedText: string,
  expectedText: string,
): string {
  return `Compare the learner's spoken German text against the expected text.
For each expected word, rate pronunciation as:
- CORRECT (1.0): Word matches expected
- PARTIAL (0.5): Phonetically close but not exact
- INCORRECT (0.0): Word missing or unrecognizable

Expected: "${expectedText}"
Spoken: "${transcribedText}"

Return JSON: { "words": [{ "expected": string, "spoken": string, "score": number, "feedback": string }], "overallScore": number }

Return ONLY valid JSON with no additional text or explanation.`;
}

/**
 * Parse the Bedrock response body and extract the JSON scoring result.
 * Handles cases where the response may contain markdown code fences or extra text.
 */
function parseBedrockResponse(responseText: string): BedrockScoringResult {
  // Try to extract JSON from the response — it may be wrapped in code fences
  let jsonStr = responseText.trim();

  // Strip markdown code fences if present
  const codeFenceMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeFenceMatch) {
    jsonStr = codeFenceMatch[1].trim();
  }

  // Try to find a JSON object in the text
  const jsonObjectMatch = jsonStr.match(/\{[\s\S]*\}/);
  if (!jsonObjectMatch) {
    throw new Error(
      `Failed to extract JSON from Bedrock response: ${responseText.substring(0, 200)}`,
    );
  }

  jsonStr = jsonObjectMatch[0];

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error(
      `Failed to parse JSON from Bedrock response: ${jsonStr.substring(0, 200)}`,
    );
  }

  // Validate the structure
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Bedrock response is not a valid object.");
  }

  const obj = parsed as Record<string, unknown>;

  // Extract words array
  const wordsRaw = obj.words;
  if (!Array.isArray(wordsRaw)) {
    throw new Error("Bedrock response missing 'words' array.");
  }

  const wordScores: WordScore[] = wordsRaw.map((w: unknown, index: number) => {
    if (typeof w !== "object" || w === null) {
      throw new Error(`Invalid word entry at index ${index}.`);
    }
    const word = w as Record<string, unknown>;
    return {
      expected: typeof word.expected === "string" ? word.expected : "",
      spoken: typeof word.spoken === "string" ? word.spoken : "",
      score: normalizeScore(word.score),
      feedback: typeof word.feedback === "string" ? word.feedback : "",
    };
  });

  // Extract overallScore
  const overallScore = normalizeScore(obj.overallScore);

  return { wordScores, overallScore };
}

/**
 * Normalize a score value to 0, 0.5, or 1.0.
 * Accepts numbers and rounds to nearest valid score.
 */
function normalizeScore(value: unknown): number {
  if (typeof value !== "number" || isNaN(value)) {
    return 0;
  }
  // Clamp to [0, 1]
  const clamped = Math.max(0, Math.min(1, value));
  // Round to nearest 0.5 increment
  return Math.round(clamped * 2) / 2;
}

/**
 * Invoke Bedrock to compare transcribed text against expected text
 * and produce word-level pronunciation scores.
 *
 * @param transcribedText - What the learner actually said (from Transcribe)
 * @param expectedText - The correct German text for this segment
 * @returns Word-level scores and overall score
 */
export async function scoreWithBedrock(
  transcribedText: string,
  expectedText: string,
): Promise<BedrockScoringResult> {
  // Handle edge case: empty transcription means everything is incorrect
  if (!transcribedText.trim()) {
    const expectedWords = expectedText.split(/\s+/).filter(Boolean);
    return {
      wordScores: expectedWords.map((word) => ({
        expected: word,
        spoken: "",
        score: 0,
        feedback: "Word not spoken",
      })),
      overallScore: 0,
    };
  }

  const prompt = buildScoringPrompt(transcribedText, expectedText);

  const requestBody = JSON.stringify({
    anthropic_version: "bedrock-2023-05-31",
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: prompt,
      },
    ],
  });

  const command = new InvokeModelCommand({
    modelId: MODEL_ID,
    contentType: "application/json",
    accept: "application/json",
    body: new TextEncoder().encode(requestBody),
  });

  const response = await bedrockClient.send(command);

  // Decode the response body
  let responseBody: string;
  const body = response.body;
  if (typeof body === "string") {
    responseBody = body;
  } else if (body instanceof Uint8Array || Buffer.isBuffer(body)) {
    responseBody = Buffer.from(body).toString("utf-8");
  } else if (body && typeof (body as any).transformToByteArray === "function") {
    const bytes = await (body as any).transformToByteArray();
    responseBody = Buffer.from(bytes).toString("utf-8");
  } else {
    const chunks: Uint8Array[] = [];
    for await (const chunk of body as any) {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
    }
    responseBody = Buffer.concat(chunks).toString("utf-8");
  }
  const responseJson = JSON.parse(responseBody) as {
    content?: Array<{ type: string; text?: string }>;
  };

  // Extract text from the Messages API response
  const textContent = responseJson.content?.find((c) => c.type === "text");
  if (!textContent?.text) {
    throw new Error("Bedrock response did not contain text content.");
  }

  return parseBedrockResponse(textContent.text);
}
