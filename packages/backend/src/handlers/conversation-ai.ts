/**
 * POST /conversation — Bedrock-powered helpers for the silent Conversation
 * Practice modes. A single op-dispatched endpoint (kept behind the Cognito
 * authorizer) with two operations:
 *
 *   op: "distractors" — given the correct reply for a dialog turn, generate
 *       N plausible-but-wrong German replies (better than cross-scenario pool
 *       distractors because they are tailored to the moment).
 *
 *   op: "turn" — open-ended conversation. Given the scenario, the chat history
 *       and the learner's last reply, generate the NPC's next German line plus
 *       a few candidate replies for the learner (each flagged good/poor). This
 *       powers the "Free Chat" mode where the NPC is not scripted.
 *
 * Both operations degrade gracefully on the client: if this endpoint errors,
 * the frontend falls back to its local cross-scenario logic.
 */

import type { APIGatewayProxyHandler } from "aws-lambda";
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { corsHeaders } from "../utils/cors.js";

const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

const MODEL_ID =
  process.env.BEDROCK_MODEL_ID || "us.anthropic.claude-haiku-4-5-20251001-v1:0";

/** Invoke Bedrock with a single user prompt and return the text content. */
async function invokeBedrock(prompt: string, maxTokens = 1024): Promise<string> {
  const requestBody = JSON.stringify({
    anthropic_version: "bedrock-2023-05-31",
    max_tokens: maxTokens,
    messages: [{ role: "user", content: prompt }],
  });

  const command = new InvokeModelCommand({
    modelId: MODEL_ID,
    contentType: "application/json",
    accept: "application/json",
    body: new TextEncoder().encode(requestBody),
  });

  const bedrockResponse = await bedrockClient.send(command);
  const responseBody = new TextDecoder().decode(bedrockResponse.body);
  const parsed = JSON.parse(responseBody) as {
    content?: Array<{ type: string; text?: string }>;
  };
  const text = parsed.content?.find((c) => c.type === "text")?.text;
  if (!text) throw new Error("Bedrock response did not contain text content.");
  return text;
}

/** Extract the first JSON object/array from a possibly fenced Bedrock reply. */
function extractJson(responseText: string): unknown {
  let s = responseText.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) s = fence[1].trim();
  const match = s.match(/[[{][\s\S]*[\]}]/);
  if (!match) {
    throw new Error(
      `No JSON found in Bedrock response: ${responseText.slice(0, 160)}`,
    );
  }
  return JSON.parse(match[0]);
}

// --- Operation: distractors ---------------------------------------------------

interface DistractorRequest {
  op: "distractors";
  correctReply: string;
  english?: string;
  prompt?: string;
  scenario?: string;
  level?: string;
  count?: number;
}

function buildDistractorPrompt(req: DistractorRequest): string {
  const count = Math.min(Math.max(req.count ?? 3, 1), 5);
  return `You are writing distractors for a German multiple-choice conversation exercise.

Scenario: ${req.scenario || "everyday conversation"}
CEFR level: ${req.level || "A1"}
The situation / intent the learner must respond to: ${req.prompt || "(respond appropriately)"}
The CORRECT German reply is: "${req.correctReply}"${req.english ? ` (English: ${req.english})` : ""}

Write exactly ${count} INCORRECT but believable German replies a learner might pick by mistake.
Rules:
- Grammatically well-formed German at roughly the same CEFR level and length.
- Clearly WRONG for this moment: off-topic, wrong intent, wrong register, or a plausible confusion — but never a paraphrase of the correct reply.
- Do not repeat or closely paraphrase the correct reply.
- No English, no explanations.

Return ONLY a JSON array of ${count} strings, e.g. ["...", "...", "..."].`;
}

async function handleDistractors(req: DistractorRequest) {
  const text = await invokeBedrock(buildDistractorPrompt(req), 512);
  const parsed = extractJson(text);
  if (!Array.isArray(parsed)) {
    throw new Error("Distractor response was not a JSON array.");
  }
  const distractors = parsed
    .filter((x): x is string => typeof x === "string")
    .map((s) => s.trim())
    .filter(Boolean)
    .filter(
      (s) => s.toLowerCase() !== (req.correctReply || "").trim().toLowerCase(),
    );
  return { distractors };
}

// --- Operation: turn (open-ended NPC) ----------------------------------------

interface HistoryEntry {
  speaker: "npc" | "user";
  german: string;
}

interface TurnRequest {
  op: "turn";
  scenario: string;
  level?: string;
  npcRole?: string;
  history?: HistoryEntry[];
  userReply?: string;
}

function buildTurnPrompt(req: TurnRequest): string {
  const level = req.level || "A1";
  const role = req.npcRole || "the other person in the scenario";
  const transcript = (req.history ?? [])
    .map((h) => `${h.speaker === "npc" ? "NPC" : "Learner"}: ${h.german}`)
    .join("\n");

  return `You are role-playing a natural German conversation to help a learner practise.

Scenario: ${req.scenario}
You play: ${role}. The learner is the other party.
Target CEFR level: ${level}. Keep YOUR German at or slightly below this level — short, natural, friendly.

Conversation so far:
${transcript || "(none yet — you start the conversation)"}
${req.userReply ? `\nThe learner just said: "${req.userReply}"` : ""}

Respond with the NPC's next single line of dialogue, and propose 3 short replies the learner could give next.
- Exactly ONE reply option must be a good, natural fit ("good": true). The other two are believable but weaker/off — still real German, same level.
- React naturally to what the learner said. If their last message made no sense, gently steer back ("Wie bitte?" style) but still advance.
- Set "done": true only if the conversation has reached a natural, polite ending.

Return ONLY JSON in exactly this shape:
{
  "npc": { "german": "<npc line>", "english": "<english gloss>" },
  "options": [
    { "german": "<reply>", "english": "<gloss>", "good": true },
    { "german": "<reply>", "english": "<gloss>", "good": false },
    { "german": "<reply>", "english": "<gloss>", "good": false }
  ],
  "done": false
}`;
}

async function handleTurn(req: TurnRequest) {
  if (!req.scenario || typeof req.scenario !== "string") {
    throw new Error("Field 'scenario' is required for op 'turn'.");
  }
  const text = await invokeBedrock(buildTurnPrompt(req), 768);
  const parsed = extractJson(text) as Record<string, unknown>;
  const npc = parsed.npc as { german?: string; english?: string } | undefined;
  const options = Array.isArray(parsed.options) ? parsed.options : [];
  if (!npc?.german) throw new Error("Turn response missing npc.german.");
  return {
    npc: { german: String(npc.german), english: String(npc.english ?? "") },
    options: options
      .map((o) => o as Record<string, unknown>)
      .filter((o) => typeof o.german === "string")
      .map((o) => ({
        german: String(o.german),
        english: String(o.english ?? ""),
        good: Boolean(o.good),
      })),
    done: Boolean(parsed.done),
  };
}

// --- Handler ------------------------------------------------------------------

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    if (!event.body) return res(400, { error: "Request body is required." });

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(event.body) as Record<string, unknown>;
    } catch {
      return res(400, { error: "Invalid JSON in request body." });
    }

    const op = body.op;
    if (op === "distractors") {
      const req = body as unknown as DistractorRequest;
      if (!req.correctReply || typeof req.correctReply !== "string") {
        return res(400, { error: "Field 'correctReply' is required." });
      }
      return res(200, await handleDistractors(req));
    }
    if (op === "turn") {
      return res(200, await handleTurn(body as unknown as TurnRequest));
    }
    return res(400, { error: "Field 'op' must be 'distractors' or 'turn'." });
  } catch (err) {
    console.error("Error in conversation-ai handler:", err);
    return res(500, { error: "Internal server error" });
  }
};

function res(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json", ...corsHeaders() },
    body: JSON.stringify(body),
  };
}
