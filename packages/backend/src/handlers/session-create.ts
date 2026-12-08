import type { APIGatewayProxyHandler } from "aws-lambda";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "node:crypto";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import { corsHeaders } from "../utils/cors.js";
import { getUserId } from "../utils/identity.js";
import { META_SK, sessionPk, type SessionRecord } from "@german-trainer/shared";

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const env = getEnv();
    const tableName = env.SCORES_TABLE_NAME;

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

    const { contentId } = body as { contentId?: string };
    if (!contentId || typeof contentId !== "string" || contentId.trim() === "") {
      return response(400, { error: "contentId is required." });
    }

    // Stable identity: prefers Cognito username, falls back to sub/body/default
    const userId =
      getUserId(event) || (body as { userId?: string }).userId || "default-user";

    const sessionId = randomUUID();
    const createdAt = new Date().toISOString();

    const sessionRecord: SessionRecord & { pk: string; sk: string } = {
      pk: sessionPk(sessionId),
      sk: META_SK,
      sessionId,
      userId,
      contentId: contentId.trim(),
      status: "active",
      createdAt,
      segments: [],
    };

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: sessionRecord,
      }),
    );

    return response(201, {
      id: sessionId,
      contentId: contentId.trim(),
      status: "active",
      createdAt,
    });
  } catch (err) {
    console.error("Error creating session:", err);
    return response(500, { error: "Internal server error" });
  }
};

function response(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
    },
    body: JSON.stringify(body),
  };
}
