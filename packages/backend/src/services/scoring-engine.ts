/**
 * Scoring engine — calculates normalized segment scores from word-level data.
 *
 * Scoring algorithm:
 * 1. Word-Level Scoring:
 *    - CORRECT (score 1.0): full points = word character length
 *    - PARTIAL (score 0.5): partial points = word character length × 0.5
 *    - INCORRECT (score 0.0): zero points
 * 2. Max Score: sum of character counts of all expected words
 * 3. Achieved Score: sum of (word score × word character length)
 * 4. Segment Score: achieved / max (as a ratio, not percentage)
 */

import type { WordScore } from "./bedrock-scoring.js";

export interface SegmentScore {
  /** Index of the segment within the content item */
  segmentIndex: number;
  /** Achieved score for this segment */
  score: number;
  /** Maximum achievable score for this segment (based on text length) */
  maxScore: number;
  /** Per-word scoring breakdown */
  wordScores: WordScore[];
}

/**
 * Calculate the segment score from word-level Bedrock results.
 * Score is normalized to text length: max score = sum of character counts per word.
 *
 * @param segmentIndex - The segment index
 * @param wordScores - Word-level scores from Bedrock
 * @param expectedText - The expected German text for normalization
 * @returns Calculated segment score with max score
 */
export function calculateSegmentScore(
  segmentIndex: number,
  wordScores: WordScore[],
  expectedText: string,
): SegmentScore {
  // Calculate max score from expected text: sum of character counts per word
  const expectedWords = expectedText.split(/\s+/).filter(Boolean);
  const maxScore = expectedWords.reduce(
    (sum, word) => sum + word.length,
    0,
  );

  // Calculate achieved score: for each word, score × word character length
  const achievedScore = wordScores.reduce((sum, ws) => {
    const wordLength = ws.expected.length;
    return sum + ws.score * wordLength;
  }, 0);

  return {
    segmentIndex,
    score: achievedScore,
    maxScore,
    wordScores,
  };
}
