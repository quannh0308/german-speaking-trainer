/**
 * POST /exercises/{id}/submit — Submit exercise answers.
 *
 * Validates submitted answers against the stored exercise set,
 * calculates correct/incorrect counts, stores results in DynamoDB,
 * and returns a summary to the frontend.
 */

import type { APIGatewayProxyHandler } from "aws-lambda";
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import { corsHeaders } from "../utils/cors.js";

/** A single submitted answer from the frontend. */
interface SubmittedAnswer {
  exerciseIndex: number;
  answer: string;
}

/** Result for a single exercise after grading. */
interface ExerciseResult {
  exerciseIndex: number;
  submittedAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
}

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    // Extract exercise ID from path parameters
    const exerciseId = event.pathParameters?.id;
    if (!exerciseId) {
      return response(400, { error: "Exercise ID is required." });
    }

    // Parse request body
    if (!event.body) {
      return response(400, { error: "Request body is required." });
    }

    let body: unknown;
    try {
      body = JSON.parse(event.body);
    } catch {
      return response(400, { error: "Invalid JSON in request body." });
    }

    if (typeof body !== "object" || body === null) {
      return response(400, { error: "Request body must be a JSON object." });
    }

    const { answers } = body as Record<string, unknown>;

    // Validate answers field
    if (!Array.isArray(answers) || answers.length === 0) {
      return response(400, {
        error: "Field 'answers' is required and must be a non-empty array.",
      });
    }

    // Validate each answer object
    for (const ans of answers) {
      if (typeof ans !== "object" || ans === null) {
        return response(400, {
          error: "Each answer must be an object with exerciseIndex and answer.",
        });
      }
      const { exerciseIndex, answer } = ans as Record<string, unknown>;
      if (typeof exerciseIndex !== "number" || typeof answer !== "string") {
        return response(400, {
          error:
            "Each answer must have a numeric exerciseIndex and a string answer.",
        });
      }
    }

    const submittedAnswers = answers as SubmittedAnswer[];

    // Fetch the exercise set from DynamoDB
    const env = getEnv();
    const getResult = await docClient.send(
      new GetCommand({
        TableName: env.EXERCISES_TABLE_NAME,
        Key: {
          PK: `EXERCISE#${exerciseId}`,
          SK: "META",
        },
      }),
    );

    if (!getResult.Item) {
      return response(404, { error: "Exercise set not found." });
    }

    const exerciseSet = getResult.Item;
    const exercises = exerciseSet.exercises as Array<{
      correctAnswer: string;
    }>;

    // Grade each submitted answer
    const results: ExerciseResult[] = submittedAnswers.map((submitted) => {
      const exercise = exercises[submitted.exerciseIndex];
      const correctAnswer = exercise?.correctAnswer ?? "";
      const isCorrect =
        submitted.answer.trim().toLowerCase() ===
        correctAnswer.trim().toLowerCase();

      return {
        exerciseIndex: submitted.exerciseIndex,
        submittedAnswer: submitted.answer,
        correctAnswer,
        isCorrect,
      };
    });

    const correct = results.filter((r) => r.isCorrect).length;
    const incorrect = results.filter((r) => !r.isCorrect).length;
    const totalQuestions = exercises.length;

    // Store results in DynamoDB (update the exercise record)
    await docClient.send(
      new UpdateCommand({
        TableName: env.EXERCISES_TABLE_NAME,
        Key: {
          PK: `EXERCISE#${exerciseId}`,
          SK: "META",
        },
        UpdateExpression:
          "SET #results = :results, #correct = :correct, #incorrect = :incorrect, #submittedAt = :submittedAt",
        ExpressionAttributeNames: {
          "#results": "results",
          "#correct": "correct",
          "#incorrect": "incorrect",
          "#submittedAt": "submittedAt",
        },
        ExpressionAttributeValues: {
          ":results": results,
          ":correct": correct,
          ":incorrect": incorrect,
          ":submittedAt": new Date().toISOString(),
        },
      }),
    );

    return response(200, {
      exerciseId,
      totalQuestions,
      correct,
      incorrect,
      results,
    });
  } catch (err) {
    console.error("Error in exercises-submit handler:", err);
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
