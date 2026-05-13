import { describe, it, expect } from "vitest";
import { validateOptions, type ImportContentOptions } from "../import-content.js";

describe("validateOptions", () => {
  const validOptions: ImportContentOptions = {
    url: "https://example.com/video.mp4",
    license: "owned",
    topic: "political",
    difficulty: "beginner",
  };

  it("passes with all valid options", () => {
    const result = validateOptions(validOptions);
    expect(result.needsLicensePrompt).toBe(false);
  });

  it("throws when neither --url nor --file is provided", () => {
    expect(() =>
      validateOptions({ ...validOptions, url: undefined })
    ).toThrow("Either --url or --file must be provided.");
  });

  it("throws when both --url and --file are provided", () => {
    expect(() =>
      validateOptions({ ...validOptions, file: "/path/to/file.mp4" })
    ).toThrow("Provide either --url or --file, not both.");
  });

  it("returns needsLicensePrompt=true when license is not provided", () => {
    const result = validateOptions({ ...validOptions, license: undefined });
    expect(result.needsLicensePrompt).toBe(true);
  });

  it("throws on invalid license value", () => {
    expect(() =>
      validateOptions({ ...validOptions, license: "invalid" as any })
    ).toThrow('Invalid license type "invalid"');
  });

  it("throws on invalid topic", () => {
    expect(() =>
      validateOptions({ ...validOptions, topic: "invalid" as any })
    ).toThrow('Invalid topic "invalid"');
  });

  it("throws on invalid difficulty", () => {
    expect(() =>
      validateOptions({ ...validOptions, difficulty: "invalid" as any })
    ).toThrow('Invalid difficulty "invalid"');
  });

  it("accepts --file instead of --url", () => {
    const result = validateOptions({
      ...validOptions,
      url: undefined,
      file: "/path/to/file.mp4",
    });
    expect(result.needsLicensePrompt).toBe(false);
  });

  it("accepts all valid license types", () => {
    const licenses = ["owned", "cc-educational", "public-domain", "personal-use-only"] as const;
    for (const license of licenses) {
      const result = validateOptions({ ...validOptions, license });
      expect(result.needsLicensePrompt).toBe(false);
    }
  });
});
