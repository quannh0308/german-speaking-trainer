import { describe, it, expect } from 'vitest';
import { toPlayerWordScore } from './SpeakingPlayer';

describe('toPlayerWordScore', () => {
  it('turns 0-1 word and sound scores into percentages and keeps the sound details', () => {
    const ws = toPlayerWordScore({
      expected: 'Tisch',
      spoken: 'Tis',
      score: 0.377,
      feedback: '/ʃ/ sounded like /s/',
      expectedIpa: 'tɪʃ',
      heardIpa: 'tɪs',
      phonemes: [
        { phoneme: 't', score: 1, status: 'ok', heard: 't' },
        { phoneme: 'ʃ', score: 0.1, status: 'wrong', heard: 's' },
      ],
    });
    expect(ws).toEqual({
      word: 'Tisch',
      score: 38,
      feedback: '/ʃ/ sounded like /s/',
      spoken: 'Tis',
      expectedIpa: 'tɪʃ',
      heardIpa: 'tɪs',
      phonemes: [
        { phoneme: 't', score: 100, status: 'ok', heard: 't' },
        { phoneme: 'ʃ', score: 10, status: 'wrong', heard: 's' },
      ],
    });
  });

  it('works with the Transcribe fallback, which has no sounds', () => {
    expect(toPlayerWordScore({ expected: 'Hallo', spoken: 'hallo', score: 0.9 }).phonemes).toBeUndefined();
  });
});
