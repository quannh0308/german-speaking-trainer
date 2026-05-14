import type { APIGatewayProxyHandler } from "aws-lambda";
import { ScanCommand } from "@aws-sdk/lib-dynamodb";
import type { ScanCommandInput } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import { corsHeaders } from "../utils/cors.js";

const VALID_TOPICS = ["political", "science", "daily"] as const;
const VALID_DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const env = getEnv();
    const tableName = env.CONTENT_TABLE_NAME;

    const params = event.queryStringParameters ?? {};
    const { topic, difficulty, limit: limitStr, nextToken } = params;

    // Validate topic filter
    if (topic && !VALID_TOPICS.includes(topic as (typeof VALID_TOPICS)[number])) {
      return response(400, {
        error: `Invalid topic. Must be one of: ${VALID_TOPICS.join(", ")}`,
      });
    }

    // Validate difficulty filter
    if (
      difficulty &&
      !VALID_DIFFICULTIES.includes(difficulty as (typeof VALID_DIFFICULTIES)[number])
    ) {
      return response(400, {
        error: `Invalid difficulty. Must be one of: ${VALID_DIFFICULTIES.join(", ")}`,
      });
    }

    // Validate and parse limit
    let limit = DEFAULT_LIMIT;
    if (limitStr) {
      const parsed = Number(limitStr);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_LIMIT) {
        return response(400, {
          error: `Invalid limit. Must be an integer between 1 and ${MAX_LIMIT}.`,
        });
      }
      limit = parsed;
    }

    // Decode pagination token
    let exclusiveStartKey: Record<string, unknown> | undefined;
    if (nextToken) {
      try {
        exclusiveStartKey = JSON.parse(
          Buffer.from(nextToken, "base64url").toString("utf-8"),
        );
      } catch {
        return response(400, { error: "Invalid nextToken." });
      }
    }

    // Build scan with filter expressions
    const filterExpressions: string[] = ["SK = :sk"];
    const expressionAttributeValues: Record<string, unknown> = {
      ":sk": "META",
    };
    const expressionAttributeNames: Record<string, string> = {};

    if (topic) {
      filterExpressions.push("topic = :topic");
      expressionAttributeValues[":topic"] = topic;
    }

    if (difficulty) {
      filterExpressions.push("difficulty = :difficulty");
      expressionAttributeValues[":difficulty"] = difficulty;
    }

    const scanInput: ScanCommandInput = {
      TableName: tableName,
      FilterExpression: filterExpressions.join(" AND "),
      ExpressionAttributeValues: expressionAttributeValues,
      Limit: limit,
    };

    if (Object.keys(expressionAttributeNames).length > 0) {
      scanInput.ExpressionAttributeNames = expressionAttributeNames;
    }

    if (exclusiveStartKey) {
      scanInput.ExclusiveStartKey = exclusiveStartKey;
    }

    const result = await docClient.send(new ScanCommand(scanInput));

    // Encode pagination token for next page
    let responseNextToken: string | undefined;
    if (result.LastEvaluatedKey) {
      responseNextToken = Buffer.from(
        JSON.stringify(result.LastEvaluatedKey),
      ).toString("base64url");
    }

    return response(200, {
      items: result.Items ?? [],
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
