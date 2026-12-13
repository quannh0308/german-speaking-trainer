/**
 * Content generation service — uses Amazon Bedrock (Claude) to generate
 * German paragraphs by topic and difficulty level.
 *
 * Output includes German text, segment boundaries, and word-level structure
 * suitable for the speaking trainer content pipeline.
 */

import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import type { DifficultyLevel, Topic } from "@german-trainer/shared";

const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

const MODEL_ID = process.env.BEDROCK_MODEL_ID || "us.anthropic.claude-haiku-4-5-20251001-v1:0";

/** A single generated segment with German text and boundaries */
export interface GeneratedSegment {
  /** The German text for this segment */
  germanText: string;
  /** Individual words in the segment */
  words: string[];
}

/** Full result from the content generation service */
export interface ContentGenerationResult {
  /** Generated title for the content */
  title: string;
  /** The topic used for generation */
  topic: Topic;
  /** The difficulty level used */
  difficulty: DifficultyLevel;
  /** Array of generated segments */
  segments: GeneratedSegment[];
}

/** Difficulty constraints for prompt construction */
interface DifficultyConstraints {
  vocabularyLevel: string;
  sentenceLength: string;
  grammarComplexity: string;
  segmentCount: string;
}

/**
 * Get difficulty constraints for prompt construction.
 */
function getDifficultyConstraints(
  difficulty: DifficultyLevel,
): DifficultyConstraints {
  switch (difficulty) {
    case "beginner":
      return {
        vocabularyLevel:
          "Use only common, everyday vocabulary (A1-A2 CEFR level). Avoid compound nouns longer than 2 parts.",
        sentenceLength:
          "Keep sentences short: 5-10 words per sentence. Use simple sentence structures (subject-verb-object).",
        grammarComplexity:
          "Use present tense only. Avoid subjunctive, passive voice, and subordinate clauses.",
        segmentCount: "Generate 3-4 segments of 1-2 sentences each.",
      };
    case "intermediate":
      return {
        vocabularyLevel:
          "Use moderately complex vocabulary (B1-B2 CEFR level). Include some compound nouns and domain-specific terms.",
        sentenceLength:
          "Use medium-length sentences: 10-18 words per sentence. Include some subordinate clauses.",
        grammarComplexity:
          "Use present and past tenses. Include subordinate clauses (weil, dass, wenn). Use some passive voice.",
        segmentCount: "Generate 4-6 segments of 2-3 sentences each.",
      };
    case "advanced":
      return {
        vocabularyLevel:
          "Use sophisticated vocabulary (C1-C2 CEFR level). Include academic terms, idiomatic expressions, and complex compound nouns.",
        sentenceLength:
          "Use longer, complex sentences: 15-25 words per sentence. Include nested subordinate clauses.",
        grammarComplexity:
          "Use all tenses including Konjunktiv II. Include complex sentence structures, passive voice, and relative clauses.",
        segmentCount: "Generate 5-7 segments of 2-4 sentences each.",
      };
  }
}

/**
 * Get topic description for prompt construction.
 */
function getTopicDescription(topic: Topic): string {
  switch (topic) {
    case "political":
      return "German politics, economics, European Union affairs, parliamentary proceedings, or current political events in Germany";
    case "science":
      return "Science and technology topics such as climate research, space exploration, medical advances, engineering, or digital innovation in Germany";
    case "daily":
      return "Everyday life in Germany including culture, food, travel, social interactions, hobbies, shopping, or daily routines";
    case "travel":
      return "Traveling in Germany and German-speaking countries: airports, trains, hotels, asking for directions, sightseeing, booking tickets";
    case "food":
      return "German food and cooking: ordering at restaurants, traditional recipes, grocery shopping, Bäckerei, Biergarten, regional specialties";
    case "sports":
      return "Sports in Germany: Bundesliga football, hiking, cycling, winter sports, gym, fitness routines, sports events";
    case "culture":
      return "German culture and history: festivals (Oktoberfest, Karneval), music, literature, architecture, traditions, reunification";
    case "technology":
      return "Technology and digital life: smartphones, apps, social media, online shopping, smart home, German tech companies, startups";
    case "conversations":
      return "Everyday conversations in Germany: greeting people, shopping, ordering in a café, asking the way, small talk with neighbours and colleagues";
    case "fun":
      return "Funny short stories and conversations: everyday mishaps with a punchline, misunderstandings, clever twists, German idioms taken literally";
    case "fairytales":
      return "German fairy tales in the style of the Brothers Grimm: kings and princesses, forests, talking animals, clever tailors, wicked witches and happy endings";
  }
}

/**
 * Build the content generation prompt for Bedrock.
 */
export function buildGenerationPrompt(
  topic: Topic,
  difficulty: DifficultyLevel,
): string {
  const constraints = getDifficultyConstraints(difficulty);
  const topicDescription = getTopicDescription(topic);

  return `You are a German language content creator for a speaking practice application.

Generate a coherent German text passage about the following topic: ${topicDescription}

Difficulty constraints:
- ${constraints.vocabularyLevel}
- ${constraints.sentenceLength}
- ${constraints.grammarComplexity}
- ${constraints.segmentCount}

Requirements:
- The text should be natural-sounding German that a native speaker would say.
- Each segment should be a logical speaking unit (1-4 sentences that form a complete thought).
- Generate a descriptive title for the passage (in German).

Return your response as JSON with this exact structure:
{
  "title": "German title for the passage",
  "segments": [
    {
      "germanText": "Full German text for this segment.",
      "words": ["Full", "German", "text", "for", "this", "segment."]
    }
  ]
}

Important:
- The "words" array must contain each word from "germanText" split by whitespace, preserving punctuation attached to words.
- Return ONLY valid JSON with no additional text, explanation, or markdown formatting.`;
}

/**
 * Parse the Bedrock response and extract the generated content.
 */
export function parseGenerationResponse(
  responseText: string,
  topic: Topic,
  difficulty: DifficultyLevel,
): ContentGenerationResult {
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
      `Failed to extract JSON from Bedrock content generation response: ${responseText.substring(0, 200)}`,
    );
  }

  jsonStr = jsonObjectMatch[0];

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error(
      `Failed to parse JSON from Bedrock content generation response: ${jsonStr.substring(0, 200)}`,
    );
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Bedrock content generation response is not a valid object.");
  }

  const obj = parsed as Record<string, unknown>;

  // Extract title
  const title = typeof obj.title === "string" && obj.title.trim()
    ? obj.title.trim()
    : "Untitled";

  // Extract segments
  const segmentsRaw = obj.segments;
  if (!Array.isArray(segmentsRaw) || segmentsRaw.length === 0) {
    throw new Error(
      "Bedrock content generation response missing 'segments' array or it is empty.",
    );
  }

  const segments: GeneratedSegment[] = segmentsRaw.map(
    (seg: unknown, index: number) => {
      if (typeof seg !== "object" || seg === null) {
        throw new Error(`Invalid segment entry at index ${index}.`);
      }
      const segObj = seg as Record<string, unknown>;

      const germanText =
        typeof segObj.germanText === "string" ? segObj.germanText.trim() : "";
      if (!germanText) {
        throw new Error(`Segment at index ${index} has empty germanText.`);
      }

      // Use provided words array or split germanText by whitespace
      let words: string[];
      if (Array.isArray(segObj.words) && segObj.words.length > 0) {
        words = segObj.words
          .filter((w): w is string => typeof w === "string")
          .map((w) => w.trim())
          .filter(Boolean);
      } else {
        words = germanText.split(/\s+/).filter(Boolean);
      }

      return { germanText, words };
    },
  );

  return { title, topic, difficulty, segments };
}

/**
 * Generate German content using Bedrock (Claude).
 *
 * Invokes the model with topic and difficulty constraints to produce
 * German paragraphs segmented for speaking practice.
 *
 * @param topic - The content topic category
 * @param difficulty - The target difficulty level
 * @returns Generated content with title, segments, and word boundaries
 */
export async function generateContent(
  topic: Topic,
  difficulty: DifficultyLevel,
): Promise<ContentGenerationResult> {
  const prompt = buildGenerationPrompt(topic, difficulty);

  const requestBody = JSON.stringify({
    anthropic_version: "bedrock-2023-05-31",
    max_tokens: 4096,
    messages: [{ role: "user", content: prompt }],
  });

  const command = new InvokeModelCommand({
    modelId: MODEL_ID,
    contentType: "application/json",
    accept: "application/json",
    body: new TextEncoder().encode(requestBody),
  });

  const response = await bedrockClient.send(command);

  const responseBody = Buffer.from(response.body).toString("utf-8");
  const parsed = JSON.parse(responseBody);
  const textContent = parsed.content?.[0]?.text;
  if (!textContent) {
    throw new Error(
      "Bedrock content generation response did not contain text content.",
    );
  }

  return parseGenerationResponse(textContent, topic, difficulty);
}
