import type { APIGatewayProxyHandler } from "aws-lambda";
import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import { corsHeaders } from "../utils/cors.js";
import { getUserId } from "../utils/identity.js";
import { contentScoresSkPrefix, sessionIdFromScoreSk, userPk, type ContentSession } from "@german-trainer/shared";

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const contentId = event.pathParameters?.contentId;

    if (!contentId) {
      return response(400, { error: "Missing contentId path parameter" });
    }

    const env = getEnv();
    const tableName = env.SCORES_TABLE_NAME;

    // Stable identity: prefers Cognito username, falls back to sub/default
    const userId = getUserId(event);

    // Query all score records for this user + content combination
    const result = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ExpressionAttributeValues: {
          ":pk": userPk(userId),
          ":skPrefix": contentScoresSkPrefix(contentId),
        },
        ScanIndexForward: false,
      }),
    );

    const sessions: ContentSession[] = (result.Items ?? []).map((item) => ({
      sessionId: sessionIdFromScoreSk(item.SK as string),
      totalScore: item.totalScore,
      maxScore: item.maxScore,
      segmentScores: item.segmentScores ?? [],
      completedAt: item.completedAt,
    }));

    return response(200, { contentId, sessions });
  } catch (err) {
    console.error("Error fetching content scores:", err);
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
