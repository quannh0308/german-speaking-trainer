import { describe, it, expect } from "vitest";
import { calculateSegmentScore } from "../scoring-engine.js";
import type { WordScore } from "@german-trainer/shared";

describe("calculateSegmentScore", () => {
  it("returns full score when all words are correct (score 1.0)", () => {
    const wordScores: WordScore[] = [
      { expected: "Guten", spoken: "Guten", score: 1.0, feedback: "Correct" },
      { expected: "Morgen", spoken: "Morgen", score: 1.0, feedback: "Correct" },
    ];

    const result = calculateSegmentScore(0, wordScores, "Guten Morgen");

    // maxScore = 5 (Guten) + 6 (Morgen) = 11
    expect(result.maxScore).toBe(11);
    // achievedScore = 1.0 * 5 + 1.0 * 6 = 11
    expect(result.score).toBe(11);
    expect(result.segmentIndex).toBe(0);
    expect(result.wordScores).toBe(wordScores);
  });

  it("returns half score when all words are partial (score 0.5)", () => {
    const wordScores: WordScore[] = [
      { expected: "Guten", spoken: "Guten", score: 0.5, feedback: "Partial" },
      { expected: "Morgen", spoken: "Morgen", score: 0.5, feedback: "Partial" },
    ];

    const result = calculateSegmentScore(0, wordScores, "Guten Morgen");

    // maxScore = 5 + 6 = 11
    expect(result.maxScore).toBe(11);
    // achievedScore = 0.5 * 5 + 0.5 * 6 = 5.5
    expect(result.score).toBe(5.5);
  });

  it("returns zero score when all words are incorrect (score 0.0)", () => {
    const wordScores: WordScore[] = [
      { expected: "Guten", spoken: "", score: 0.0, feedback: "Missing" },
      { expected: "Morgen", spoken: "xyz", score: 0.0, feedback: "Incorrect" },
    ];

    const result = calculateSegmentScore(0, wordScores, "Guten Morgen");

    expect(result.maxScore).toBe(11);
    expect(result.score).toBe(0);
  });

  it("handles mixed scores (correct, partial, incorrect)", () => {
    const wordScores: WordScore[] = [
      { expected: "Ich", spoken: "Ich", score: 1.0, feedback: "Correct" },
      { expected: "spreche", spoken: "sprech", score: 0.5, feedback: "Partial" },
      { expected: "Deutsch", spoken: "", score: 0.0, feedback: "Missing" },
    ];

    const result = calculateSegmentScore(2, wordScores, "Ich spreche Deutsch");

    // maxScore = 3 (Ich) + 7 (spreche) + 7 (Deutsch) = 17
    expect(result.maxScore).toBe(17);
    // achievedScore = 1.0 * 3 + 0.5 * 7 + 0.0 * 7 = 3 + 3.5 + 0 = 6.5
    expect(result.score).toBe(6.5);
    expect(result.segmentIndex).toBe(2);
  });

  it("handles single word edge case", () => {
    const wordScores: WordScore[] = [
      { expected: "Hallo", spoken: "Hallo", score: 1.0, feedback: "Correct" },
    ];

    const result = calculateSegmentScore(0, wordScores, "Hallo");

    // maxScore = 5 (Hallo)
    expect(result.maxScore).toBe(5);
    // achievedScore = 1.0 * 5 = 5
    expect(result.score).toBe(5);
  });

  it("handles empty word scores array", () => {
    const wordScores: WordScore[] = [];

    const result = calculateSegmentScore(0, wordScores, "Hallo Welt");

    // maxScore = 5 (Hallo) + 4 (Welt) = 9
    expect(result.maxScore).toBe(9);
    // achievedScore = 0 (no word scores to sum)
    expect(result.score).toBe(0);
  });

  it("normalizes correctly with a longer sentence", () => {
    const wordScores: WordScore[] = [
      { expected: "Die", spoken: "Die", score: 1.0, feedback: "Correct" },
      { expected: "Bundesregierung", spoken: "Bundesregierung", score: 1.0, feedback: "Correct" },
      { expected: "hat", spoken: "hat", score: 1.0, feedback: "Correct" },
      { expected: "heute", spoken: "heut", score: 0.5, feedback: "Partial" },
      { expected: "eine", spoken: "eine", score: 1.0, feedback: "Correct" },
      { expected: "neue", spoken: "neu", score: 0.5, feedback: "Partial" },
      { expected: "Verordnung", spoken: "", score: 0.0, feedback: "Missing" },
      { expected: "beschlossen", spoken: "beschlossen", score: 1.0, feedback: "Correct" },
    ];

    const expectedText = "Die Bundesregierung hat heute eine neue Verordnung beschlossen";
    const result = calculateSegmentScore(5, wordScores, expectedText);

    // maxScore = 3 + 15 + 3 + 5 + 4 + 4 + 10 + 11 = 55
    expect(result.maxScore).toBe(55);
    // achievedScore = 1*3 + 1*15 + 1*3 + 0.5*5 + 1*4 + 0.5*4 + 0*10 + 1*11
    //              = 3 + 15 + 3 + 2.5 + 4 + 2 + 0 + 11 = 40.5
    expect(result.score).toBe(40.5);
    expect(result.segmentIndex).toBe(5);
    expect(result.wordScores).toHaveLength(8);
  });
});
