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
  buildGenerationPrompt,
  parseGenerationResponse,
  generateContent,
} from "../content-generator.js";

describe("content-generator", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("buildGenerationPrompt", () => {
    it("includes topic description for political topic", () => {
      const prompt = buildGenerationPrompt("political", "intermediate");
      expect(prompt).toContain("German politics");
      expect(prompt).toContain("European Union");
    });

    it("includes topic description for science topic", () => {
      const prompt = buildGenerationPrompt("science", "beginner");
      expect(prompt).toContain("Science and technology");
    });

    it("includes topic description for daily topic", () => {
      const prompt = buildGenerationPrompt("daily", "advanced");
      expect(prompt).toContain("Everyday life");
    });

    it("includes beginner difficulty constraints", () => {
      const prompt = buildGenerationPrompt("daily", "beginner");
      expect(prompt).toContain("A1-A2");
      expect(prompt).toContain("present tense only");
      expect(prompt).toContain("3-4 segments");
    });

    it("includes intermediate difficulty constraints", () => {
      const prompt = buildGenerationPrompt("political", "intermediate");
      expect(prompt).toContain("B1-B2");
      expect(prompt).toContain("4-6 segments");
    });

    it("includes advanced difficulty constraints", () => {
      const prompt = buildGenerationPrompt("science", "advanced");
      expect(prompt).toContain("C1-C2");
      expect(prompt).toContain("5-7 segments");
      expect(prompt).toContain("Konjunktiv II");
    });

    it("requests JSON output format", () => {
      const prompt = buildGenerationPrompt("daily", "beginner");
      expect(prompt).toContain("Return your response as JSON");
      expect(prompt).toContain('"title"');
      expect(prompt).toContain('"segments"');
      expect(prompt).toContain('"germanText"');
      expect(prompt).toContain('"words"');
    });
  });

  describe("parseGenerationResponse", () => {
    it("parses valid JSON response with segments", () => {
      const responseText = JSON.stringify({
        title: "Ein schöner Tag",
        segments: [
          {
            germanText: "Heute ist ein schöner Tag.",
            words: ["Heute", "ist", "ein", "schöner", "Tag."],
          },
          {
            germanText: "Die Sonne scheint.",
            words: ["Die", "Sonne", "scheint."],
          },
        ],
      });

      const result = parseGenerationResponse(responseText, "daily", "beginner");

      expect(result.title).toBe("Ein schöner Tag");
      expect(result.topic).toBe("daily");
      expect(result.difficulty).toBe("beginner");
      expect(result.segments).toHaveLength(2);
      expect(result.segments[0].germanText).toBe("Heute ist ein schöner Tag.");
      expect(result.segments[0].words).toEqual(["Heute", "ist", "ein", "schöner", "Tag."]);
      expect(result.segments[1].germanText).toBe("Die Sonne scheint.");
      expect(result.segments[1].words).toEqual(["Die", "Sonne", "scheint."]);
    });

    it("handles response wrapped in markdown code fences", () => {
      const responseText = '```json\n{"title": "Test", "segments": [{"germanText": "Hallo Welt.", "words": ["Hallo", "Welt."]}]}\n```';

      const result = parseGenerationResponse(responseText, "daily", "beginner");

      expect(result.title).toBe("Test");
      expect(result.segments).toHaveLength(1);
      expect(result.segments[0].germanText).toBe("Hallo Welt.");
    });

    it("falls back to splitting germanText when words array is empty", () => {
      const responseText = JSON.stringify({
        title: "Fallback Test",
        segments: [
          {
            germanText: "Ich gehe nach Hause.",
            words: [],
          },
        ],
      });

      const result = parseGenerationResponse(responseText, "daily", "intermediate");

      expect(result.segments[0].words).toEqual(["Ich", "gehe", "nach", "Hause."]);
    });

    it("defaults title to 'Untitled' when missing", () => {
      const responseText = JSON.stringify({
        segments: [
          {
            germanText: "Hallo.",
            words: ["Hallo."],
          },
        ],
      });

      const result = parseGenerationResponse(responseText, "science", "beginner");

      expect(result.title).toBe("Untitled");
    });

    it("throws on invalid JSON (with braces but malformed)", () => {
      expect(() =>
        parseGenerationResponse("{ not valid json }", "daily", "beginner"),
      ).toThrow("Failed to parse JSON");
    });

    it("throws when no JSON object found in response", () => {
      expect(() =>
        parseGenerationResponse("just some plain text without braces", "daily", "beginner"),
      ).toThrow("Failed to extract JSON");
    });

    it("throws when segments array is missing", () => {
      const responseText = JSON.stringify({ title: "No segments" });

      expect(() =>
        parseGenerationResponse(responseText, "daily", "beginner"),
      ).toThrow("missing 'segments' array");
    });

    it("throws when segments array is empty", () => {
      const responseText = JSON.stringify({ title: "Empty", segments: [] });

      expect(() =>
        parseGenerationResponse(responseText, "daily", "beginner"),
      ).toThrow("missing 'segments' array or it is empty");
    });

    it("throws when a segment has empty germanText", () => {
      const responseText = JSON.stringify({
        title: "Bad Segment",
        segments: [{ germanText: "", words: [] }],
      });

      expect(() =>
        parseGenerationResponse(responseText, "daily", "beginner"),
      ).toThrow("empty germanText");
    });
  });

  describe("generateContent", () => {
    it("invokes Bedrock and returns parsed content", async () => {
      const bedrockResponsePayload = {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              title: "Deutsche Politik",
              segments: [
                {
                  germanText: "Der Bundestag tagt heute.",
                  words: ["Der", "Bundestag", "tagt", "heute."],
                },
              ],
            }),
          },
        ],
      };

      mockBedrockSend.mockResolvedValueOnce({
        body: new TextEncoder().encode(JSON.stringify(bedrockResponsePayload)),
      });

      const result = await generateContent("political", "intermediate");

      expect(result.title).toBe("Deutsche Politik");
      expect(result.topic).toBe("political");
      expect(result.difficulty).toBe("intermediate");
      expect(result.segments).toHaveLength(1);
      expect(result.segments[0].germanText).toBe("Der Bundestag tagt heute.");
      expect(mockBedrockSend).toHaveBeenCalledTimes(1);
    });

    it("throws when Bedrock response has no text content", async () => {
      const bedrockResponsePayload = {
        content: [{ type: "image", source: {} }],
      };

      mockBedrockSend.mockResolvedValueOnce({
        body: new TextEncoder().encode(JSON.stringify(bedrockResponsePayload)),
      });

      await expect(generateContent("daily", "beginner")).rejects.toThrow(
        "did not contain text content",
      );
    });

    it("throws when Bedrock returns an error", async () => {
      mockBedrockSend.mockRejectedValueOnce(new Error("Service unavailable"));

      await expect(generateContent("science", "advanced")).rejects.toThrow(
        "Service unavailable",
      );
    });
  });
});
