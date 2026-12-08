/**
 * POST /sessions/{id}/analyze — Starts async Transcribe job, returns 202 with jobId.
 */

import type { APIGatewayProxyHandler } from "aws-lambda";
import {
  TranscribeClient,
  StartTranscriptionJobCommand,
} from "@aws-sdk/client-transcribe";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import { corsHeaders } from "../utils/cors.js";
import { sanitizeInput } from "../utils/sanitize.js";
import { analysisJobSk, recordingKey, sessionPk, transcriptKey } from "@german-trainer/shared";

const transcribeClient = new TranscribeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const env = getEnv();
    const sessionsTable = env.SCORES_TABLE_NAME;
    const recordingsBucket = env.RECORDINGS_BUCKET_NAME;

    const sessionId = event.pathParameters?.id;
    if (!sessionId || sessionId.trim() === "") {
      return response(400, { error: "Session ID is required." });
    }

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

    if (segmentIndex === undefined || segmentIndex === null) {
      return response(400, { error: "segmentIndex is required." });
    }
    if (typeof segmentIndex !== "number" || !Number.isInteger(segmentIndex) || segmentIndex < 0) {
      return response(400, { error: "segmentIndex must be a non-negative integer." });
    }
    if (!expectedText || typeof expectedText !== "string" || expectedText.trim() === "") {
      return response(400, { error: "expectedText is required." });
    }

    const sanitizedExpectedText = sanitizeInput(expectedText.trim());
    const mediaUri = `s3://${recordingsBucket}/${recordingKey(sessionId, segmentIndex)}`;
    const jobName = `german-trainer-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

    // Start Transcribe job
    await transcribeClient.send(
      new StartTranscriptionJobCommand({
        TranscriptionJobName: jobName,
        LanguageCode: "de-DE",
        MediaFormat: "webm",
        Media: { MediaFileUri: mediaUri },
        OutputBucketName: recordingsBucket,
        OutputKey: transcriptKey(jobName),
      }),
    );

    // Store job metadata in DynamoDB for status lookup
    await docClient.send(
      new PutCommand({
        TableName: sessionsTable,
        Item: {
          pk: sessionPk(sessionId),
          sk: analysisJobSk(jobName),
          jobName,
          sessionId,
          segmentIndex,
          expectedText: sanitizedExpectedText,
          status: "IN_PROGRESS",
          createdAt: new Date().toISOString(),
        },
      }),
    );

    return response(202, { jobId: jobName, status: "IN_PROGRESS" });
  } catch (err) {
    console.error("Error starting analysis:", err);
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
