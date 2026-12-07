import type { APIGatewayProxyHandler } from "aws-lambda";
import { ScanCommand } from "@aws-sdk/lib-dynamodb";
import type { ScanCommandInput } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import { getPresignedGetUrl } from "../utils/s3.js";

const VALID_TOPICS = ["political", "science", "daily", "travel", "food", "sports", "culture", "technology"] as const;
const VALID_DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 500;

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const env = getEnv();
    const tableName = env.CONTENT_TABLE_NAME;

    const params = event.queryStringParameters ?? {};
    const { topic, difficulty, page: pageStr, pageSize: pageSizeStr } = params;

    if (topic && !VALID_TOPICS.includes(topic as (typeof VALID_TOPICS)[number])) {
      return response(400, { error: `Invalid topic. Must be one of: ${VALID_TOPICS.join(", ")}` });
    }

    if (difficulty && !VALID_DIFFICULTIES.includes(difficulty as (typeof VALID_DIFFICULTIES)[number])) {
      return response(400, { error: `Invalid difficulty. Must be one of: ${VALID_DIFFICULTIES.join(", ")}` });
    }

    let pageSize = DEFAULT_PAGE_SIZE;
    if (pageSizeStr) {
      const parsed = Number(pageSizeStr);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_PAGE_SIZE) {
        return response(400, { error: `Invalid pageSize. Must be an integer between 1 and ${MAX_PAGE_SIZE}.` });
      }
      pageSize = parsed;
    }

    let page = 1;
    if (pageStr) {
      const parsed = Number(pageStr);
      if (!Number.isInteger(parsed) || parsed < 1) {
        return response(400, { error: "Invalid page. Must be a positive integer." });
      }
      page = parsed;
    }

    // Build filter
    // The table also holds VOCAB#, DIALOG#, EXAM# and GRAMMAR# META rows; the
    // browser lists speaking content only.
    const filterExpressions: string[] = ["sk = :sk", "begins_with(pk, :pk)"];
    const expressionAttributeValues: Record<string, unknown> = { ":sk": "META", ":pk": "CONTENT#" };

    if (topic) {
      filterExpressions.push("topic = :topic");
      expressionAttributeValues[":topic"] = topic;
    }
    if (difficulty) {
      filterExpressions.push("difficulty = :difficulty");
      expressionAttributeValues[":difficulty"] = difficulty;
    }

    // Scan the full (filtered) set. The frontend pages client-side-style via
    // page/pageSize, and the dashboard needs an accurate total + totalPages, so
    // we materialise the matching set then slice the requested page out of it.
    // Content is a small, mostly-static catalogue (low thousands), so a full
    // scan per request is acceptable and far simpler than maintaining cursors
    // across stateless page jumps.
    const all: Record<string, unknown>[] = [];
    let lastKey: Record<string, unknown> | undefined;
    do {
      const scanInput: ScanCommandInput = {
        TableName: tableName,
        FilterExpression: filterExpressions.join(" AND "),
        ExpressionAttributeValues: expressionAttributeValues,
      };
      if (lastKey) scanInput.ExclusiveStartKey = lastKey;

      const result = await docClient.send(new ScanCommand(scanInput));
      if (result.Items) all.push(...result.Items);
      lastKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (lastKey);

    // Stable ordering so page boundaries are deterministic across requests.
    all.sort((a, b) => String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")));

    const total = all.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;
    const mediaBucket = env.MEDIA_BUCKET_NAME;
    const items = await Promise.all(
      all.slice(start, start + pageSize).map(async (item) =>
        item.coverImageUrl
          ? { ...item, coverImageUrl: await getPresignedGetUrl(mediaBucket, item.coverImageUrl as string) }
          : item,
      ),
    );

    return response(200, { items, total, page, pageSize, totalPages });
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
