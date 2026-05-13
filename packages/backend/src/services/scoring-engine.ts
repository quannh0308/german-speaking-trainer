/**
 * Scoring engine — calculates normalized segment scores from word-level data.
 * Full implementation in Task 4.3.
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
  // Stub implementation — will be replaced in Task 4.3
  throw new Error(
    `calculateSegmentScore not yet implemented. segmentIndex=${segmentIndex}, expectedText="${expectedText}", wordScores count=${wordScores.length}`,
  );
}
