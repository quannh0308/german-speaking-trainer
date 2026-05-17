/**
 * POST /translate — Translate a German word or phrase to English.
 *
 * Uses a DynamoDB cache to avoid redundant Bedrock calls for repeated
 * translations. Falls back to Bedrock (Claude) for context-aware translation.
 */

import type { APIGatewayProxyHandler } from "aws-lambda";
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import {
  getCachedTranslation,
  cacheTranslation,
} from "../services/translation-cache.js";
import type { TranslationResult } from "../services/translation-cache.js";
import { corsHeaders } from "../utils/cors.js";
import { sanitizeInput } from "../utils/sanitize.js";

const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

const MODEL_ID = "us.anthropic.claude-haiku-4-5-20251001-v1:0";

/**
 * Build the translation prompt for Bedrock.
 */
function buildTranslationPrompt(text: string, context?: string): string {
  const contextLine = context
    ? `\nContext sentence: "${context}"`
    : "";

  return `Translate the following German word or phrase to English. Provide:
1. The English translation
2. The part of speech (noun, verb, adjective, adverb, preposition, conjunction, pronoun, article, interjection, or phrase)
3. The IPA pronunciation of the German word/phrase
4. A short example sentence using the German word/phrase

German text: "${text}"${contextLine}

Return ONLY valid JSON in this exact format:
{ "translation": string, "partOfSpeech": string, "ipa": string, "exampleUsage": string }`;
}

/**
 * Parse the Bedrock translation response.
 */
function parseTranslationResponse(responseText: string): {
  translation: string;
  partOfSpeech?: string;
  ipa?: string;
  exampleUsage?: string;
} {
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

  return {
    translation: typeof obj.translation === "string" ? obj.translation : "",
    partOfSpeech:
      typeof obj.partOfSpeech === "string" ? obj.partOfSpeech : undefined,
    ipa: typeof obj.ipa === "string" ? obj.ipa : undefined,
    exampleUsage:
      typeof obj.exampleUsage === "string" ? obj.exampleUsage : undefined,
  };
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

    const { text, context } = body as Record<string, unknown>;

    // Validate required field
    if (!text || typeof text !== "string" || !text.trim()) {
      return response(400, {
        error: "Field 'text' is required and must be a non-empty string.",
      });
    }

    const normalizedText = sanitizeInput(text.trim(), 1000);

    // Check cache first
    const cached = await getCachedTranslation(normalizedText);
    if (cached) {
      return response(200, cached);
    }

    // Invoke Bedrock for translation
    const contextStr =
      typeof context === "string" && context.trim()
        ? context.trim()
        : undefined;

    const prompt = buildTranslationPrompt(normalizedText, contextStr);

    const requestBody = JSON.stringify({
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 512,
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

    const parsed = parseTranslationResponse(textContent.text);

    // Build result
    const result: TranslationResult = {
      text: normalizedText,
      translation: parsed.translation,
      ...(parsed.partOfSpeech && { partOfSpeech: parsed.partOfSpeech }),
      ...(parsed.ipa && { ipa: parsed.ipa }),
      ...(parsed.exampleUsage && { exampleUsage: parsed.exampleUsage }),
    };

    // Cache the result for future lookups
    await cacheTranslation(normalizedText, result);

    return response(200, result);
  } catch (err) {
    console.error("Error in translate handler:", err);
    return response(500, { error: "Internal server error" });
  }
};

function response(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders(),
    },
    body: JSON.stringify(body),
  };
}
