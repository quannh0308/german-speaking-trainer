import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the Bedrock Runtime client
const { mockBedrockSend } = vi.hoisted(() => ({
  mockBedrockSend: vi.fn(),
}));

vi.mock("@aws-sdk/client-bedrock-runtime", () => {
  return {
    BedrockRuntimeClient: class {
      send = mockBedrockSend;
    },
    InvokeModelCommand: class {
      input: unknown;
      constructor(input: unknown) {
        this.input = input;
      }
    },
  };
});

import {
  buildTranslationPrompt,
  parseTranslationResponse,
  generateTranslations,
  TranslationInput,
} from "../translation-generator.js";

describe("translation-generator", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("buildTranslationPrompt", () => {
    it("includes all segment descriptions", () => {
      const segments: TranslationInput[] = [
        {
          germanText: "Hallo Welt.",
          words: ["Hallo", "Welt."],
          startTime: 0,
          endTime: 2000,
        },
        {
          germanText: "Wie geht es dir?",
          words: ["Wie", "geht", "es", "dir?"],
          startTime: 2000,
          endTime: 5000,
        },
      ];

      const prompt = buildTranslationPrompt(segments);

      expect(prompt).toContain("Segment 1:");
      expect(prompt).toContain('"Hallo Welt."');
      expect(prompt).toContain("Segment 2:");
      expect(prompt).toContain('"Wie geht es dir?"');
    });

    it("includes words array in JSON format", () => {
      const segments: TranslationInput[] = [
        {
          germanText: "Guten Morgen.",
          words: ["Guten", "Morgen."],
          startTime: 0,
          endTime: 1500,
        },
      ];

      const prompt = buildTranslationPrompt(segments);

      expect(prompt).toContain('["Guten","Morgen."]');
    });

    it("requests JSON output format", () => {
      const segments: TranslationInput[] = [
        {
          germanText: "Test.",
          words: ["Test."],
          startTime: 0,
          endTime: 1000,
        },
      ];

      const prompt = buildTranslationPrompt(segments);

      expect(prompt).toContain("Return your response as JSON");
      expect(prompt).toContain('"segments"');
      expect(prompt).toContain('"englishTranslation"');
      expect(prompt).toContain('"german"');
      expect(prompt).toContain('"english"');
    });
  });

  describe("parseTranslationResponse", () => {
    const sampleInputs: TranslationInput[] = [
      {
        germanText: "Ich gehe nach Hause.",
        words: ["Ich", "gehe", "nach", "Hause."],
        startTime: 0,
        endTime: 4000,
      },
    ];

    it("parses valid JSON response with word translations", () => {
      const responseText = JSON.stringify({
        segments: [
          {
            germanText: "Ich gehe nach Hause.",
            englishTranslation: "I am going home.",
            words: [
              { german: "Ich", english: "I" },
              { german: "gehe", english: "go" },
              { german: "nach", english: "to" },
              { german: "Hause.", english: "home." },
            ],
          },
        ],
      });

      const result = parseTranslationResponse(responseText, sampleInputs);

      expect(result.segments).toHaveLength(1);
      expect(result.segments[0].englishTranslation).toBe("I am going home.");
      expect(result.segments[0].words).toHaveLength(4);
      expect(result.segments[0].words[0].german).toBe("Ich");
      expect(result.segments[0].words[0].english).toBe("I");
    });

    it("merges timing information from inputs into words", () => {
      const responseText = JSON.stringify({
        segments: [
          {
            germanText: "Ich gehe nach Hause.",
            englishTranslation: "I am going home.",
            words: [
              { german: "Ich", english: "I" },
              { german: "gehe", english: "go" },
              { german: "nach", english: "to" },
              { german: "Hause.", english: "home." },
            ],
          },
        ],
      });

      const result = parseTranslationResponse(responseText, sampleInputs);

      // 4 words over 0-4000ms = 1000ms each
      expect(result.segments[0].words[0].startTime).toBe(0);
      expect(result.segments[0].words[0].endTime).toBe(1000);
      expect(result.segments[0].words[1].startTime).toBe(1000);
      expect(result.segments[0].words[1].endTime).toBe(2000);
      expect(result.segments[0].words[3].startTime).toBe(3000);
      expect(result.segments[0].words[3].endTime).toBe(4000);
    });

    it("handles response wrapped in markdown code fences", () => {
      const responseText = '```json\n{"segments": [{"germanText": "Hallo.", "englishTranslation": "Hello.", "words": [{"german": "Hallo.", "english": "Hello."}]}]}\n```';

      const inputs: TranslationInput[] = [
        { germanText: "Hallo.", words: ["Hallo."], startTime: 0, endTime: 1000 },
      ];

      const result = parseTranslationResponse(responseText, inputs);

      expect(result.segments[0].englishTranslation).toBe("Hello.");
    });

    it("falls back to german word when english translation is missing", () => {
      const responseText = JSON.stringify({
        segments: [
          {
            germanText: "Ich gehe.",
            englishTranslation: "I go.",
            words: [
              { german: "Ich", english: "" },
              { german: "gehe.", english: "go." },
            ],
          },
        ],
      });

      const inputs: TranslationInput[] = [
        { germanText: "Ich gehe.", words: ["Ich", "gehe."], startTime: 0, endTime: 2000 },
      ];

      const result = parseTranslationResponse(responseText, inputs);

      // Empty english falls back to german
      expect(result.segments[0].words[0].english).toBe("Ich");
      expect(result.segments[0].words[1].english).toBe("go.");
    });

    it("throws on invalid JSON (with braces but malformed)", () => {
      expect(() =>
        parseTranslationResponse("{ not valid json }", sampleInputs),
      ).toThrow("Failed to parse JSON");
    });

    it("throws when no JSON object found", () => {
      expect(() =>
        parseTranslationResponse("plain text without braces", sampleInputs),
      ).toThrow("Failed to extract JSON");
    });

    it("throws when segments array is missing", () => {
      const responseText = JSON.stringify({ translations: [] });

      expect(() =>
        parseTranslationResponse(responseText, sampleInputs),
      ).toThrow("missing 'segments' array");
    });

    it("throws when segments array is empty", () => {
      const responseText = JSON.stringify({ segments: [] });

      expect(() =>
        parseTranslationResponse(responseText, sampleInputs),
      ).toThrow("missing 'segments' array or it is empty");
    });

    it("throws when a segment has empty englishTranslation", () => {
      const responseText = JSON.stringify({
        segments: [
          {
            germanText: "Hallo.",
            englishTranslation: "",
            words: [{ german: "Hallo.", english: "Hello." }],
          },
        ],
      });

      const inputs: TranslationInput[] = [
        { germanText: "Hallo.", words: ["Hallo."], startTime: 0, endTime: 1000 },
      ];

      expect(() =>
        parseTranslationResponse(responseText, inputs),
      ).toThrow("empty englishTranslation");
    });
  });

  describe("generateTranslations", () => {
    it("returns empty segments for empty input", async () => {
      const result = await generateTranslations([]);

      expect(result.segments).toEqual([]);
      expect(mockBedrockSend).not.toHaveBeenCalled();
    });

    it("invokes Bedrock and returns parsed translations", async () => {
      const bedrockResponsePayload = {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              segments: [
                {
                  germanText: "Der Hund läuft.",
                  englishTranslation: "The dog runs.",
                  words: [
                    { german: "Der", english: "The" },
                    { german: "Hund", english: "dog" },
                    { german: "läuft.", english: "runs." },
                  ],
                },
              ],
            }),
          },
        ],
      };

      mockBedrockSend.mockResolvedValueOnce({
        body: new TextEncoder().encode(JSON.stringify(bedrockResponsePayload)),
      });

      const inputs: TranslationInput[] = [
        {
          germanText: "Der Hund läuft.",
          words: ["Der", "Hund", "läuft."],
          startTime: 0,
          endTime: 3000,
        },
      ];

      const result = await generateTranslations(inputs);

      expect(result.segments).toHaveLength(1);
      expect(result.segments[0].englishTranslation).toBe("The dog runs.");
      expect(result.segments[0].words).toHaveLength(3);
      expect(result.segments[0].words[0].german).toBe("Der");
      expect(result.segments[0].words[0].english).toBe("The");
      expect(mockBedrockSend).toHaveBeenCalledTimes(1);
    });

    it("throws when Bedrock response has no text content", async () => {
      const bedrockResponsePayload = {
        content: [{ type: "image", source: {} }],
      };

      mockBedrockSend.mockResolvedValueOnce({
        body: new TextEncoder().encode(JSON.stringify(bedrockResponsePayload)),
      });

      const inputs: TranslationInput[] = [
        {
          germanText: "Hallo.",
          words: ["Hallo."],
          startTime: 0,
          endTime: 1000,
        },
      ];

      await expect(generateTranslations(inputs)).rejects.toThrow(
        "did not contain text content",
      );
    });

    it("throws when Bedrock returns an error", async () => {
      mockBedrockSend.mockRejectedValueOnce(new Error("Throttled"));

      const inputs: TranslationInput[] = [
        {
          germanText: "Test.",
          words: ["Test."],
          startTime: 0,
          endTime: 1000,
        },
      ];

      await expect(generateTranslations(inputs)).rejects.toThrow("Throttled");
    });
  });
});
