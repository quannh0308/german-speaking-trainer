import type { APIGatewayProxyHandler } from "aws-lambda";
import { ScanCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const env = getEnv();
    const tableName = env.SCORES_TABLE_NAME;
    const userId = event.requestContext?.authorizer?.claims?.sub ?? "";

    if (!userId) return response(401, { error: "Unauthorized" });

    // Scan all sessions for this user and aggregate scores per content
    const items: any[] = [];
    let lastKey: any;
    do {
      const result = await docClient.send(new ScanCommand({
        TableName: tableName,
        FilterExpression: "userId = :uid AND sk = :meta",
        ExpressionAttributeValues: { ":uid": userId, ":meta": "META" },
        ...(lastKey && { ExclusiveStartKey: lastKey }),
      }));
      items.push(...(result.Items ?? []));
      lastKey = result.LastEvaluatedKey;
    } while (lastKey);

    // Aggregate best scores per content item
    const progressMap: Record<string, { totalScore: number; maxScore: number; segmentsCompleted: number }> = {};

    for (const session of items) {
      const contentId = session.contentId;
      if (!contentId) continue;

      // Count scored segments
      let sessionScore = 0;
      let sessionMax = 0;
      let segsCompleted = 0;

      for (const [key, val] of Object.entries(session)) {
        if (key.startsWith('score_seg') && val && typeof val === 'object') {
          const seg = val as any;
          sessionScore += Number(seg.score) || 0;
          sessionMax += Number(seg.maxScore) || 0;
          segsCompleted++;
        }
      }

      if (!progressMap[contentId] || sessionScore > progressMap[contentId].totalScore) {
        progressMap[contentId] = { totalScore: Math.round(sessionScore), maxScore: sessionMax, segmentsCompleted: segsCompleted };
      }
    }

    return response(200, { progress: progressMap });
  } catch (err) {
    console.error("Error fetching scores:", err);
    return response(500, { error: "Internal server error" });
  }
};

function response(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type,Authorization" },
    body: JSON.stringify(body),
  };
}
