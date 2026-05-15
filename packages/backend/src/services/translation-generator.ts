/**
 * Translation generation service — uses Amazon Bedrock (Claude) to generate
 * English translations for German text segments.
 *
 * For each segment, produces:
 * - A full English translation of the German text
 * - Per-word translations mapping each German word to its English equivalent
 */

import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";

const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

const MODEL_ID = process.env.BEDROCK_MODEL_ID || "us.anthropic.claude-haiku-4-5-20251001-v1:0";

/** Input segment for translation (German text with timing info) */
export interface TranslationInput {
  /** The German text to translate */
  germanText: string;
  /** Individual German words with their timing boundaries */
  words: string[];
  /** Segment start time in ms */
  startTime: number;
  /** Segment end time in ms */
  endTime: number;
}

/** A translated word with timing preserved from the source */
export interface TranslatedWord {
  german: string;
  english: string;
  startTime: number;
  endTime: number;
}

/** Result for a single translated segment */
export interface TranslatedSegment {
  germanText: string;
  englishTranslation: string;
  words: TranslatedWord[];
}

/** Full result from the translation generation service */
export interface TranslationResult {
  segments: TranslatedSegment[];
}

/**
 * Build the translation prompt for Bedrock.
 *
 * Constructs a prompt that asks Claude to translate each German segment
 * and provide per-word translations.
 */
export function buildTranslationPrompt(segments: TranslationInput[]): string {
  const segmentDescriptions = segments
    .map(
      (seg, i) =>
        `Segment ${i + 1}:\n  germanText: "${seg.germanText}"\n  words: ${JSON.stringify(seg.words)}`,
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

/**
 * Parse the Bedrock response and extract translated segments.
 *
 * Merges timing information from the original input into the translated output.
 */
export function parseTranslationResponse(
  responseText: string,
  inputs: TranslationInput[],
): TranslationResult {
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
    throw new Error(
      "Bedrock translation response is not a valid object.",
    );
  }

  const obj = parsed as Record<string, unknown>;

  const segmentsRaw = obj.segments;
  if (!Array.isArray(segmentsRaw) || segmentsRaw.length === 0) {
    throw new Error(
      "Bedrock translation response missing 'segments' array or it is empty.",
    );
  }

  const segments: TranslatedSegment[] = segmentsRaw.map(
    (seg: unknown, index: number) => {
      if (typeof seg !== "object" || seg === null) {
        throw new Error(`Invalid translation segment at index ${index}.`);
      }
      const segObj = seg as Record<string, unknown>;

      const germanText =
        typeof segObj.germanText === "string"
          ? segObj.germanText.trim()
          : inputs[index]?.germanText ?? "";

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
      const input = inputs[index];
      const inputWords = input?.words ?? [];

      // Distribute timing evenly across words if we have segment boundaries
      const segStart = input?.startTime ?? 0;
      const segEnd = input?.endTime ?? 0;
      const wordCount = Math.max(inputWords.length, wordsRaw.length, 1);
      const wordDuration =
        wordCount > 0 ? (segEnd - segStart) / wordCount : 0;

      const words: TranslatedWord[] = [];
      for (let i = 0; i < Math.max(inputWords.length, wordsRaw.length); i++) {
        const rawWord =
          i < wordsRaw.length ? (wordsRaw[i] as Record<string, unknown>) : null;

        const german =
          rawWord && typeof rawWord.german === "string"
            ? rawWord.german
            : inputWords[i] ?? "";
        const english =
          rawWord && typeof rawWord.english === "string"
            ? rawWord.english
            : "";

        const wordStart = Math.round(segStart + i * wordDuration);
        const wordEnd = Math.round(segStart + (i + 1) * wordDuration);

        words.push({
          german,
          english: english || german, // fallback to German if no translation
          startTime: wordStart,
          endTime: wordEnd,
        });
      }

      return { germanText, englishTranslation, words };
    },
  );

  return { segments };
}

/**
 * Generate English translations for German text segments using Bedrock (Claude).
 *
 * Invokes the model to produce full segment translations and per-word mappings.
 * Timing information from the input is preserved in the output.
 *
 * @param segments - Array of German text segments with word lists and timing
 * @returns Translated segments with English translations and per-word mappings
 */
export async function generateTranslations(
  segments: TranslationInput[],
): Promise<TranslationResult> {
  if (segments.length === 0) {
    return { segments: [] };
  }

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

  const response = await bedrockClient.send(command);

  // Decode the response body
  let responseBody: string;
  const body = response.body;
  if (typeof body === "string") {
    responseBody = body;
  } else if (body instanceof Uint8Array || Buffer.isBuffer(body)) {
    responseBody = Buffer.from(body).toString("utf-8");
  } else if (body && typeof (body as any).transformToByteArray === "function") {
    const bytes = await (body as any).transformToByteArray();
    responseBody = Buffer.from(bytes).toString("utf-8");
  } else {
    const chunks: Uint8Array[] = [];
    for await (const chunk of body as any) {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
    }
    responseBody = Buffer.concat(chunks).toString("utf-8");
  }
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
