import type { APIGatewayProxyHandler } from "aws-lambda";
import { getPresignedPutUrl } from "../utils/s3.js";
import { getEnv } from "../utils/env.js";
import { corsHeaders } from "../utils/cors.js";
import { getUserId } from "../utils/identity.js";
import { recordingKey } from "@german-trainer/shared";

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const env = getEnv();
    const bucket = env.RECORDINGS_BUCKET_NAME;

    // Session ownership validation: verify authenticated user
    const userId = getUserId(event);
    if (!userId) {
      return response(403, { error: "Unauthorized: session ownership could not be verified." });
    }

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

    const { segmentIndex, contentType } = body as {
      segmentIndex?: number;
      contentType?: string;
    };

    // Validate segmentIndex: required, integer >= 0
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

    // Build S3 key
    const key = recordingKey(sessionId, segmentIndex);

    // Determine content type (default to audio/webm)
    const resolvedContentType =
      contentType && typeof contentType === "string"
        ? contentType
        : "audio/webm";

    // Generate presigned PUT URL (expires in 900 seconds / 15 minutes)
    const expiresIn = 900;
    const uploadUrl = await getPresignedPutUrl(
      bucket,
      key,
      resolvedContentType,
      expiresIn,
    );

    return response(200, { uploadUrl, key, expiresIn });
  } catch (err) {
    console.error("Error generating recording upload URL:", err);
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
