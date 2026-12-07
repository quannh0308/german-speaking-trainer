/**
 * Translation generation utility for the CLI import pipeline.
 *
 * Invokes Amazon Bedrock (Claude 3 Haiku) to translate German transcription
 * segments into English, producing both full segment translations and
 * per-word translation mappings.
 *
 * Follows the same Bedrock invocation pattern as the backend's
 * translation-generator.ts service.
 */

import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { getRegion } from "./aws-clients.js";
import type { TranscriptionSegment } from "./transcription.js";

// --- Constants ---

const MODEL_ID = "us.anthropic.claude-haiku-4-5-20251001-v1:0";

/**
 * Maximum number of segments to send in a single Bedrock request.
 * Keeps prompt size manageable and avoids token limits.
 */
const BATCH_SIZE = 10;

// --- Types ---

/** A translated word with timing preserved from the source */
export interface TranslatedWord {
  german: string;
  english: string;
  startTime: number;
  endTime: number;
}

/** Result for a single translated segment from the import pipeline */
export interface TranslatedImportSegment {
  germanText: string;
  englishTranslation: string;
  words: TranslatedWord[];
}

// --- Bedrock Client Factory ---

/**
 * Creates a Bedrock Runtime client configured from environment.
 */
export function createBedrockClient(): BedrockRuntimeClient {
  return new BedrockRuntimeClient({ region: getRegion() });
}

// --- Prompt Building ---

/**
 * Builds the translation prompt for Bedrock.
 *
 * Constructs a prompt asking Claude to translate each German segment
 * and provide per-word translations.
 */
export function buildTranslationPrompt(segments: TranscriptionSegment[]): string {
  const segmentDescriptions = segments
    .map(
      (seg, i) =>
        `Segment ${i + 1}:\n  germanText: "${seg.germanText}"\n  words: ${JSON.stringify(seg.words.map((w) => w.word))}`,
    )
    .join("\n\n");

  return `You are a German-to-English translator for a language learning application.

Translate the following German text segments into natural English. For each segment, provide:
1. A full English translation of the entire German text
2. A per-word translation mapping each German word to its closest English equivalent

${segmentDescriptions}

Return your response as JSON with this exact structure:
{
  "segments": [
    {
      "germanText": "Original German text",
      "englishTranslation": "Full English translation of the segment",
      "words": [
        { "german": "GermanWord1", "english": "EnglishEquivalent1" },
        { "german": "GermanWord2", "english": "EnglishEquivalent2" }
      ]
    }
  ]
}

Important:
- The "words" array must have one entry per word from the input words array, in the same order.
- For articles, prepositions, and particles that don't have a direct English equivalent, provide the closest functional equivalent (e.g., "der" → "the", "auf" → "on").
- Preserve punctuation attached to words in the German field (e.g., "Hause." stays as "Hause.").
- The englishTranslation should be natural-sounding English, not a word-for-word translation.
- Return ONLY valid JSON with no additional text, explanation, or markdown formatting.`;
}

// --- Response Parsing ---

/**
 * Parses the Bedrock response and extracts translated segments.
 *
 * Merges timing information from the original input segments into the
 * translated output.
 */
export function parseTranslationResponse(
  responseText: string,
  inputs: TranscriptionSegment[],
): TranslatedImportSegment[] {
  let jsonStr = responseText.trim();

  // Strip markdown code fences if present
  const codeFenceMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeFenceMatch) {
    jsonStr = codeFenceMatch[1].trim();
  }

  // Try to find a JSON object in the text
  const jsonObjectMatch = jsonStr.match(/\{[\s\S]*\}/);
  if (!jsonObjectMatch) {
    throw new Error(
      `Failed to extract JSON from Bedrock translation response: ${responseText.substring(0, 200)}`,
    );
  }

  jsonStr = jsonObjectMatch[0];

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error(
      `Failed to parse JSON from Bedrock translation response: ${jsonStr.substring(0, 200)}`,
    );
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Bedrock translation response is not a valid object.");
  }

  const obj = parsed as Record<string, unknown>;
  const segmentsRaw = obj.segments;

  if (!Array.isArray(segmentsRaw) || segmentsRaw.length === 0) {
    throw new Error(
      "Bedrock translation response missing 'segments' array or it is empty.",
    );
  }

  return segmentsRaw.map((seg: unknown, index: number) => {
    if (typeof seg !== "object" || seg === null) {
      throw new Error(`Invalid translation segment at index ${index}.`);
    }
    const segObj = seg as Record<string, unknown>;
    const input = inputs[index];

    const germanText =
      typeof segObj.germanText === "string"
        ? segObj.germanText.trim()
        : input?.germanText ?? "";

    const englishTranslation =
      typeof segObj.englishTranslation === "string"
        ? segObj.englishTranslation.trim()
        : "";

    if (!englishTranslation) {
      throw new Error(
        `Segment at index ${index} has empty englishTranslation.`,
      );
    }

    // Parse per-word translations and merge timing from input
    const wordsRaw = Array.isArray(segObj.words) ? segObj.words : [];
    const inputWords = input?.words ?? [];

    const words: TranslatedWord[] = [];
    for (let i = 0; i < Math.max(inputWords.length, wordsRaw.length); i++) {
      const rawWord =
        i < wordsRaw.length ? (wordsRaw[i] as Record<string, unknown>) : null;
      const inputWord = i < inputWords.length ? inputWords[i] : null;

      const german =
        rawWord && typeof rawWord.german === "string"
          ? rawWord.german
          : inputWord?.word ?? "";
      const english =
        rawWord && typeof rawWord.english === "string"
          ? rawWord.english
          : "";

      words.push({
        german,
        english: english || german, // fallback to German if no translation
        startTime: inputWord?.startTime ?? 0,
        endTime: inputWord?.endTime ?? 0,
      });
    }

    return { germanText, englishTranslation, words };
  });
}

// --- Main Export ---

/**
 * Generates English translations for German transcription segments using
 * Amazon Bedrock (Claude 3 Haiku).
 *
 * Processes segments in batches to stay within token limits. For each segment,
 * produces a full English translation and per-word translation mappings with
 * timing information preserved from the source transcription.
 *
 * @param segments - Array of transcription segments (germanText + words with timing)
 * @param client - Optional Bedrock client (for testing/DI)
 * @returns Array of translated segments with English translations and word mappings
 */
export async function generateImportTranslations(
  segments: TranscriptionSegment[],
  client?: BedrockRuntimeClient,
): Promise<TranslatedImportSegment[]> {
  if (segments.length === 0) {
    return [];
  }

  const bedrockClient = client ?? createBedrockClient();
  const results: TranslatedImportSegment[] = [];

  // Process in batches to avoid token limits
  for (let i = 0; i < segments.length; i += BATCH_SIZE) {
    const batch = segments.slice(i, i + BATCH_SIZE);
    const batchResults = await translateBatch(bedrockClient, batch);
    results.push(...batchResults);
  }

  return results;
}

/**
 * Translates a single batch of segments via Bedrock.
 */
async function translateBatch(
  client: BedrockRuntimeClient,
  segments: TranscriptionSegment[],
): Promise<TranslatedImportSegment[]> {
  const prompt = buildTranslationPrompt(segments);

  const requestBody = JSON.stringify({
    anthropic_version: "bedrock-2023-05-31",
    max_tokens: 4096,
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

  const response = await client.send(command);

  // Decode the response body
  const responseBody = new TextDecoder().decode(response.body);
  const responseJson = JSON.parse(responseBody) as {
    content?: Array<{ type: string; text?: string }>;
  };

  // Extract text from the Messages API response
  const textContent = responseJson.content?.find((c) => c.type === "text");
  if (!textContent?.text) {
    throw new Error(
      "Bedrock translation response did not contain text content.",
    );
  }

  return parseTranslationResponse(textContent.text, segments);
}
