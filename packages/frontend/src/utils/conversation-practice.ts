// Shared logic for the silent (no-microphone) Conversation Practice modes.
//
// The same 15 dialog scenarios that power the spoken Conversations flow are
// reused here. Each user turn already ships with the correct German line, its
// English meaning, an intent `prompt`, and `alternatives` (correct paraphrases).
// These helpers turn that authored data into three keyboard/tap-only games:
//   - "pick"     → choose the right reply from 4 options
//   - "build"    → assemble the reply from shuffled word tiles
//   - "simulate" → branching pick where a wrong choice triggers an NPC recovery turn
//
// Distractors (wrong options) are NOT in the data, so we synthesise them from
// the pool of *other* scenarios' user lines/words — plausible German that does
// not fit the current moment.

export type PracticeMode = 'pick' | 'build' | 'simulate' | 'freechat';

export const PRACTICE_MODES: PracticeMode[] = ['pick', 'build', 'simulate', 'freechat'];

/** Modes that walk the authored dialog turns (everything except open-ended Free Chat). */
export const SCRIPTED_MODES: PracticeMode[] = ['pick', 'build', 'simulate'];

export interface DialogTurn {
  speaker: 'npc' | 'user';
  german: string;
  english: string;
  prompt?: string;
  expected?: string;
  alternatives?: string[];
}

export interface Dialog {
  id: string;
  level: string;
  scenario: string;
  scenarioEmoji: string;
  characters?: { name: string; voice: string }[];
  turns: DialogTurn[];
}

const dialogFiles = import.meta.glob('/data/dialogs/*.json', { eager: true }) as Record<
  string,
  { default?: Dialog } & Dialog
>;

/** Load every dialog scenario from the bundled JSON files. */
export function loadAllDialogs(): Dialog[] {
  return Object.values(dialogFiles).map((m) => ('default' in m && m.default ? m.default : (m as Dialog)));
}

/** Find a single dialog by its id, or null if missing. */
export function findDialog(dialogId: string): Dialog | null {
  for (const d of loadAllDialogs()) {
    if (d.id === dialogId) return d;
  }
  return null;
}

/** The canonical correct reply for a user turn (prefers `expected`, falls back to `german`). */
export function correctReply(turn: DialogTurn): string {
  return (turn.expected || turn.german).trim();
}

/** Normalise a German answer for forgiving comparison (case, spacing, trailing punctuation). */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,!?;:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** True if a user's answer matches the correct reply or any authored alternative. */
export function isAnswerCorrect(turn: DialogTurn, answer: string): boolean {
  const target = normalize(answer);
  if (target === normalize(correctReply(turn))) return true;
  return (turn.alternatives ?? []).some((alt) => normalize(alt) === target);
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Build a pool of distractor German sentences from every *other* user turn
 * across all scenarios. Same-level lines are preferred so an A1 quiz is not
 * polluted with long B1 sentences.
 */
export function buildSentencePool(currentDialog: Dialog, excludeLevelMismatch = true): string[] {
  const pool: string[] = [];
  for (const d of loadAllDialogs()) {
    if (excludeLevelMismatch && d.level !== currentDialog.level) continue;
    for (const t of d.turns) {
      if (t.speaker === 'user') pool.push(correctReply(t));
    }
  }
  // If level filtering left too few, fall back to the full set.
  if (pool.length < 6) {
    for (const d of loadAllDialogs()) {
      for (const t of d.turns) {
        if (t.speaker === 'user') pool.push(correctReply(t));
      }
    }
  }
  return Array.from(new Set(pool));
}

/**
 * Produce `count` multiple-choice options for a user turn: the correct reply
 * plus distractor sentences drawn from the pool, all shuffled.
 */
export function makePickOptions(turn: DialogTurn, pool: string[], count = 4): string[] {
  const correct = correctReply(turn);
  const correctNorm = normalize(correct);
  // Avoid distractors that are accidentally correct paraphrases.
  const altNorms = new Set((turn.alternatives ?? []).map(normalize));
  const candidates = shuffle(
    pool.filter((s) => {
      const n = normalize(s);
      return n !== correctNorm && !altNorms.has(n);
    }),
  );
  const distractors = candidates.slice(0, Math.max(0, count - 1));
  return shuffle([correct, ...distractors]);
}

/**
 * Build multiple-choice options from EXPLICIT distractors (e.g. AI-generated),
 * topping up from the local pool if the AI returned fewer than needed. Always
 * includes the correct reply, de-duplicated and shuffled.
 */
export function makePickOptionsFrom(
  turn: DialogTurn,
  aiDistractors: string[],
  pool: string[],
  count = 4,
): string[] {
  const correct = correctReply(turn);
  const correctNorm = normalize(correct);
  const altNorms = new Set((turn.alternatives ?? []).map(normalize));
  const seen = new Set<string>([correctNorm]);
  const distractors: string[] = [];

  const consider = (s: string) => {
    const n = normalize(s);
    if (!s.trim() || n === correctNorm || altNorms.has(n) || seen.has(n)) return;
    seen.add(n);
    distractors.push(s.trim());
  };

  aiDistractors.forEach(consider);
  if (distractors.length < count - 1) shuffle(pool).forEach(consider);

  return shuffle([correct, ...distractors.slice(0, Math.max(0, count - 1))]);
}

export interface WordTilesSetup {
  /** The correct tokens in order, used to grade the assembled answer. */
  answer: string[];
  /** Shuffled tiles shown to the user (correct tokens + a couple of decoys). */
  tiles: string[];
}

/**
 * Tokenise the correct reply into word tiles and mix in up to two decoy words
 * drawn from other scenarios, so "build the sentence" drills word order rather
 * than pure recall.
 */
export function makeWordTiles(turn: DialogTurn, pool: string[]): WordTilesSetup {
  const answer = correctReply(turn).split(/\s+/).filter(Boolean);
  const answerSet = new Set(answer.map((w) => w.toLowerCase()));
  const decoyWords = shuffle(
    pool
      .flatMap((s) => s.split(/\s+/))
      .filter((w) => w.length > 1 && !answerSet.has(w.toLowerCase())),
  ).slice(0, answer.length > 3 ? 2 : 1);
  return { answer, tiles: shuffle([...answer, ...decoyWords]) };
}

/** True if assembled tiles equal the correct token sequence (forgiving on punctuation/case). */
export function isAssemblyCorrect(setup: WordTilesSetup, assembled: string[]): boolean {
  return normalize(assembled.join(' ')) === normalize(setup.answer.join(' '));
}

/** Natural NPC "I didn't catch that" recovery lines for the branching simulator. */
export const RECOVERY_TURNS: { german: string; english: string }[] = [
  { german: 'Wie bitte? Das habe ich nicht ganz verstanden.', english: "Pardon? I didn't quite understand that." },
  { german: 'Entschuldigung, könnten Sie das anders sagen?', english: 'Sorry, could you say that differently?' },
  { german: 'Hmm, das passt hier nicht so gut. Versuchen Sie es nochmal.', english: "Hmm, that doesn't quite fit here. Try again." },
];

export const MODE_META: Record<PracticeMode, { label: string; emoji: string; blurb: string; ai?: boolean }> = {
  pick: { label: 'Pick the Reply', emoji: '✅', blurb: 'Choose the right response from four options' },
  build: { label: 'Build the Sentence', emoji: '🧩', blurb: 'Assemble your reply from word tiles' },
  simulate: { label: 'Conversation Sim', emoji: '🎭', blurb: 'Branching chat — a wrong reply gets a "wie bitte?"' },
  freechat: { label: 'Free Chat', emoji: '🗣️', blurb: 'Open-ended AI conversation — pick replies, no script', ai: true },
};
