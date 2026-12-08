import type { APIGatewayProxyHandler } from "aws-lambda";
import { ScanCommand } from "@aws-sdk/lib-dynamodb";
import type { ScanCommandInput } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import { getPresignedGetUrl } from "../utils/s3.js";
import {
  applyContentQuery,
  CONTENT_PK_PREFIX,
  filtersFromQuery,
  META_SK,
  validateFilters,
  type ContentItem,
} from "@german-trainer/shared";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 500;
const CACHE_TTL_MS = 5 * 60_000;
const SCAN_SEGMENTS = 4;

let cache: { at: number; items: ContentItem[] } | undefined;

export function resetContentCache(): void {
  cache = undefined;
}

// The table also holds VOCAB#, DIALOG#, EXAM# and GRAMMAR# META rows; the
// browser lists speaking content only. The catalogue is small (hundreds of
// rows) and mostly static, so one full scan, split into parallel segments and
// cached for 5 minutes per Lambda instance, serves every filter combination
// and the facet counts.
async function scanCatalogue(tableName: string): Promise<ContentItem[]> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.items;
  const parts = await Promise.all(
    Array.from({ length: SCAN_SEGMENTS }, (_, segment) => scanSegment(tableName, segment)),
  );
  const items = parts.flat();
  cache = { at: Date.now(), items };
  return items;
}

async function scanSegment(tableName: string, segment: number): Promise<ContentItem[]> {
  const items: ContentItem[] = [];
  let lastKey: Record<string, unknown> | undefined;
  do {
    const scanInput: ScanCommandInput = {
      TableName: tableName,
      Segment: segment,
      TotalSegments: SCAN_SEGMENTS,
      FilterExpression: "sk = :sk AND begins_with(pk, :pk)",
      ExpressionAttributeValues: { ":sk": META_SK, ":pk": CONTENT_PK_PREFIX },
    };
    if (lastKey) scanInput.ExclusiveStartKey = lastKey;
    const result = await docClient.send(new ScanCommand(scanInput));
    if (result.Items) items.push(...(result.Items as ContentItem[]));
    lastKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
  } while (lastKey);
  return items;
}

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const env = getEnv();
    const params = event.queryStringParameters ?? {};
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined) query.set(k, v);
    const filters = filtersFromQuery(query);

    let pageSize = DEFAULT_PAGE_SIZE;
    if (params.pageSize !== undefined) {
      const parsed = Number(params.pageSize);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_PAGE_SIZE) {
        return response(400, { error: `Invalid pageSize. Must be an integer between 1 and ${MAX_PAGE_SIZE}.` });
      }
      pageSize = parsed;
    }

    let page = 1;
    if (params.page !== undefined) {
      const parsed = Number(params.page);
      if (!Number.isInteger(parsed) || parsed < 1) {
        return response(400, { error: "Invalid page. Must be a positive integer." });
      }
      page = parsed;
    }

    if (params.groupSeries !== undefined && !["true", "false"].includes(params.groupSeries)) {
      return response(400, { error: "Invalid groupSeries. Must be one of: true, false" });
    }

    // Validate against the fixed lists first so a bad request never costs a scan.
    const staticError = validateFilters({ ...filters, topics: undefined });
    if (staticError) return response(400, { error: staticError });

    const all = await scanCatalogue(env.CONTENT_TABLE_NAME);
    const topicError = validateFilters({ topics: filters.topics }, all.map((i) => i.topic));
    if (topicError) return response(400, { error: topicError });

    const { items: matching, total, facets } = applyContentQuery(all, filters);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;
    const mediaBucket = env.MEDIA_BUCKET_NAME;
    const items = await Promise.all(
      matching.slice(start, start + pageSize).map(async (item) =>
        item.coverImageUrl
          ? { ...item, coverImageUrl: await getPresignedGetUrl(mediaBucket, item.coverImageUrl) }
          : item,
      ),
    );

    return response(200, { items, total, page, pageSize, totalPages, facets });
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
