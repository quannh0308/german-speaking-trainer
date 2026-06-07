import type { APIGatewayProxyHandler } from "aws-lambda";
import { ScanCommand } from "@aws-sdk/lib-dynamodb";
import type { ScanCommandInput } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";

const VALID_TOPICS = ["political", "science", "daily", "travel", "food", "sports", "culture", "technology"] as const;
const VALID_DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;
const DEFAULT_LIMIT = 500;
const MAX_LIMIT = 500;

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const env = getEnv();
    const tableName = env.CONTENT_TABLE_NAME;

    const params = event.queryStringParameters ?? {};
    const { topic, difficulty, limit: limitStr, nextToken } = params;

    if (topic && !VALID_TOPICS.includes(topic as (typeof VALID_TOPICS)[number])) {
      return response(400, { error: `Invalid topic. Must be one of: ${VALID_TOPICS.join(", ")}` });
    }

    if (difficulty && !VALID_DIFFICULTIES.includes(difficulty as (typeof VALID_DIFFICULTIES)[number])) {
      return response(400, { error: `Invalid difficulty. Must be one of: ${VALID_DIFFICULTIES.join(", ")}` });
    }

    let limit = DEFAULT_LIMIT;
    if (limitStr) {
      const parsed = Number(limitStr);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_LIMIT) {
        return response(400, { error: `Invalid limit. Must be an integer between 1 and ${MAX_LIMIT}.` });
      }
      limit = parsed;
    }

    let exclusiveStartKey: Record<string, unknown> | undefined;
    if (nextToken) {
      try {
        exclusiveStartKey = JSON.parse(Buffer.from(nextToken, "base64url").toString("utf-8"));
      } catch {
        return response(400, { error: "Invalid nextToken." });
      }
    }

    // Build filter
    const filterExpressions: string[] = ["sk = :sk"];
    const expressionAttributeValues: Record<string, unknown> = { ":sk": "META" };

    if (topic) {
      filterExpressions.push("topic = :topic");
      expressionAttributeValues[":topic"] = topic;
    }
    if (difficulty) {
      filterExpressions.push("difficulty = :difficulty");
      expressionAttributeValues[":difficulty"] = difficulty;
    }

    // Paginated scan: collect items until we have enough or table exhausted
    const items: Record<string, unknown>[] = [];
    let lastKey = exclusiveStartKey;

    while (items.length < limit) {
      const scanInput: ScanCommandInput = {
        TableName: tableName,
        FilterExpression: filterExpressions.join(" AND "),
        ExpressionAttributeValues: expressionAttributeValues,
      };
      if (lastKey) scanInput.ExclusiveStartKey = lastKey;

      const result = await docClient.send(new ScanCommand(scanInput));
      if (result.Items) items.push(...result.Items);
      lastKey = result.LastEvaluatedKey;
      if (!lastKey) break; // table exhausted
    }

    // Trim to limit and build pagination token
    const trimmed = items.slice(0, limit);
    let responseNextToken: string | undefined;
    if (items.length > limit || lastKey) {
      // Use the last returned item's keys as the pagination cursor
      const lastItem = trimmed[trimmed.length - 1];
      if (lastItem) {
        responseNextToken = Buffer.from(
          JSON.stringify({ pk: lastItem.pk, sk: lastItem.sk }),
        ).toString("base64url");
      }
    }

    return response(200, {
      items: trimmed,
      ...(responseNextToken && { nextToken: responseNextToken }),
    });
  } catch (err) {
    console.error("Error listing content:", err);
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
