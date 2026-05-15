import type { APIGatewayProxyHandler } from "aws-lambda";
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import { transcribeAudio } from "../services/transcribe.js";
import { scoreWithBedrock } from "../services/bedrock-scoring.js";
import { calculateSegmentScore } from "../services/scoring-engine.js";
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

    // Sanitize user input before passing to Bedrock
    const sanitizedExpectedText = sanitizeInput(expectedText.trim());

    // Construct S3 key for the recording
    const recordingKey = `recordings/${sessionId}/seg-${segmentIndex}.webm`;

    // Step 1: Transcribe the audio recording
    const transcription = await transcribeAudio(recordingsBucket, recordingKey);

    // Step 2: Score with Bedrock (compare transcription vs expected text)
    const bedrockResult = await scoreWithBedrock(
      transcription.transcribedText,
      sanitizedExpectedText,
    );

    // Step 3: Calculate the normalized segment score
    const segmentScore = calculateSegmentScore(
      segmentIndex,
      bedrockResult.wordScores,
      sanitizedExpectedText,
    );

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
    });
  } catch (err) {
    console.error("Error analyzing session recording:", err);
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
