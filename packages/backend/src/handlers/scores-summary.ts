import type { APIGatewayProxyHandler } from "aws-lambda";
import { ScanCommand, BatchGetCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import { getUserId } from "../utils/identity.js";
import {
  META_SK,
  SEGMENT_SCORE_ATTRIBUTE_PREFIX,
  contentIdFromPk,
  contentPk,
  type ContentProgress,
  type RecentScore,
} from "@german-trainer/shared";

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const env = getEnv();
    const tableName = env.SCORES_TABLE_NAME;
    const userId = getUserId(event);

    if (!userId) return response(401, { error: "Unauthorized" });

    // Scan all sessions for this user
    const items: any[] = [];
    let lastKey: any;
    do {
      const result = await docClient.send(new ScanCommand({
        TableName: tableName,
        FilterExpression: "userId = :uid AND sk = :meta",
        ExpressionAttributeValues: { ":uid": userId, ":meta": META_SK },
        ...(lastKey && { ExclusiveStartKey: lastKey }),
      }));
      items.push(...(result.Items ?? []));
      lastKey = result.LastEvaluatedKey;
    } while (lastKey);

    // Aggregate scores
    let totalScore = 0;
    let totalMaxScore = 0;
    const contentIds = new Set<string>();
    const recentScores: RecentScore[] = [];
    let thisWeekScore = 0;
    let thisWeekSessions = 0;
    const progressMap: Record<string, ContentProgress> = {};

    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);

    for (const session of items) {
      const contentId = session.contentId;
      if (!contentId) continue;
      contentIds.add(contentId);

      let sessionScore = 0;
      let sessionMax = 0;
      let segCount = 0;

      for (const [key, val] of Object.entries(session)) {
        if (key.startsWith(SEGMENT_SCORE_ATTRIBUTE_PREFIX) && val && typeof val === 'object') {
          const seg = val as any;
          sessionScore += Number(seg.score) || 0;
          sessionMax += Number(seg.maxScore) || 0;
          segCount++;
        }
      }

      totalScore += sessionScore;
      totalMaxScore += sessionMax;

      // Track best session per content for progress display
      if (!progressMap[contentId] || sessionScore > progressMap[contentId].totalScore) {
        progressMap[contentId] = { totalScore: Math.round(sessionScore), maxScore: sessionMax, segmentsCompleted: segCount };
      }

      const completedAt = session.completedAt || session.createdAt || '';
      if (completedAt && new Date(completedAt) >= startOfWeek) {
        thisWeekScore += sessionScore;
        thisWeekSessions++;
      }

      recentScores.push({
        contentId,
        sessionId: session.pk || '',
        totalScore: Math.round(sessionScore),
        maxScore: sessionMax,
        completedAt,
      });
    }

    // Sort recent scores by date descending, take top 10
    recentScores.sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));

    // Look up content titles
    const uniqueContentIds = [...contentIds];
    if (uniqueContentIds.length > 0) {
      const contentTable = env.CONTENT_TABLE_NAME;
      // BatchGet in chunks of 25
      for (let i = 0; i < uniqueContentIds.length; i += 25) {
        const batch = uniqueContentIds.slice(i, i + 25);
        try {
          const result = await docClient.send(new BatchGetCommand({
            RequestItems: {
              [contentTable]: {
                Keys: batch.map(id => ({ pk: contentPk(id), sk: META_SK })),
                ProjectionExpression: 'pk, title',
              },
            },
          }));
          const items = result.Responses?.[contentTable] || [];
          for (const item of items) {
            const id = contentIdFromPk(item.pk as string);
            for (const score of recentScores) {
              if (score.contentId === id) score.title = item.title;
            }
          }
        } catch { /* titles are optional, continue without them */ }
      }
    }

    const yearWeek = `${now.getFullYear()}-W${String(Math.ceil((now.getTime() - new Date(now.getFullYear(), 0, 1).getTime()) / 604800000)).padStart(2, '0')}`;

    return response(200, {
      cumulative: {
        totalScore: Math.round(totalScore),
        totalMaxScore: Math.round(totalMaxScore),
        contentItemsCompleted: contentIds.size,
      },
      weekly: {
        yearWeek,
        weeklyScore: Math.round(thisWeekScore),
        sessionsCompleted: thisWeekSessions,
      },
      recentScores: recentScores.slice(0, 10),
      progress: progressMap,
    });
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
