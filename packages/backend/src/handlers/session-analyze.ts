import type { APIGatewayProxyHandler } from "aws-lambda";
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import { scorePronunciation } from "../services/sagemaker-scoring.js";
import { transcribeStreaming } from "../services/transcribe-streaming.js";
import { transcribeAudio } from "../services/transcribe.js";
import { corsHeaders } from "../utils/cors.js";
import { sanitizeInput } from "../utils/sanitize.js";

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const env = getEnv();
    const sessionsTable = env.SCORES_TABLE_NAME;
    const recordingsBucket = env.RECORDINGS_BUCKET_NAME;

    // Extract session ID from path parameters
    const sessionId = event.pathParameters?.id;
    if (!sessionId || sessionId.trim() === "") {
      return response(400, { error: "Session ID is required." });
    }

    // Parse request body
    if (!event.body) {
      return response(400, { error: "Request body is required." });
    }

    let body: unknown;
    try {
      body = JSON.parse(event.body);
    } catch {
      return response(400, { error: "Invalid JSON in request body." });
    }

    const { segmentIndex, expectedText } = body as {
      segmentIndex?: number;
      expectedText?: string;
    };

    // Validate segmentIndex
    if (segmentIndex === undefined || segmentIndex === null) {
      return response(400, { error: "segmentIndex is required." });
    }

    if (
      typeof segmentIndex !== "number" ||
      !Number.isInteger(segmentIndex) ||
      segmentIndex < 0
    ) {
      return response(400, {
        error: "segmentIndex must be a non-negative integer.",
      });
    }

    // Validate expectedText
    if (!expectedText || typeof expectedText !== "string" || expectedText.trim() === "") {
      return response(400, { error: "expectedText is required." });
    }

    // Sanitize expected text
    const sanitizedExpectedText = sanitizeInput(expectedText.trim());

    // Construct S3 key for the recording (could be .webm or .ogg)
    const recordingKey = `recordings/${sessionId}/seg-${segmentIndex}.webm`;

    // Scoring fallback chain: SageMaker (phoneme) → Transcribe Streaming → Transcribe Batch
    let transcription;
    let wordScores;
    let totalScore;
    let maxScore;

    // Try SageMaker phoneme scoring first (best quality, 3-5s warm)
    try {
      const sagemakerResult = await scorePronunciation(
        recordingsBucket, recordingKey, sanitizedExpectedText, "de"
      );
      console.log("[Scoring] SageMaker phoneme scoring succeeded");

      // Map SageMaker result to our response format
      const scoringMethodUsed = "sagemaker";
      const expectedWords = sanitizedExpectedText.split(/\s+/).filter(Boolean);
      wordScores = sagemakerResult.words.map((w, i) => ({
        expected: expectedWords[i] || w.word,
        spoken: w.word,
        score: w.wordScore,
        feedback: w.wordScore >= 0.8 ? "excellent" : w.wordScore >= 0.5 ? "good" : "needs improvement",
        phonemes: w.phonemes,
      }));
      maxScore = expectedWords.reduce((sum, w) => sum + w.length, 0);
      totalScore = wordScores.reduce((sum, ws) => sum + ws.score * ws.expected.length, 0);
      transcription = { transcribedText: sagemakerResult.transcribedText };
    } catch (sagemakerErr) {
      console.warn("[Scoring] SageMaker failed, falling back to Transcribe:", (sagemakerErr as Error).message);

      // Fallback: Transcribe-based scoring
      let scoringMethodUsed = "transcribe-batch";
      try {
        transcription = await transcribeStreaming(recordingsBucket, recordingKey);
        console.log("[Scoring] Streaming transcribe succeeded");
        scoringMethodUsed = "transcribe-stream";
      } catch (streamErr) {
        console.warn("[Scoring] Streaming failed, falling back to batch:", (streamErr as Error).message);
        transcription = await transcribeAudio(recordingsBucket, recordingKey);
      }

      // Confidence-based word scoring (fallback)
      const expectedWords = sanitizedExpectedText.split(/\s+/).filter(Boolean);
      const spokenWords = transcription.words;
      wordScores = expectedWords.map((expected, i) => {
        const spoken = spokenWords[i];
        if (!spoken) return { expected, spoken: "", score: 0, feedback: "word not spoken" };
        const score = spoken.word.toLowerCase().replace(/[.,!?]/g, '') === expected.toLowerCase().replace(/[.,!?]/g, '')
          ? spoken.confidence : 0.2;
        return { expected, spoken: spoken.word, score, feedback: score >= 0.9 ? "excellent" : score >= 0.7 ? "good" : "needs improvement" };
      });
      maxScore = expectedWords.reduce((sum, w) => sum + w.length, 0);
      totalScore = wordScores.reduce((sum, ws) => sum + ws.score * ws.expected.length, 0);
    }

    const segmentScore = { segmentIndex, score: totalScore, maxScore, wordScores };

    // Step 4: Store the segment score (non-blocking — don't fail the response if storage fails)
    try {
      await docClient.send(
        new UpdateCommand({
          TableName: sessionsTable,
          Key: {
            pk: `SESSION#${sessionId}`,
            sk: "META",
          },
          UpdateExpression: "SET #updatedAt = :now, #lastScore = :segScore",
          ExpressionAttributeNames: {
            "#updatedAt": "updatedAt",
            "#lastScore": `score_seg${segmentIndex}`,
          },
          ExpressionAttributeValues: {
            ":segScore": {
              segmentIndex: segmentScore.segmentIndex,
              score: segmentScore.score,
              maxScore: segmentScore.maxScore,
              transcribedText: transcription.transcribedText,
              analyzedAt: new Date().toISOString(),
            },
            ":now": new Date().toISOString(),
          },
        }),
      );
    } catch (storeErr) {
      console.warn("Failed to store score (non-fatal):", storeErr);
    }

    // Return the analysis result
    return response(200, {
      segmentIndex: segmentScore.segmentIndex,
      transcribedText: transcription.transcribedText,
      score: segmentScore.score,
      maxScore: segmentScore.maxScore,
      wordScores: segmentScore.wordScores,
      scoringMethod: scoringMethodUsed,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Error analyzing session recording:", msg);
    if (msg.includes("timed out")) {
      return response(408, { error: "Analysis timed out. Please try a shorter recording." });
    }
    return response(500, { error: "Internal server error" });
  }
};

function response(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders(),
    },
    body: JSON.stringify(body),
  };
}
