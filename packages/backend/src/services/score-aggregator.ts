/**
 * Score Aggregator — stores session scores and atomically updates
 * cumulative and weekly score summaries in DynamoDB.
 */

import { PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import {
  CUMULATIVE_SUMMARY_SK,
  sessionScoreSk,
  userPk,
  weeklySummarySk,
  type SegmentScore,
} from "@german-trainer/shared";

/**
 * Returns the current ISO 8601 week string, e.g. "2024-W03".
 * Uses the ISO week-numbering year where weeks start on Monday
 * and the first week contains the year's first Thursday.
 */
export function getCurrentISOWeek(date: Date = new Date()): string {
  // Copy date to avoid mutation
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));

  // Set to nearest Thursday: current date + 4 - current day number (Monday=1, Sunday=7)
  const dayNum = d.getUTCDay() || 7; // Convert Sunday (0) to 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);

  // Get first day of the year
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));

  // Calculate full weeks to nearest Thursday
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);

  // ISO week-numbering year (may differ from calendar year at year boundaries)
  const isoYear = d.getUTCFullYear();

  return `${isoYear}-W${String(weekNo).padStart(2, "0")}`;
}

/**
 * Aggregates a session's score by:
 * 1. Storing the session score record (per-item score with segment breakdown)
 * 2. Atomically updating the cumulative score summary
 * 3. Atomically updating the weekly score summary
 *
 * Uses DynamoDB atomic UpdateCommand with ADD/SET expressions for safe
 * concurrent updates to summary records.
 */
export async function aggregateSessionScore(
  userId: string,
  contentId: string,
  sessionId: string,
  segmentScores: SegmentScore[],
): Promise<{ totalScore: number; maxScore: number }> {
  const env = getEnv();
  const tableName = env.SCORES_TABLE_NAME;

  // Calculate totals for this session
  const totalScore = segmentScores.reduce((sum, seg) => sum + seg.score, 0);
  const maxScore = segmentScores.reduce((sum, seg) => sum + seg.maxScore, 0);
  const completedAt = new Date().toISOString();

  // 1. Store the session score record
  await docClient.send(
    new PutCommand({
      TableName: tableName,
      Item: {
        PK: userPk(userId),
        SK: sessionScoreSk(contentId, sessionId),
        segmentScores: segmentScores.map(({ segmentIndex, score, maxScore: ms }) => ({
          segmentIndex,
          score,
          maxScore: ms,
        })),
        totalScore,
        maxScore,
        completedAt,
      },
    }),
  );

  // 2. Atomically update cumulative score summary
  await docClient.send(
    new UpdateCommand({
      TableName: tableName,
      Key: {
        PK: userPk(userId),
        SK: CUMULATIVE_SUMMARY_SK,
      },
      UpdateExpression:
        "ADD totalScore :ts, totalMaxScore :ms, contentItemsCompleted :one",
      ExpressionAttributeValues: {
        ":ts": totalScore,
        ":ms": maxScore,
        ":one": 1,
      },
    }),
  );

  // 3. Atomically update weekly score summary
  const yearWeek = getCurrentISOWeek();
  await docClient.send(
    new UpdateCommand({
      TableName: tableName,
      Key: {
        PK: userPk(userId),
        SK: weeklySummarySk(yearWeek),
      },
      UpdateExpression: "ADD weeklyScore :ws, sessionsCompleted :one",
      ExpressionAttributeValues: {
        ":ws": totalScore,
        ":one": 1,
      },
    }),
  );

  return { totalScore, maxScore };
}
