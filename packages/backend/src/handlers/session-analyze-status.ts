/**
 * GET /sessions/{id}/analyze/{jobId} — Check Transcribe job status, return result when complete.
 */

import type { APIGatewayProxyHandler } from "aws-lambda";
import {
  TranscribeClient,
  GetTranscriptionJobCommand,
} from "@aws-sdk/client-transcribe";
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { docClient } from "../utils/dynamodb.js";
import { s3Client } from "../utils/s3.js";
import { getEnv } from "../utils/env.js";
import { scoreWithBedrock } from "../services/bedrock-scoring.js";
import { calculateSegmentScore } from "../services/scoring-engine.js";
import { corsHeaders } from "../utils/cors.js";
import { META_SK, analysisJobSk, sessionPk, transcriptKey, type AnalysisJob } from "@german-trainer/shared";

const transcribeClient = new TranscribeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const env = getEnv();
    const sessionsTable = env.SCORES_TABLE_NAME;
    const recordingsBucket = env.RECORDINGS_BUCKET_NAME;

    const sessionId = event.pathParameters?.id;
    const jobId = event.pathParameters?.jobId;

    if (!sessionId || sessionId.trim() === "") {
      return response(400, { error: "Session ID is required." });
    }
    if (!jobId || jobId.trim() === "") {
      return response(400, { error: "Job ID is required." });
    }

    // Fetch job metadata from DynamoDB
    const jobRecord = await docClient.send(
      new GetCommand({
        TableName: sessionsTable,
        Key: { pk: sessionPk(sessionId), sk: analysisJobSk(jobId) },
      }),
    );

    if (!jobRecord.Item) {
      return response(404, { error: "Job not found." });
    }

    const { segmentIndex, expectedText } = jobRecord.Item as AnalysisJob;

    // Check Transcribe job status
    const jobResponse = await transcribeClient.send(
      new GetTranscriptionJobCommand({ TranscriptionJobName: jobId }),
    );

    const job = jobResponse.TranscriptionJob;
    if (!job) {
      return response(404, { error: "Transcription job not found." });
    }

    const status = job.TranscriptionJobStatus;

    if (status === "IN_PROGRESS" || status === "QUEUED") {
      return response(200, { jobId, status: "IN_PROGRESS" });
    }

    if (status === "FAILED") {
      return response(200, { jobId, status: "FAILED", error: job.FailureReason ?? "Unknown" });
    }

    // COMPLETED — fetch transcript and score
    const s3Response = await s3Client.send(
      new GetObjectCommand({ Bucket: recordingsBucket, Key: transcriptKey(jobId) }),
    );

    if (!s3Response.Body) {
      return response(500, { error: "Empty transcript response." });
    }

    const bodyString = await s3Response.Body.transformToString("utf-8");
    const transcriptJson = JSON.parse(bodyString) as {
      results?: {
        transcripts?: Array<{ transcript: string }>;
        items?: Array<{ type: string; alternatives?: Array<{ confidence?: string }> }>;
      };
    };

    const transcripts = transcriptJson.results?.transcripts ?? [];
    const transcribedText = transcripts.map((t) => t.transcript).join(" ").trim();

    // Score with Bedrock
    const bedrockResult = await scoreWithBedrock(transcribedText, expectedText);
    const segmentScore = calculateSegmentScore(segmentIndex, bedrockResult.wordScores, expectedText);

    // Store result in session
    await docClient.send(
      new UpdateCommand({
        TableName: sessionsTable,
        Key: { pk: sessionPk(sessionId), sk: META_SK },
        UpdateExpression: "SET #segments[#idx] = :segScore, #updatedAt = :now",
        ExpressionAttributeNames: {
          "#segments": "segments",
          "#idx": String(segmentIndex),
          "#updatedAt": "updatedAt",
        },
        ExpressionAttributeValues: {
          ":segScore": {
            segmentIndex,
            score: segmentScore.score,
            maxScore: segmentScore.maxScore,
            transcribedText,
            analyzedAt: new Date().toISOString(),
          },
          ":now": new Date().toISOString(),
        },
      }),
    );

    return response(200, {
      jobId,
      status: "COMPLETED",
      segmentIndex,
      transcribedText,
      score: segmentScore.score,
      maxScore: segmentScore.maxScore,
      wordScores: segmentScore.wordScores,
    });
  } catch (err) {
    console.error("Error checking analysis status:", err);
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
