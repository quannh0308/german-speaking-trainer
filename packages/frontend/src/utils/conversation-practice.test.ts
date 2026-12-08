import { describe, it, expect } from 'vitest';
import {
  normalize,
  correctReply,
  isAnswerCorrect,
  makePickOptions,
  makeWordTiles,
  isAssemblyCorrect,
  buildSentencePool,
  loadAllDialogs,
} from './conversation-practice';
import type { Dialog, DialogTurn } from '@german-trainer/shared';

const turn: DialogTurn = {
  speaker: 'user',
  german: 'Ich hätte gerne zwei Brötchen, bitte.',
  english: 'I would like two bread rolls, please.',
  prompt: 'Order two bread rolls',
  expected: 'Ich hätte gerne zwei Brötchen, bitte.',
  alternatives: ['Zwei Brötchen, bitte.', 'Kann ich zwei Brötchen haben?'],
};

const dialog: Dialog = {
  id: 'test-bakery',
  level: 'A1',
  scenario: 'At the Bakery',
  scenarioEmoji: '🥐',
  turns: [turn],
};

describe('normalize', () => {
  it('lowercases, strips punctuation and collapses whitespace', () => {
    expect(normalize('Ich  hätte  gerne, bitte.')).toBe('ich hätte gerne bitte');
  });
});

describe('correctReply', () => {
  it('prefers expected over german', () => {
    expect(correctReply(turn)).toBe('Ich hätte gerne zwei Brötchen, bitte.');
  });
  it('falls back to german when no expected', () => {
    expect(correctReply({ speaker: 'user', german: 'Hallo.', english: 'Hi.' })).toBe('Hallo.');
  });
});

describe('isAnswerCorrect', () => {
  it('accepts the exact expected reply', () => {
    expect(isAnswerCorrect(turn, 'Ich hätte gerne zwei Brötchen, bitte.')).toBe(true);
  });
  it('accepts an authored alternative (punctuation/case insensitive)', () => {
    expect(isAnswerCorrect(turn, 'zwei brötchen bitte')).toBe(true);
  });
  it('rejects an unrelated reply', () => {
    expect(isAnswerCorrect(turn, 'Ich möchte ein Bier.')).toBe(false);
  });
});

describe('makePickOptions', () => {
  const pool = buildSentencePool(dialog);
  it('always includes the correct reply', () => {
    const opts = makePickOptions(turn, pool, 4);
    expect(opts).toContain(correctReply(turn));
  });
  it('returns the requested number of options when the pool is large enough', () => {
    const bigPool = ['A.', 'B.', 'C.', 'D.', 'E.', 'F.'];
    expect(makePickOptions(turn, bigPool, 4)).toHaveLength(4);
  });
  it('never uses an authored alternative as a distractor', () => {
    const opts = makePickOptions(turn, ['Zwei Brötchen, bitte.', 'Etwas ganz anderes.'], 4);
    const wrong = opts.filter((o) => o !== correctReply(turn));
    expect(wrong).not.toContain('Zwei Brötchen, bitte.');
  });
});

describe('makeWordTiles / isAssemblyCorrect', () => {
  it('produces tiles that contain every answer token', () => {
    const setup = makeWordTiles(turn, []);
    for (const token of setup.answer) {
      expect(setup.tiles).toContain(token);
    }
  });
  it('grades a correctly ordered assembly as correct', () => {
    const setup = makeWordTiles(turn, []);
    expect(isAssemblyCorrect(setup, setup.answer)).toBe(true);
  });
  it('grades a shuffled assembly as incorrect', () => {
    const setup = makeWordTiles(turn, []);
    const reversed = [...setup.answer].reverse();
    // Only assert if reversing actually changes the order (multi-word answer).
    if (setup.answer.length > 1) {
      expect(isAssemblyCorrect(setup, reversed)).toBe(false);
    }
  });
});

describe('real dialog data', () => {
  it('loads the bundled scenarios with user turns', () => {
    const all = loadAllDialogs();
    expect(all.length).toBeGreaterThan(0);
    const userTurns = all.flatMap((d) => d.turns.filter((t) => t.speaker === 'user'));
    expect(userTurns.length).toBeGreaterThan(0);
    // Every user turn must yield a non-empty correct reply (required for all 3 modes).
    for (const t of userTurns) {
      expect(correctReply(t).length).toBeGreaterThan(0);
    }
  });
});
