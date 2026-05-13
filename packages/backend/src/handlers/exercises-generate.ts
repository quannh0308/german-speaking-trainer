/**
 * POST /exercises/generate — Generate exercises for a completed session.
 *
 * Invokes Bedrock (Claude) to generate vocabulary matching, fill-in-the-blank,
 * and listening comprehension exercises from session vocabulary. Stores the
 * exercise set in DynamoDB and returns it to the frontend.
 */

import type { APIGatewayProxyHandler } from "aws-lambda";
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "node:crypto";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";

const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

const MODEL_ID = "anthropic.claude-3-haiku-20240307-v1:0";

/** A single vocabulary item from the session. */
interface VocabularyItem {
  german: string;
  english?: string;
}

/** Exercise types returned by Bedrock. */
interface VocabularyExercise {
  type: "vocabulary";
  question: string;
  germanWord: string;
  options: string[];
  correctAnswer: string;
}

interface FillBlankExercise {
  type: "fill-blank";
  sentence: string;
  blank: string;
  options: string[];
  correctAnswer: string;
}

interface ListeningExercise {
  type: "listening";
  germanWord: string;
  options: string[];
  correctAnswer: string;
}

type Exercise = VocabularyExercise | FillBlankExercise | ListeningExercise;

/**
 * Build the exercise generation prompt for Bedrock.
 */
function buildExercisePrompt(vocabulary: VocabularyItem[]): string {
  const vocabList = vocabulary
    .map((v) => (v.english ? `${v.german} (${v.english})` : v.german))
    .join(", ");

  return `You are a German language exercise generator. Given the following vocabulary from a speaking session, generate a set of exercises.

Vocabulary: ${vocabList}

Generate exactly:
- 3 vocabulary matching exercises (match German word to English translation)
- 3 fill-in-the-blank exercises (complete a German sentence with the correct word)
- 2 listening comprehension exercises (identify the correct German word from options)

Return ONLY valid JSON in this exact format:
{
  "exercises": [
    {
      "type": "vocabulary",
      "question": "What is the English translation of this German word?",
      "germanWord": "the German word",
      "options": ["option1", "option2", "option3", "option4"],
      "correctAnswer": "the correct English translation"
    },
    {
      "type": "fill-blank",
      "sentence": "German sentence with ___ for the blank",
      "blank": "the missing word",
      "options": ["option1", "option2", "option3", "option4"],
      "correctAnswer": "the correct word to fill the blank"
    },
    {
      "type": "listening",
      "germanWord": "the German word to identify",
      "options": ["option1", "option2", "option3", "option4"],
      "correctAnswer": "the correct German word"
    }
  ]
}`;
}

/**
 * Parse the Bedrock exercise generation response.
 */
function parseExerciseResponse(responseText: string): Exercise[] {
  let jsonStr = responseText.trim();

  // Strip markdown code fences if present
  const codeFenceMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeFenceMatch) {
    jsonStr = codeFenceMatch[1].trim();
  }

  // Extract JSON object
  const jsonObjectMatch = jsonStr.match(/\{[\s\S]*\}/);
  if (!jsonObjectMatch) {
    throw new Error(
      `Failed to extract JSON from Bedrock response: ${responseText.substring(0, 200)}`,
    );
  }

  jsonStr = jsonObjectMatch[0];

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error(
      `Failed to parse JSON from Bedrock response: ${jsonStr.substring(0, 200)}`,
    );
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Bedrock response is not a valid object.");
  }

  const obj = parsed as Record<string, unknown>;

  if (!Array.isArray(obj.exercises)) {
    throw new Error("Bedrock response does not contain an exercises array.");
  }

  return obj.exercises as Exercise[];
}

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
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

    const { sessionId, vocabulary } = body as Record<string, unknown>;

    // Validate required fields
    if (!sessionId || typeof sessionId !== "string" || !sessionId.trim()) {
      return response(400, {
        error:
          "Field 'sessionId' is required and must be a non-empty string.",
      });
    }

    if (!Array.isArray(vocabulary) || vocabulary.length === 0) {
      return response(400, {
        error:
          "Field 'vocabulary' is required and must be a non-empty array.",
      });
    }

    // Normalize vocabulary items
    const vocabItems: VocabularyItem[] = vocabulary.map((item: unknown) => {
      if (typeof item === "string") {
        return { german: item };
      }
      if (typeof item === "object" && item !== null) {
        const obj = item as Record<string, unknown>;
        return {
          german: typeof obj.german === "string" ? obj.german : String(obj.german ?? ""),
          english: typeof obj.english === "string" ? obj.english : undefined,
        };
      }
      return { german: String(item) };
    });

    // Invoke Bedrock to generate exercises
    const prompt = buildExercisePrompt(vocabItems);

    const requestBody = JSON.stringify({
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 2048,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
    });

    const command = new InvokeModelCommand({
      modelId: MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: new TextEncoder().encode(requestBody),
    });

    const bedrockResponse = await bedrockClient.send(command);

    // Decode the response body
    const responseBody = new TextDecoder().decode(bedrockResponse.body);
    const responseJson = JSON.parse(responseBody) as {
      content?: Array<{ type: string; text?: string }>;
    };

    // Extract text from the Messages API response
    const textContent = responseJson.content?.find((c) => c.type === "text");
    if (!textContent?.text) {
      throw new Error("Bedrock response did not contain text content.");
    }

    const exercises = parseExerciseResponse(textContent.text);

    // Generate unique exercise set ID
    const exerciseId = randomUUID();

    // Store exercise set in DynamoDB
    const env = getEnv();
    await docClient.send(
      new PutCommand({
        TableName: env.EXERCISES_TABLE_NAME,
        Item: {
          PK: `EXERCISE#${exerciseId}`,
          SK: "META",
          exerciseId,
          sessionId: sessionId.trim(),
          exercises,
          createdAt: new Date().toISOString(),
        },
      }),
    );

    return response(201, { exerciseId, exercises });
  } catch (err) {
    console.error("Error in exercises-generate handler:", err);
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
