import type { APIGatewayProxyHandler } from "aws-lambda";
import { GetCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { InvokeModelCommand, BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import { getUserId } from "../utils/identity.js";
import {
  GRAMMAR_REVIEW_SK,
  PRACTICE_DRILLS_SK,
  SEGMENT_SK_PREFIX,
  contentPk,
  drillScorePk,
  lessonPk,
  type DrillAnswer,
  type DrillExerciseScore,
} from "@german-trainer/shared";

const bedrock = new BedrockRuntimeClient({});

function response(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type,Authorization" },
    body: JSON.stringify(body),
  };
}

async function callBedrock(prompt: string): Promise<string> {
  const env = getEnv();
  const modelId = (env as any).BEDROCK_MODEL_ID || "us.anthropic.claude-haiku-4-5-20251001-v1:0";
  const result = await bedrock.send(new InvokeModelCommand({
    modelId,
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify({
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 4096,
      messages: [{ role: "user", content: prompt }],
    }),
  }));
  const parsed = JSON.parse(new TextDecoder().decode(result.body));
  return parsed.content?.[0]?.text || "";
}

async function handleGrammarReview(contentId: string) {
  const env = getEnv();
  const tableName = env.DRILLS_TABLE_NAME;

  // Check cache
  const cached = await docClient.send(new GetCommand({
    TableName: tableName, Key: { pk: lessonPk(contentId), sk: GRAMMAR_REVIEW_SK },
  }));
  if (cached.Item?.data) return response(200, cached.Item.data);

  // Fetch segments
  const segments = await docClient.send(new QueryCommand({
    TableName: env.CONTENT_TABLE_NAME,
    KeyConditionExpression: "pk = :pk AND begins_with(sk, :seg)",
    ExpressionAttributeValues: { ":pk": contentPk(contentId), ":seg": SEGMENT_SK_PREFIX },
  }));
  const sentences = (segments.Items || []).map((s: any) => s.germanText).filter(Boolean);
  if (!sentences.length) return response(404, { error: "No segments found" });

  const prompt = `You are a German language teacher for A1 beginners. Analyze these German sentences and return ONLY valid JSON (no markdown):

Sentences:
${sentences.map((s: string, i: number) => `${i + 1}. ${s}`).join("\n")}

Return this exact JSON structure:
{
  "sentenceAnalysis": [{"sentence": "...", "structure": "Subject + Verb + Object", "explanation": "..."}],
  "verbConjugation": [{"verb": "used form", "infinitive": "...", "conjugation": {"ich": "...", "du": "...", "er_sie_es": "...", "wir": "...", "ihr": "...", "sie_Sie": "..."}}],
  "nounCases": [{"noun": "...", "article": "der/die/das", "nominativ": "der Mann", "akkusativ": "den Mann", "dativ": "dem Mann"}],
  "keyRule": {"title": "...", "explanation": "...", "example": "..."},
  "commonMistakes": [{"mistake": "...", "correction": "...", "tip": "..."}]
}

Keep explanations short and beginner-friendly. Use English for explanations. Include 2-3 verbs max, 2-3 nouns max.`;

  const text = await callBedrock(prompt);
  let data: any;
  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    data = JSON.parse(jsonMatch?.[0] || text);
  } catch { return response(500, { error: "Failed to parse grammar review" }); }

  // Cache
  await docClient.send(new PutCommand({
    TableName: tableName, Item: { pk: lessonPk(contentId), sk: GRAMMAR_REVIEW_SK, data, createdAt: new Date().toISOString() },
  }));

  return response(200, data);
}

async function handleDrillsGenerate(contentId: string) {
  const env = getEnv();
  const tableName = env.DRILLS_TABLE_NAME;

  // Check cache
  const cached = await docClient.send(new GetCommand({
    TableName: tableName, Key: { pk: lessonPk(contentId), sk: PRACTICE_DRILLS_SK },
  }));
  if (cached.Item?.data) return response(200, { exercises: cached.Item.data });

  // Fetch segments for context
  const segments = await docClient.send(new QueryCommand({
    TableName: env.CONTENT_TABLE_NAME,
    KeyConditionExpression: "pk = :pk AND begins_with(sk, :seg)",
    ExpressionAttributeValues: { ":pk": contentPk(contentId), ":seg": SEGMENT_SK_PREFIX },
  }));
  const sentences = (segments.Items || []).map((s: any) => s.germanText).filter(Boolean);
  if (!sentences.length) return response(404, { error: "No segments found" });

  const prompt = `You are a German A1 exercise generator. Based on these sentences a student just practiced speaking:

${sentences.map((s: string, i: number) => `${i + 1}. ${s}`).join("\n")}

Generate exactly 6 exercises as a JSON array. Return ONLY valid JSON (no markdown). Mix these types:
- 2x "multiple_choice": question + 4 options (one correct)
- 2x "fill_blank": sentence with ___ blank + correct answer
- 1x "word_order": jumbled words + correct sentence
- 1x "match_pairs": pairs to match (e.g. subject↔verb form)

Each exercise:
{"type": "multiple_choice"|"fill_blank"|"word_order"|"match_pairs", "question": "...", "options": ["a","b","c","d"], "correctAnswer": "...", "hint": "...", "explanation": "..."}

For word_order: options = jumbled words array, correctAnswer = correct sentence
For match_pairs: options = [{"left":"ich","right":"bin"},{"left":"du","right":"bist"},...], correctAnswer = "matched"

Focus on grammar from the sentences: verb conjugation, articles, word order, cases. Keep it A1 level.`;

  const text = await callBedrock(prompt);
  let exercises: any[];
  try {
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    exercises = JSON.parse(jsonMatch?.[0] || text);
  } catch { return response(500, { error: "Failed to parse exercises" }); }

  // Cache
  await docClient.send(new PutCommand({
    TableName: tableName, Item: { pk: lessonPk(contentId), sk: PRACTICE_DRILLS_SK, data: exercises, createdAt: new Date().toISOString() },
  }));

  return response(200, { exercises });
}

async function handleDrillsSubmit(contentId: string, userId: string, body: any) {
  const env = getEnv();
  const tableName = env.DRILLS_TABLE_NAME;
  const answers: DrillAnswer[] = body.answers || [];

  const perExercise: DrillExerciseScore[] = answers.map(a => {
    const score = a.attempts === 1 ? 100 : a.attempts === 2 ? 66 : a.attempts === 3 ? 33 : 0;
    return { index: a.exerciseIndex, score, maxScore: 100 };
  });
  const totalScore = perExercise.reduce((s, e) => s + e.score, 0);
  const maxScore = perExercise.length * 100;

  await docClient.send(new PutCommand({
    TableName: tableName,
    Item: {
      pk: drillScorePk(userId, contentId),
      sk: new Date().toISOString(),
      totalScore, maxScore, perExercise,
      completedAt: new Date().toISOString(),
    },
  }));

  return response(200, { totalScore, maxScore, perExercise });
}

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const path = event.path;
    const method = event.httpMethod;
    const userId = getUserId(event);

    // POST /lessons/{contentId}/grammar-review
    if (method === "POST" && path.includes("/grammar-review")) {
      const contentId = event.pathParameters?.contentId ?? "";
      if (!contentId) return response(400, { error: "Missing contentId" });
      return handleGrammarReview(contentId);
    }

    // POST /lessons/{contentId}/drills/submit
    if (method === "POST" && path.includes("/drills/submit")) {
      const contentId = event.pathParameters?.contentId ?? "";
      if (!contentId || !userId) return response(400, { error: "Missing contentId or auth" });
      const body = JSON.parse(event.body || "{}");
      return handleDrillsSubmit(contentId, userId, body);
    }

    // POST /lessons/{contentId}/drills
    if (method === "POST" && path.includes("/drills")) {
      const contentId = event.pathParameters?.contentId ?? "";
      if (!contentId) return response(400, { error: "Missing contentId" });
      return handleDrillsGenerate(contentId);
    }

    return response(404, { error: "Not found" });
  } catch (err) {
    console.error("Drills handler error:", err);
    return response(500, { error: "Internal server error" });
  }
};
