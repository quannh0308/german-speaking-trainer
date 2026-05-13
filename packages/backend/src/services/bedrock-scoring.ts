/**
 * Bedrock scoring service — uses Amazon Bedrock (Claude) to compare
 * transcribed text against expected text and produce word-level scores.
 * Full implementation in Task 4.2.
 */

export interface WordScore {
  /** The expected word */
  expected: string;
  /** The word the learner actually spoke (or empty if missing) */
  spoken: string;
  /** Score: 1.0 = correct, 0.5 = partial, 0.0 = incorrect/missing */
  score: number;
  /** Brief feedback for this word */
  feedback: string;
}

export interface BedrockScoringResult {
  /** Per-word scoring breakdown */
  wordScores: WordScore[];
  /** Overall score from Bedrock (0-1 scale) */
  overallScore: number;
}

/**
 * Invoke Bedrock to compare transcribed text against expected text
 * and produce word-level pronunciation scores.
 *
 * @param transcribedText - What the learner actually said (from Transcribe)
 * @param expectedText - The correct German text for this segment
 * @returns Word-level scores and overall score
 */
export async function scoreWithBedrock(
  transcribedText: string,
  expectedText: string,
): Promise<BedrockScoringResult> {
  // Stub implementation — will be replaced in Task 4.2
  throw new Error(
    `scoreWithBedrock not yet implemented. transcribed="${transcribedText}", expected="${expectedText}"`,
  );
}
