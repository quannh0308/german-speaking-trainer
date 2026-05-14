import type { APIGatewayProxyHandler } from "aws-lambda";
import { GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import { getCurrentISOWeek } from "../services/score-aggregator.js";
import { corsHeaders } from "../utils/cors.js";

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const env = getEnv();
    const tableName = env.SCORES_TABLE_NAME;

    // Extract userId from authorizer claims or default
    const userId =
      event.requestContext?.authorizer?.claims?.sub ?? "default-user";

    // 1. Fetch cumulative summary record
    const cumulativeResult = await docClient.send(
      new GetCommand({
        TableName: tableName,
        Key: {
          PK: `USER#${userId}`,
          SK: "SUMMARY#CUMULATIVE",
        },
      }),
    );

    const cumulative = cumulativeResult.Item
      ? {
          totalScore: cumulativeResult.Item.totalScore ?? 0,
          totalMaxScore: cumulativeResult.Item.totalMaxScore ?? 0,
          contentItemsCompleted:
            cumulativeResult.Item.contentItemsCompleted ?? 0,
        }
      : { totalScore: 0, totalMaxScore: 0, contentItemsCompleted: 0 };

    // 2. Fetch current week's summary record
    const yearWeek = getCurrentISOWeek();
    const weeklyResult = await docClient.send(
      new GetCommand({
        TableName: tableName,
        Key: {
          PK: `USER#${userId}`,
          SK: `SUMMARY#WEEKLY#${yearWeek}`,
        },
      }),
    );

    const weekly = weeklyResult.Item
      ? {
          yearWeek,
          weeklyScore: weeklyResult.Item.weeklyScore ?? 0,
          sessionsCompleted: weeklyResult.Item.sessionsCompleted ?? 0,
        }
      : { yearWeek, weeklyScore: 0, sessionsCompleted: 0 };

    // 3. Query recent per-content scores (last 10)
    const limit =
      Number(event.queryStringParameters?.limit) || 10;

    const recentScoresResult = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ExpressionAttributeValues: {
          ":pk": `USER#${userId}`,
          ":skPrefix": "SCORE#CONTENT#",
        },
        ScanIndexForward: false,
        Limit: limit,
      }),
    );

    const recentScores = (recentScoresResult.Items ?? []).map((item) => ({
      contentId: extractContentId(item.SK as string),
      sessionId: extractSessionId(item.SK as string),
      totalScore: item.totalScore,
      maxScore: item.maxScore,
      completedAt: item.completedAt,
    }));

    return response(200, {
      cumulative,
      weekly,
      recentScores,
    });
  } catch (err) {
    console.error("Error fetching score summary:", err);
    return response(500, { error: "Internal server error" });
  }
};

/**
 * Extracts contentId from SK format: SCORE#CONTENT#{contentId}#SESSION#{sessionId}
 */
function extractContentId(sk: string): string {
  const parts = sk.split("#");
  // SK = SCORE#CONTENT#{contentId}#SESSION#{sessionId}
  // parts = ["SCORE", "CONTENT", contentId, "SESSION", sessionId]
  return parts[2] ?? "";
}

/**
 * Extracts sessionId from SK format: SCORE#CONTENT#{contentId}#SESSION#{sessionId}
 */
function extractSessionId(sk: string): string {
  const parts = sk.split("#");
  return parts[4] ?? "";
}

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
