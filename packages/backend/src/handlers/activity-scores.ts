import type { APIGatewayProxyHandler } from "aws-lambda";
import { PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import { corsHeaders } from "../utils/cors.js";

type ActivityType = "speaking" | "vocabulary" | "grammar" | "conversation" | "exam" | "writing";

const VALID_TYPES: ActivityType[] = ["speaking", "vocabulary", "grammar", "conversation", "exam", "writing"];

function res(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json", ...corsHeaders() },
    body: JSON.stringify(body),
  };
}

async function handlePost(event: any) {
  const env = getEnv();
  const userId = event.requestContext?.authorizer?.claims?.sub;
  if (!userId) return res(401, { error: "Unauthorized" });

  const body = JSON.parse(event.body || "{}");
  const { type, score, maxScore, details, contentId } = body;

  if (!type || !VALID_TYPES.includes(type)) {
    return res(400, { error: `Invalid type. Must be one of: ${VALID_TYPES.join(", ")}` });
  }
  if (typeof score !== "number" || score < 0 || score > 100) {
    return res(400, { error: "score must be 0-100" });
  }
  if (typeof maxScore !== "number" || maxScore <= 0) {
    return res(400, { error: "maxScore must be positive" });
  }

  const timestamp = new Date().toISOString();
  const tableName = env.SCORES_TABLE_NAME;
  const pk = `USER#${userId}`;

  // Save activity record
  await docClient.send(new PutCommand({
    TableName: tableName,
    Item: {
      pk,
      sk: `ACTIVITY#${type}#${timestamp}`,
      type,
      score,
      maxScore,
      details: details || {},
      completedAt: timestamp,
      ...(contentId && { contentId }),
    },
  }));

  // Update summary record (atomic update)
  try {
    await docClient.send(new UpdateCommand({
      TableName: tableName,
      Key: { pk, sk: `SUMMARY#${type}` },
      UpdateExpression:
        "SET #type = :type, lastActivityAt = :now, " +
        "totalSessions = if_not_exists(totalSessions, :zero) + :one, " +
        "bestScore = :score",
      ConditionExpression: "attribute_not_exists(bestScore) OR bestScore < :score",
      ExpressionAttributeNames: { "#type": "type" },
      ExpressionAttributeValues: {
        ":type": type,
        ":now": timestamp,
        ":zero": 0,
        ":one": 1,
        ":score": score,
      },
    }));
  } catch {
    // bestScore wasn't beaten — update without bestScore
    await docClient.send(new UpdateCommand({
      TableName: tableName,
      Key: { pk, sk: `SUMMARY#${type}` },
      UpdateExpression:
        "SET #type = :type, lastActivityAt = :now, " +
        "totalSessions = if_not_exists(totalSessions, :zero) + :one",
      ExpressionAttributeNames: { "#type": "type" },
      ExpressionAttributeValues: {
        ":type": type,
        ":now": timestamp,
        ":zero": 0,
        ":one": 1,
      },
    }));
  }

  // Recalculate average from summary
  const summaryResult = await docClient.send(new QueryCommand({
    TableName: tableName,
    KeyConditionExpression: "pk = :pk AND sk = :sk",
    ExpressionAttributeValues: { ":pk": pk, ":sk": `SUMMARY#${type}` },
  }));
  const summary = summaryResult.Items?.[0];
  if (summary) {
    const totalSessions = summary.totalSessions || 1;
    const oldAvg = summary.averageScore || 0;
    // Running average: newAvg = oldAvg + (score - oldAvg) / totalSessions
    const newAvg = Math.round((oldAvg * (totalSessions - 1) + score) / totalSessions);
    const bestScore = Math.max(summary.bestScore || 0, score);

    await docClient.send(new UpdateCommand({
      TableName: tableName,
      Key: { pk, sk: `SUMMARY#${type}` },
      UpdateExpression: "SET averageScore = :avg, bestScore = :best",
      ExpressionAttributeValues: { ":avg": newAvg, ":best": bestScore },
    }));
  }

  return res(200, { success: true, timestamp });
}

async function handleGet(event: any) {
  const env = getEnv();
  const userId = event.requestContext?.authorizer?.claims?.sub;
  if (!userId) return res(401, { error: "Unauthorized" });

  const params = event.queryStringParameters || {};
  const type = params.type || "all";
  const tableName = env.SCORES_TABLE_NAME;
  const pk = `USER#${userId}`;

  if (type === "all") {
    // Get all summary records
    const result = await docClient.send(new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: "pk = :pk AND begins_with(sk, :prefix)",
      ExpressionAttributeValues: { ":pk": pk, ":prefix": "SUMMARY#" },
    }));
    return res(200, { summaries: result.Items || [] });
  }

  if (!VALID_TYPES.includes(type as ActivityType)) {
    return res(400, { error: `Invalid type. Must be 'all' or one of: ${VALID_TYPES.join(", ")}` });
  }

  // Get summary + recent activities for specific type
  const [summaryResult, activitiesResult] = await Promise.all([
    docClient.send(new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: "pk = :pk AND sk = :sk",
      ExpressionAttributeValues: { ":pk": pk, ":sk": `SUMMARY#${type}` },
    })),
    docClient.send(new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: "pk = :pk AND begins_with(sk, :prefix)",
      ExpressionAttributeValues: { ":pk": pk, ":prefix": `ACTIVITY#${type}#` },
      ScanIndexForward: false,
      Limit: 20,
    })),
  ]);

  return res(200, {
    summary: summaryResult.Items?.[0] || null,
    recent: activitiesResult.Items || [],
  });
}

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    if (event.httpMethod === "OPTIONS") {
      return res(200, {});
    }
    if (event.httpMethod === "POST") {
      return handlePost(event);
    }
    return handleGet(event);
  } catch (err) {
    console.error("Activity scores error:", err);
    return res(500, { error: "Internal server error" });
  }
};
