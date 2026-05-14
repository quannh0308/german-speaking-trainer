import { describe, it, expect } from "vitest";
import { sanitizeInput } from "../sanitize.js";

describe("sanitizeInput", () => {
  it("passes through normal text unchanged", () => {
    expect(sanitizeInput("Guten Morgen")).toBe("Guten Morgen");
  });

  it("preserves newlines and tabs", () => {
    expect(sanitizeInput("line1\nline2\ttab")).toBe("line1\nline2\ttab");
  });

  it("strips null bytes and control characters", () => {
    expect(sanitizeInput("hello\x00world\x01!")).toBe("helloworld!");
  });

  it("strips DEL character (0x7F)", () => {
    expect(sanitizeInput("test\x7Fvalue")).toBe("testvalue");
  });

  it("truncates to max length", () => {
    const long = "a".repeat(200);
    expect(sanitizeInput(long, 100)).toBe("a".repeat(100));
  });

  it("handles empty string", () => {
    expect(sanitizeInput("")).toBe("");
  });

  it("handles German special characters", () => {
    expect(sanitizeInput("Über Straße Größe")).toBe("Über Straße Größe");
  });
});
