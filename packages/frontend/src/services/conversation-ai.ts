// Client for the Bedrock-powered conversation endpoint (POST /conversation).
//
// Every call degrades gracefully: if the network/API/Bedrock fails, the caller
// falls back to the local cross-scenario logic in utils/conversation-practice.
// That keeps all silent modes fully usable offline / when AI is unavailable.

import { api } from './api';
import type { DialogTurn, Dialog } from '../utils/conversation-practice';
import { correctReply } from '../utils/conversation-practice';

export interface AiTurnOption {
  german: string;
  english: string;
  good: boolean;
}

export interface AiTurnResponse {
  npc: { german: string; english: string };
  options: AiTurnOption[];
  done: boolean;
}

/**
 * Ask Bedrock for tailored wrong-answer distractors for a dialog turn.
 * Returns [] on any failure so the caller can fall back to the local pool.
 */
export async function fetchAiDistractors(
  dialog: Dialog,
  turn: DialogTurn,
  count = 3,
): Promise<string[]> {
  try {
    const resp = await api.post<{ distractors?: string[] }>('/conversation', {
      op: 'distractors',
      correctReply: correctReply(turn),
      english: turn.english,
      prompt: turn.prompt,
      scenario: dialog.scenario,
      level: dialog.level,
      count,
    });
    return Array.isArray(resp.distractors) ? resp.distractors : [];
  } catch {
    return [];
  }
}

export interface AiTurnHistoryEntry {
  speaker: 'npc' | 'user';
  german: string;
}

/**
 * Ask Bedrock for the next open-ended NPC line plus candidate learner replies.
 * Returns null on any failure so the caller can show a graceful message.
 */
export async function fetchAiTurn(params: {
  scenario: string;
  level?: string;
  npcRole?: string;
  history?: AiTurnHistoryEntry[];
  userReply?: string;
}): Promise<AiTurnResponse | null> {
  try {
    const resp = await api.post<AiTurnResponse>('/conversation', {
      op: 'turn',
      ...params,
    });
    if (!resp?.npc?.german || !Array.isArray(resp.options)) return null;
    return resp;
  } catch {
    return null;
  }
}
