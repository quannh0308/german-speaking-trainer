/**
 * GET /exercises/{id} — Fetch an exercise set with questions.
 *
 * Retrieves the exercise set from DynamoDB by ID and returns
 * the exercise data including questions and results (if submitted).
 */

import type { APIGatewayProxyHandler } from "aws-lambda";
import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import { corsHeaders } from "../utils/cors.js";
import { META_SK, exercisePk } from "@german-trainer/shared";

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const exerciseId = event.pathParameters?.id;
    if (!exerciseId) {
      return response(400, { error: "Missing exercise ID in path parameters." });
    }

    const env = getEnv();

    const result = await docClient.send(
      new GetCommand({
        TableName: env.EXERCISES_TABLE_NAME,
        Key: {
          pk: exercisePk(exerciseId),
          sk: META_SK,
        },
      }),
    );

    if (!result.Item) {
      return response(404, { error: "Exercise set not found." });
    }

    const item = result.Item;

    return response(200, {
      exerciseId: item.exerciseId,
      sessionId: item.sessionId,
      exercises: item.exercises,
      results: item.results ?? null,
      createdAt: item.createdAt,
    });
  } catch (err) {
    console.error("Error fetching exercise set:", err);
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
